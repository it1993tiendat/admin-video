const { parseSupabaseConfig, createSupabasePool } = require('./init-supabase');

const RPC_SQL = `
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Helper: SHA-256 password hash matching Node.js hashPassword()
CREATE OR REPLACE FUNCTION public._va_hash_password(p_plain TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = public, extensions
AS $$
  SELECT encode(digest('vibe_video_admin_salt_2026:' || p_plain, 'sha256'), 'hex');
$$;

-- Helper: Validate session token and return user record
CREATE OR REPLACE FUNCTION public._va_require_user(p_token TEXT)
RETURNS public.users
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_user public.users;
  v_uid BIGINT;
  v_exp TIMESTAMPTZ;
BEGIN
  IF p_token IS NULL OR length(trim(p_token)) = 0 THEN
    RAISE EXCEPTION 'Phiên đăng nhập hết hạn hoặc chưa đăng nhập.' USING ERRCODE = '28000';
  END IF;

  SELECT s.user_id, s.expires_at
  INTO v_uid, v_exp
  FROM public.video_admin_sessions s
  WHERE s.token = p_token
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Phiên đăng nhập hết hạn hoặc chưa đăng nhập.' USING ERRCODE = '28000';
  END IF;

  IF v_exp < NOW() THEN
    DELETE FROM public.video_admin_sessions WHERE token = p_token;
    RAISE EXCEPTION 'Phiên đăng nhập đã hết hạn.' USING ERRCODE = '28000';
  END IF;

  SELECT * INTO v_user FROM public.users WHERE id = v_uid LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Tài khoản không tồn tại.' USING ERRCODE = '28000';
  END IF;

  RETURN v_user;
END;
$$;

-- 1. Login
CREATE OR REPLACE FUNCTION public.va_login(p_identifier TEXT, p_password TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_user public.users;
  v_token TEXT;
BEGIN
  IF coalesce(trim(p_identifier), '') = '' OR coalesce(p_password, '') = '' THEN
    RAISE EXCEPTION 'Vui lòng nhập đầy đủ tên đăng nhập/email và mật khẩu.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_user
  FROM public.users
  WHERE lower(username) = lower(trim(p_identifier))
     OR lower(email) = lower(trim(p_identifier))
  LIMIT 1;

  IF NOT FOUND OR v_user.password_hash <> public._va_hash_password(p_password) THEN
    RAISE EXCEPTION 'Tài khoản hoặc mật khẩu không chính xác.' USING ERRCODE = '28000';
  END IF;

  v_token := encode(gen_random_bytes(24), 'hex');
  INSERT INTO public.video_admin_sessions (token, user_id, expires_at)
  VALUES (v_token, v_user.id, NOW() + INTERVAL '7 days');

  RETURN jsonb_build_object(
    'token', v_token,
    'user', jsonb_build_object(
      'id', v_user.id,
      'username', v_user.username,
      'email', v_user.email,
      'role', v_user.role,
      'created_at', v_user.created_at
    )
  );
END;
$$;

-- 2. Register
CREATE OR REPLACE FUNCTION public.va_register(p_username TEXT, p_email TEXT, p_password TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_username TEXT := trim(coalesce(p_username, ''));
  v_email TEXT := lower(trim(coalesce(p_email, '')));
  v_user public.users;
  v_token TEXT;
BEGIN
  IF length(v_username) < 3 THEN
    RAISE EXCEPTION 'Username phải có ít nhất 3 ký tự.' USING ERRCODE = '22023';
  END IF;
  IF position('@' in v_email) = 0 THEN
    RAISE EXCEPTION 'Email không hợp lệ.' USING ERRCODE = '22023';
  END IF;
  IF length(coalesce(p_password, '')) < 6 THEN
    RAISE EXCEPTION 'Mật khẩu phải có ít nhất 6 ký tự.' USING ERRCODE = '22023';
  END IF;

  IF EXISTS (SELECT 1 FROM public.users WHERE lower(username) = lower(v_username) OR lower(email) = v_email) THEN
    RAISE EXCEPTION 'Username hoặc email đã tồn tại trong hệ thống.' USING ERRCODE = '23505';
  END IF;

  INSERT INTO public.users (username, email, password_hash, role)
  VALUES (v_username, v_email, public._va_hash_password(p_password), 'USER')
  RETURNING * INTO v_user;

  v_token := encode(gen_random_bytes(24), 'hex');
  INSERT INTO public.video_admin_sessions (token, user_id, expires_at)
  VALUES (v_token, v_user.id, NOW() + INTERVAL '7 days');

  RETURN jsonb_build_object(
    'message', 'Đăng ký tài khoản thành công!',
    'token', v_token,
    'user', jsonb_build_object(
      'id', v_user.id,
      'username', v_user.username,
      'email', v_user.email,
      'role', v_user.role,
      'created_at', v_user.created_at
    )
  );
END;
$$;

-- 3. Forgot password
CREATE OR REPLACE FUNCTION public.va_forgot_password(p_email TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_user public.users;
  v_code TEXT;
BEGIN
  SELECT * INTO v_user FROM public.users WHERE lower(email) = lower(trim(coalesce(p_email, ''))) LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Không tìm thấy tài khoản với email này.' USING ERRCODE = 'P0002';
  END IF;

  v_code := lpad((floor(random() * 900000 + 100000))::int::text, 6, '0');
  INSERT INTO public.password_reset_tokens (user_id, token, expires_at, used)
  VALUES (v_user.id, v_code, NOW() + INTERVAL '15 minutes', FALSE);

  RETURN jsonb_build_object(
    'message', 'Đã tạo mã đặt lại mật khẩu (hiệu lực 15 phút).',
    'demoResetCode', v_code
  );
END;
$$;

-- 4. Reset password
CREATE OR REPLACE FUNCTION public.va_reset_password(p_email TEXT, p_token TEXT, p_new_password TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_user public.users;
  v_tok_id BIGINT;
BEGIN
  IF length(coalesce(p_new_password, '')) < 6 THEN
    RAISE EXCEPTION 'Mật khẩu mới phải có ít nhất 6 ký tự.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_user FROM public.users WHERE lower(email) = lower(trim(coalesce(p_email, ''))) LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Email không tồn tại.' USING ERRCODE = 'P0002';
  END IF;

  SELECT id INTO v_tok_id
  FROM public.password_reset_tokens
  WHERE user_id = v_user.id AND token = trim(coalesce(p_token, '')) AND used = FALSE AND expires_at >= NOW()
  ORDER BY id DESC
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Mã xác nhận không hợp lệ hoặc đã hết hạn.' USING ERRCODE = '22023';
  END IF;

  UPDATE public.users SET password_hash = public._va_hash_password(p_new_password) WHERE id = v_user.id;
  UPDATE public.password_reset_tokens SET used = TRUE WHERE id = v_tok_id;

  RETURN jsonb_build_object('message', 'Đặt lại mật khẩu thành công! Bạn có thể đăng nhập ngay.');
END;
$$;

-- 5. Current user
CREATE OR REPLACE FUNCTION public.va_me(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_user public.users;
BEGIN
  v_user := public._va_require_user(p_token);
  RETURN jsonb_build_object(
    'user', jsonb_build_object(
      'id', v_user.id,
      'username', v_user.username,
      'email', v_user.email,
      'role', v_user.role,
      'created_at', v_user.created_at
    ),
    'db', jsonb_build_object('engine', 'supabase', 'supabaseConfigured', true)
  );
END;
$$;

-- 6. Logout
CREATE OR REPLACE FUNCTION public.va_logout(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  DELETE FROM public.video_admin_sessions WHERE token = p_token;
  RETURN jsonb_build_object('message', 'Đã đăng xuất.');
END;
$$;

-- 7. Dashboard summary
CREATE OR REPLACE FUNCTION public.va_dashboard_summary(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_user public.users;
  v_total_videos INT;
  v_total_views BIGINT;
  v_total_storage DOUBLE PRECISION;
  v_top10 JSONB;
  v_days JSONB;
  v_months JSONB;
BEGIN
  v_user := public._va_require_user(p_token);

  SELECT COUNT(*)::int, COALESCE(SUM(views), 0)::bigint, COALESCE(SUM(storage_mb), 0)::double precision
  INTO v_total_videos, v_total_views, v_total_storage
  FROM public.videos;

  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb) INTO v_top10
  FROM (
    SELECT v.id, v.title, v.views, v.storage_mb, c.name AS category_name
    FROM public.videos v
    LEFT JOIN public.video_categories c ON c.id = v.category_id
    ORDER BY v.views DESC
    LIMIT 10
  ) t;

  SELECT COALESCE(jsonb_agg(row_to_json(d)), '[]'::jsonb) INTO v_days
  FROM (
    SELECT to_char(view_date, 'YYYY-MM-DD') AS label, SUM(view_count)::int AS views
    FROM public.video_views_daily
    WHERE view_date >= CURRENT_DATE - INTERVAL '14 days'
    GROUP BY view_date
    ORDER BY view_date ASC
  ) d;

  SELECT COALESCE(jsonb_agg(row_to_json(m)), '[]'::jsonb) INTO v_months
  FROM (
    SELECT to_char(view_date, 'YYYY-MM') AS label, SUM(view_count)::int AS views
    FROM public.video_views_daily
    GROUP BY to_char(view_date, 'YYYY-MM')
    ORDER BY label ASC
  ) m;

  RETURN jsonb_build_object(
    'totalVideos', v_total_videos,
    'totalViews', v_total_views,
    'totalStorageMb', round(v_total_storage::numeric, 1),
    'top10Videos', v_top10,
    'viewsByDay', v_days,
    'viewsByMonth', v_months
  );
END;
$$;

-- 8. Categories
CREATE OR REPLACE FUNCTION public.va_list_categories(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_user public.users;
  v_cats JSONB;
BEGIN
  v_user := public._va_require_user(p_token);
  SELECT COALESCE(jsonb_agg(row_to_json(c)), '[]'::jsonb) INTO v_cats
  FROM (SELECT id, name, slug, description FROM public.video_categories ORDER BY id ASC) c;
  RETURN jsonb_build_object('categories', v_cats);
END;
$$;

-- 9. List Videos
CREATE OR REPLACE FUNCTION public.va_list_videos(p_token TEXT, p_search TEXT DEFAULT '', p_category_id BIGINT DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_user public.users;
  v_videos JSONB;
  v_search TEXT := trim(coalesce(p_search, ''));
BEGIN
  v_user := public._va_require_user(p_token);
  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb) INTO v_videos
  FROM (
    SELECT
      v.id, v.title, v.thumbnail, v.views, v.storage_mb, v.duration_sec,
      v.category_id, c.name AS category_name,
      v.uploaded_by, u.username AS uploader_name,
      v.created_at, v.updated_at
    FROM public.videos v
    LEFT JOIN public.video_categories c ON c.id = v.category_id
    LEFT JOIN public.users u ON u.id = v.uploaded_by
    WHERE (v_search = '' OR lower(v.title) LIKE '%' || lower(v_search) || '%')
      AND (p_category_id IS NULL OR v.category_id = p_category_id)
    ORDER BY v.id DESC
  ) t;
  RETURN jsonb_build_object('videos', v_videos);
END;
$$;

-- 10. Create Video
CREATE OR REPLACE FUNCTION public.va_create_video(
  p_token TEXT,
  p_title TEXT,
  p_thumbnail TEXT,
  p_views INT,
  p_storage_mb DOUBLE PRECISION,
  p_category_id BIGINT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_user public.users;
  v_id BIGINT;
  v_video JSONB;
BEGIN
  v_user := public._va_require_user(p_token);
  IF coalesce(trim(p_title), '') = '' THEN
    RAISE EXCEPTION 'Tiêu đề video không được để trống.' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.videos (title, thumbnail, views, storage_mb, duration_sec, category_id, uploaded_by)
  VALUES (
    trim(p_title),
    p_thumbnail,
    GREATEST(0, coalesce(p_views, 0)),
    GREATEST(0, coalesce(p_storage_mb, 120)),
    600,
    coalesce(p_category_id, 1),
    v_user.id
  )
  RETURNING id INTO v_id;

  SELECT row_to_json(t)::jsonb INTO v_video
  FROM (
    SELECT v.*, c.name AS category_name
    FROM public.videos v
    LEFT JOIN public.video_categories c ON c.id = v.category_id
    WHERE v.id = v_id
  ) t;

  RETURN jsonb_build_object('message', 'Thêm video thành công!', 'video', v_video);
END;
$$;

-- 11. Update Video
CREATE OR REPLACE FUNCTION public.va_update_video(
  p_token TEXT,
  p_id BIGINT,
  p_title TEXT,
  p_thumbnail TEXT,
  p_views INT,
  p_storage_mb DOUBLE PRECISION,
  p_category_id BIGINT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_user public.users;
  v_video JSONB;
BEGIN
  v_user := public._va_require_user(p_token);
  IF NOT EXISTS (SELECT 1 FROM public.videos WHERE id = p_id) THEN
    RAISE EXCEPTION 'Không tìm thấy video.' USING ERRCODE = 'P0002';
  END IF;

  UPDATE public.videos
  SET
    title = COALESCE(NULLIF(trim(p_title), ''), title),
    thumbnail = COALESCE(NULLIF(trim(p_thumbnail), ''), thumbnail),
    views = GREATEST(0, COALESCE(p_views, views)),
    storage_mb = GREATEST(0, COALESCE(p_storage_mb, storage_mb)),
    category_id = COALESCE(p_category_id, category_id),
    updated_at = NOW()
  WHERE id = p_id;

  SELECT row_to_json(t)::jsonb INTO v_video
  FROM (
    SELECT v.*, c.name AS category_name
    FROM public.videos v
    LEFT JOIN public.video_categories c ON c.id = v.category_id
    WHERE v.id = p_id
  ) t;

  RETURN jsonb_build_object('message', 'Cập nhật video thành công!', 'video', v_video);
END;
$$;

-- 12. Delete Video
CREATE OR REPLACE FUNCTION public.va_delete_video(p_token TEXT, p_id BIGINT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_user public.users;
BEGIN
  v_user := public._va_require_user(p_token);
  DELETE FROM public.videos WHERE id = p_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Không tìm thấy video.' USING ERRCODE = 'P0002';
  END IF;
  RETURN jsonb_build_object('message', 'Đã xóa video thành công!');
END;
$$;

-- 13. List Users (ADMIN ONLY)
CREATE OR REPLACE FUNCTION public.va_list_users(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_user public.users;
  v_users JSONB;
BEGIN
  v_user := public._va_require_user(p_token);
  IF v_user.role <> 'ADMIN' THEN
    RAISE EXCEPTION 'Bạn không có quyền truy cập trang Phân Quyền (chỉ dành cho ADMIN).' USING ERRCODE = '42501';
  END IF;

  SELECT COALESCE(jsonb_agg(row_to_json(u)), '[]'::jsonb) INTO v_users
  FROM (SELECT id, username, email, role, created_at FROM public.users ORDER BY id ASC) u;

  RETURN jsonb_build_object('users', v_users);
END;
$$;

-- 14. Update User Role (ADMIN ONLY)
CREATE OR REPLACE FUNCTION public.va_update_user_role(p_token TEXT, p_target_id BIGINT, p_new_role TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_user public.users;
  v_role TEXT := upper(trim(coalesce(p_new_role, '')));
  v_updated public.users;
BEGIN
  v_user := public._va_require_user(p_token);
  IF v_user.role <> 'ADMIN' THEN
    RAISE EXCEPTION 'Chỉ tài khoản ADMIN mới được phép phân quyền.' USING ERRCODE = '42501';
  END IF;
  IF v_role NOT IN ('ADMIN', 'USER') THEN
    RAISE EXCEPTION 'Role không hợp lệ. Chỉ chấp nhận ADMIN hoặc USER.' USING ERRCODE = '22023';
  END IF;
  IF p_target_id = v_user.id AND v_role <> 'ADMIN' THEN
    RAISE EXCEPTION 'Không thể tự hạ quyền của chính tài khoản ADMIN đang đăng nhập.' USING ERRCODE = '22023';
  END IF;

  UPDATE public.users SET role = v_role WHERE id = p_target_id RETURNING * INTO v_updated;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Không tìm thấy tài khoản.' USING ERRCODE = 'P0002';
  END IF;

  RETURN jsonb_build_object(
    'message', 'Đã cập nhật quyền của ' || v_updated.username || ' thành ' || v_updated.role || '.',
    'user', jsonb_build_object(
      'id', v_updated.id,
      'username', v_updated.username,
      'email', v_updated.email,
      'role', v_updated.role,
      'created_at', v_updated.created_at
    )
  );
END;
$$;

-- Restrict helper functions from direct public RPC calls
REVOKE ALL ON FUNCTION public._va_hash_password(TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._va_require_user(TEXT) FROM PUBLIC, anon, authenticated;

-- Grant EXECUTE on va_* RPC endpoints to anon & authenticated
GRANT EXECUTE ON FUNCTION public.va_login(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.va_register(TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.va_forgot_password(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.va_reset_password(TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.va_me(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.va_logout(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.va_dashboard_summary(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.va_list_categories(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.va_list_videos(TEXT, TEXT, BIGINT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.va_create_video(TEXT, TEXT, TEXT, INT, DOUBLE PRECISION, BIGINT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.va_update_video(TEXT, BIGINT, TEXT, TEXT, INT, DOUBLE PRECISION, BIGINT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.va_delete_video(TEXT, BIGINT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.va_list_users(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.va_update_user_role(TEXT, BIGINT, TEXT) TO anon, authenticated;

-- Reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';
`;

async function main() {
  const cfg = parseSupabaseConfig();
  if (!cfg) {
    console.error('supabase.txt not found.');
    process.exit(1);
  }
  const pool = createSupabasePool(cfg);
  await pool.query(RPC_SQL);
  console.log('Deployed 14 Supabase RPC functions (va_*) and reloaded PostgREST schema cache!');
  await pool.end();
}

main().catch((err) => {
  console.error('Deploy RPC failed:', err);
  process.exit(1);
});
