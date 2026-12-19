const crypto = require('node:crypto');
const { initDatabase, hashPassword, makeThumbSvg } = require('../database/init-db');
const {
  parseSupabaseConfig,
  createSupabasePool,
  initSupabaseSchemaAndSeed
} = require('../database/init-supabase');

function createSqliteAdapter() {
  const db = initDatabase();

  return {
    engine: 'sqlite',
    supabaseConfigured: false,
    supabaseUrl: null,
    async init() {},

    async findUserByIdentifier(identifier) {
      return (
        db
          .prepare('SELECT * FROM users WHERE lower(username) = lower(?) OR lower(email) = lower(?)')
          .get(identifier, identifier) || null
      );
    },

    async findUserById(id) {
      return (
        db
          .prepare('SELECT id, username, email, role, created_at FROM users WHERE id = ?')
          .get(id) || null
      );
    },

    async findUserByEmail(email) {
      return (
        db
          .prepare('SELECT id, username, email, role, created_at FROM users WHERE lower(email) = lower(?)')
          .get(email) || null
      );
    },

    async userExists(username, email) {
      return Boolean(
        db
          .prepare('SELECT id FROM users WHERE lower(username) = lower(?) OR lower(email) = lower(?)')
          .get(username, email)
      );
    },

    async createUser(username, email, passwordHash, role = 'USER') {
      const res = db
        .prepare('INSERT INTO users (username, email, password_hash, role) VALUES (?, ?, ?, ?)')
        .run(username, email, passwordHash, role);
      return db
        .prepare('SELECT id, username, email, role, created_at FROM users WHERE id = ?')
        .get(res.lastInsertRowid);
    },

    async updateUserPassword(userId, passwordHash) {
      db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(passwordHash, userId);
    },

    async listUsers() {
      return db
        .prepare('SELECT id, username, email, role, created_at FROM users ORDER BY id ASC')
        .all();
    },

    async updateUserRole(userId, role) {
      db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, userId);
      return db
        .prepare('SELECT id, username, email, role, created_at FROM users WHERE id = ?')
        .get(userId);
    },

    async createSession(userId) {
      const token = crypto.randomBytes(24).toString('hex');
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
      db.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)').run(
        token,
        userId,
        expiresAt
      );
      return token;
    },

    async getSessionUser(token) {
      const row = db
        .prepare(`
          SELECT u.id, u.username, u.email, u.role, u.created_at, s.expires_at
          FROM sessions s
          JOIN users u ON u.id = s.user_id
          WHERE s.token = ?
        `)
        .get(token);
      if (!row) return null;
      if (new Date(row.expires_at).getTime() < Date.now()) {
        db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
        return null;
      }
      return {
        id: row.id,
        username: row.username,
        email: row.email,
        role: row.role,
        created_at: row.created_at
      };
    },

    async deleteSession(token) {
      db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    },

    async createResetToken(userId, resetCode, expiresAt) {
      db.prepare(
        'INSERT INTO password_reset_tokens (user_id, token, expires_at, used) VALUES (?, ?, ?, 0)'
      ).run(userId, resetCode, expiresAt);
    },

    async verifyAndConsumeResetToken(userId, token) {
      const row = db
        .prepare(
          'SELECT * FROM password_reset_tokens WHERE user_id = ? AND token = ? AND used = 0 ORDER BY id DESC LIMIT 1'
        )
        .get(userId, token);
      if (!row || new Date(row.expires_at).getTime() < Date.now()) {
        return false;
      }
      db.prepare('UPDATE password_reset_tokens SET used = 1 WHERE id = ?').run(row.id);
      return true;
    },

    async getDashboardSummary() {
      const stats = db
        .prepare(`
          SELECT
            COUNT(*) AS totalVideos,
            COALESCE(SUM(views), 0) AS totalViews,
            COALESCE(SUM(storage_mb), 0) AS totalStorageMb
          FROM videos
        `)
        .get();

      const top10Videos = db
        .prepare(`
          SELECT v.id, v.title, v.views, v.storage_mb, c.name AS category_name
          FROM videos v
          LEFT JOIN video_categories c ON c.id = v.category_id
          ORDER BY v.views DESC
          LIMIT 10
        `)
        .all();

      const viewsByDay = db
        .prepare(`
          SELECT view_date AS label, SUM(view_count) AS views
          FROM video_views_daily
          WHERE view_date >= date('now', '-14 days')
          GROUP BY view_date
          ORDER BY view_date ASC
        `)
        .all();

      const viewsByMonth = db
        .prepare(`
          SELECT substr(view_date, 1, 7) AS label, SUM(view_count) AS views
          FROM video_views_daily
          GROUP BY substr(view_date, 1, 7)
          ORDER BY label ASC
        `)
        .all();

      return {
        totalVideos: Number(stats.totalVideos),
        totalViews: Number(stats.totalViews),
        totalStorageMb: Number(Number(stats.totalStorageMb).toFixed(1)),
        top10Videos,
        viewsByDay,
        viewsByMonth
      };
    },

    async listCategories() {
      return db
        .prepare('SELECT id, name, slug, description FROM video_categories ORDER BY id ASC')
        .all();
    },

    async listVideos({ search, categoryId }) {
      const conditions = [];
      const params = [];
      if (search) {
        conditions.push('lower(v.title) LIKE lower(?)');
        params.push(`%${search}%`);
      }
      if (categoryId && categoryId !== 'all') {
        conditions.push('v.category_id = ?');
        params.push(Number(categoryId));
      }
      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      return db
        .prepare(`
          SELECT
            v.id, v.title, v.thumbnail, v.views, v.storage_mb, v.duration_sec,
            v.category_id, c.name AS category_name,
            v.uploaded_by, u.username AS uploader_name,
            v.created_at, v.updated_at
          FROM videos v
          LEFT JOIN video_categories c ON c.id = v.category_id
          LEFT JOIN users u ON u.id = v.uploaded_by
          ${whereClause}
          ORDER BY v.id DESC
        `)
        .all(...params);
    },

    async getVideoById(id) {
      return db.prepare('SELECT * FROM videos WHERE id = ?').get(id) || null;
    },

    async createVideo({ title, thumbnail, views, storageMb, durationSec, categoryId, uploadedBy }) {
      const res = db
        .prepare(`
          INSERT INTO videos (title, thumbnail, views, storage_mb, duration_sec, category_id, uploaded_by)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `)
        .run(title, thumbnail, views, storageMb, durationSec, categoryId, uploadedBy);
      return db
        .prepare(`
          SELECT v.*, c.name AS category_name
          FROM videos v
          LEFT JOIN video_categories c ON c.id = v.category_id
          WHERE v.id = ?
        `)
        .get(res.lastInsertRowid);
    },

    async updateVideo(id, { title, thumbnail, views, storageMb, categoryId }) {
      db.prepare(`
        UPDATE videos
        SET title = ?, thumbnail = ?, views = ?, storage_mb = ?, category_id = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(title, thumbnail, views, storageMb, categoryId, id);
      return db
        .prepare(`
          SELECT v.*, c.name AS category_name
          FROM videos v
          LEFT JOIN video_categories c ON c.id = v.category_id
          WHERE v.id = ?
        `)
        .get(id);
    },

    async deleteVideo(id) {
      db.prepare('DELETE FROM videos WHERE id = ?').run(id);
    }
  };
}

function createSupabaseAdapter(cfg) {
  const pool = createSupabasePool(cfg);

  const normUser = (u) =>
    u
      ? {
          id: Number(u.id),
          username: u.username,
          email: u.email,
          role: u.role,
          created_at: u.created_at,
          ...(u.password_hash ? { password_hash: u.password_hash } : {})
        }
      : null;

  const normVideo = (v) =>
    v
      ? {
          ...v,
          id: Number(v.id),
          views: Number(v.views),
          storage_mb: Number(v.storage_mb),
          duration_sec: Number(v.duration_sec),
          category_id: v.category_id != null ? Number(v.category_id) : null,
          uploaded_by: v.uploaded_by != null ? Number(v.uploaded_by) : null
        }
      : null;

  return {
    engine: 'supabase',
    supabaseConfigured: true,
    supabaseUrl: cfg.SUPABASE_URL || null,

    async init() {
      await initSupabaseSchemaAndSeed(pool);
    },

    async findUserByIdentifier(identifier) {
      const { rows } = await pool.query(
        'SELECT * FROM public.users WHERE lower(username) = lower($1) OR lower(email) = lower($1) LIMIT 1',
        [identifier]
      );
      return normUser(rows[0]);
    },

    async findUserById(id) {
      const { rows } = await pool.query(
        'SELECT id, username, email, role, created_at FROM public.users WHERE id = $1 LIMIT 1',
        [id]
      );
      return normUser(rows[0]);
    },

    async findUserByEmail(email) {
      const { rows } = await pool.query(
        'SELECT id, username, email, role, created_at FROM public.users WHERE lower(email) = lower($1) LIMIT 1',
        [email]
      );
      return normUser(rows[0]);
    },

    async userExists(username, email) {
      const { rows } = await pool.query(
        'SELECT id FROM public.users WHERE lower(username) = lower($1) OR lower(email) = lower($2) LIMIT 1',
        [username, email]
      );
      return rows.length > 0;
    },

    async createUser(username, email, passwordHash, role = 'USER') {
      const { rows } = await pool.query(
        'INSERT INTO public.users (username, email, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING id, username, email, role, created_at',
        [username, email, passwordHash, role]
      );
      return normUser(rows[0]);
    },

    async updateUserPassword(userId, passwordHash) {
      await pool.query('UPDATE public.users SET password_hash = $1 WHERE id = $2', [
        passwordHash,
        userId
      ]);
    },

    async listUsers() {
      const { rows } = await pool.query(
        'SELECT id, username, email, role, created_at FROM public.users ORDER BY id ASC'
      );
      return rows.map(normUser);
    },

    async updateUserRole(userId, role) {
      const { rows } = await pool.query(
        'UPDATE public.users SET role = $1 WHERE id = $2 RETURNING id, username, email, role, created_at',
        [role, userId]
      );
      return normUser(rows[0]);
    },

    async createSession(userId) {
      const token = crypto.randomBytes(24).toString('hex');
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
      await pool.query(
        'INSERT INTO public.video_admin_sessions (token, user_id, expires_at) VALUES ($1, $2, $3)',
        [token, userId, expiresAt]
      );
      return token;
    },

    async getSessionUser(token) {
      const { rows } = await pool.query(
        `SELECT u.id, u.username, u.email, u.role, u.created_at, s.expires_at
         FROM public.video_admin_sessions s
         JOIN public.users u ON u.id = s.user_id
         WHERE s.token = $1
         LIMIT 1`,
        [token]
      );
      const row = rows[0];
      if (!row) return null;
      if (new Date(row.expires_at).getTime() < Date.now()) {
        await pool.query('DELETE FROM public.video_admin_sessions WHERE token = $1', [token]);
        return null;
      }
      return normUser(row);
    },

    async deleteSession(token) {
      await pool.query('DELETE FROM public.video_admin_sessions WHERE token = $1', [token]);
    },

    async createResetToken(userId, resetCode, expiresAt) {
      await pool.query(
        'INSERT INTO public.password_reset_tokens (user_id, token, expires_at, used) VALUES ($1, $2, $3, FALSE)',
        [userId, resetCode, expiresAt]
      );
    },

    async verifyAndConsumeResetToken(userId, token) {
      const { rows } = await pool.query(
        `SELECT id, expires_at
         FROM public.password_reset_tokens
         WHERE user_id = $1 AND token = $2 AND used = FALSE
         ORDER BY id DESC
         LIMIT 1`,
        [userId, token]
      );
      const row = rows[0];
      if (!row || new Date(row.expires_at).getTime() < Date.now()) {
        return false;
      }
      await pool.query('UPDATE public.password_reset_tokens SET used = TRUE WHERE id = $1', [
        row.id
      ]);
      return true;
    },

    async getDashboardSummary() {
      const { rows: statRows } = await pool.query(`
        SELECT
          COUNT(*)::int AS total_videos,
          COALESCE(SUM(views), 0)::bigint AS total_views,
          COALESCE(SUM(storage_mb), 0)::double precision AS total_storage_mb
        FROM public.videos
      `);

      const { rows: top10Rows } = await pool.query(`
        SELECT v.id, v.title, v.views, v.storage_mb, c.name AS category_name
        FROM public.videos v
        LEFT JOIN public.video_categories c ON c.id = v.category_id
        ORDER BY v.views DESC
        LIMIT 10
      `);

      const { rows: dayRows } = await pool.query(`
        SELECT to_char(view_date, 'YYYY-MM-DD') AS label, SUM(view_count)::int AS views
        FROM public.video_views_daily
        WHERE view_date >= CURRENT_DATE - INTERVAL '14 days'
        GROUP BY view_date
        ORDER BY view_date ASC
      `);

      const { rows: monthRows } = await pool.query(`
        SELECT to_char(view_date, 'YYYY-MM') AS label, SUM(view_count)::int AS views
        FROM public.video_views_daily
        GROUP BY to_char(view_date, 'YYYY-MM')
        ORDER BY label ASC
      `);

      return {
        totalVideos: Number(statRows[0].total_videos),
        totalViews: Number(statRows[0].total_views),
        totalStorageMb: Number(Number(statRows[0].total_storage_mb).toFixed(1)),
        top10Videos: top10Rows.map((r) => ({
          id: Number(r.id),
          title: r.title,
          views: Number(r.views),
          storage_mb: Number(r.storage_mb),
          category_name: r.category_name
        })),
        viewsByDay: dayRows.map((r) => ({ label: r.label, views: Number(r.views) })),
        viewsByMonth: monthRows.map((r) => ({ label: r.label, views: Number(r.views) }))
      };
    },

    async listCategories() {
      const { rows } = await pool.query(
        'SELECT id, name, slug, description FROM public.video_categories ORDER BY id ASC'
      );
      return rows.map((r) => ({ ...r, id: Number(r.id) }));
    },

    async listVideos({ search, categoryId }) {
      const conditions = [];
      const params = [];
      if (search) {
        params.push(`%${search}%`);
        conditions.push(`lower(v.title) LIKE lower($${params.length})`);
      }
      if (categoryId && categoryId !== 'all') {
        params.push(Number(categoryId));
        conditions.push(`v.category_id = $${params.length}`);
      }
      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const { rows } = await pool.query(
        `SELECT
           v.id, v.title, v.thumbnail, v.views, v.storage_mb, v.duration_sec,
           v.category_id, c.name AS category_name,
           v.uploaded_by, u.username AS uploader_name,
           v.created_at, v.updated_at
         FROM public.videos v
         LEFT JOIN public.video_categories c ON c.id = v.category_id
         LEFT JOIN public.users u ON u.id = v.uploaded_by
         ${whereClause}
         ORDER BY v.id DESC`,
        params
      );
      return rows.map(normVideo);
    },

    async getVideoById(id) {
      const { rows } = await pool.query('SELECT * FROM public.videos WHERE id = $1 LIMIT 1', [id]);
      return normVideo(rows[0]);
    },

    async createVideo({ title, thumbnail, views, storageMb, durationSec, categoryId, uploadedBy }) {
      const { rows: ins } = await pool.query(
        `INSERT INTO public.videos (title, thumbnail, views, storage_mb, duration_sec, category_id, uploaded_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id`,
        [title, thumbnail, views, storageMb, durationSec, categoryId, uploadedBy]
      );
      const { rows } = await pool.query(
        `SELECT v.*, c.name AS category_name
         FROM public.videos v
         LEFT JOIN public.video_categories c ON c.id = v.category_id
         WHERE v.id = $1`,
        [ins[0].id]
      );
      return normVideo(rows[0]);
    },

    async updateVideo(id, { title, thumbnail, views, storageMb, categoryId }) {
      await pool.query(
        `UPDATE public.videos
         SET title = $1, thumbnail = $2, views = $3, storage_mb = $4, category_id = $5, updated_at = NOW()
         WHERE id = $6`,
        [title, thumbnail, views, storageMb, categoryId, id]
      );
      const { rows } = await pool.query(
        `SELECT v.*, c.name AS category_name
         FROM public.videos v
         LEFT JOIN public.video_categories c ON c.id = v.category_id
         WHERE v.id = $1`,
        [id]
      );
      return normVideo(rows[0]);
    },

    async deleteVideo(id) {
      await pool.query('DELETE FROM public.videos WHERE id = $1', [id]);
    }
  };
}

const supabaseCfg = parseSupabaseConfig();
const repo = supabaseCfg ? createSupabaseAdapter(supabaseCfg) : createSqliteAdapter();

module.exports = {
  repo,
  hashPassword,
  makeThumbSvg,
  getDbStatus: () => ({
    engine: repo.engine,
    supabaseConfigured: repo.supabaseConfigured,
    supabaseUrl: repo.supabaseUrl
  })
};
