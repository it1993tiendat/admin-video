const TOKEN_KEY = 'video_admin_token';
const USER_KEY = 'video_admin_user';

const SUPABASE_URL = 'https://geopvieetgkrpkdoevgb.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_S1ulnXySvGSRXitn3QAdsg_Bfe6Q1xX';

function isLocalNodeServer() {
  const host = window.location.hostname;
  return (
    (host === 'localhost' || host === '127.0.0.1') &&
    window.location.protocol.startsWith('http')
  );
}

function makeClientThumbSvg(label) {
  const safe = String(label || 'Video')
    .slice(0, 18)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180" viewBox="0 0 320 180">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#2563EB"/><stop offset="100%" stop-color="#38BDF8"/></linearGradient></defs>
    <rect width="320" height="180" rx="14" fill="url(#g)"/>
    <circle cx="160" cy="76" r="24" fill="rgba(255,255,255,0.22)"/>
    <polygon points="153,65 174,76 153,87" fill="#ffffff"/>
    <text x="160" y="138" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="14" font-weight="600" fill="#ffffff">${safe}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

async function callSupabaseRpc(fnName, params) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fnName}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: SUPABASE_PUBLISHABLE_KEY,
      Authorization: `Bearer ${SUPABASE_PUBLISHABLE_KEY}`
    },
    body: JSON.stringify(params || {})
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || data.error || `HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

async function dispatchSupabaseApi(url, options, token) {
  const method = (options.method || 'GET').toUpperCase();
  const body = options.body || {};
  const [pathname, queryStr] = url.split('?');
  const qs = new URLSearchParams(queryStr || '');

  if (method === 'POST' && pathname === '/api/auth/login') {
    return callSupabaseRpc('va_login', {
      p_identifier: body.identifier || body.username || body.email || '',
      p_password: body.password || ''
    });
  }
  if (method === 'POST' && pathname === '/api/auth/register') {
    return callSupabaseRpc('va_register', {
      p_username: body.username || '',
      p_email: body.email || '',
      p_password: body.password || ''
    });
  }
  if (method === 'POST' && pathname === '/api/auth/forgot-password') {
    return callSupabaseRpc('va_forgot_password', { p_email: body.email || '' });
  }
  if (method === 'POST' && pathname === '/api/auth/reset-password') {
    return callSupabaseRpc('va_reset_password', {
      p_email: body.email || '',
      p_token: body.token || '',
      p_new_password: body.newPassword || ''
    });
  }
  if (method === 'GET' && pathname === '/api/auth/me') {
    return callSupabaseRpc('va_me', { p_token: token });
  }
  if (method === 'POST' && pathname === '/api/auth/logout') {
    return callSupabaseRpc('va_logout', { p_token: token });
  }
  if (method === 'GET' && pathname === '/api/dashboard/summary') {
    return callSupabaseRpc('va_dashboard_summary', { p_token: token });
  }
  if (method === 'GET' && pathname === '/api/categories') {
    return callSupabaseRpc('va_list_categories', { p_token: token });
  }
  if (method === 'GET' && pathname === '/api/videos') {
    const cat = qs.get('categoryId');
    return callSupabaseRpc('va_list_videos', {
      p_token: token,
      p_search: qs.get('search') || '',
      p_category_id: cat && cat !== 'all' ? Number(cat) : null
    });
  }
  if (method === 'POST' && pathname === '/api/videos') {
    const thumb = (body.thumbnail || '').trim() || makeClientThumbSvg(body.title);
    return callSupabaseRpc('va_create_video', {
      p_token: token,
      p_title: body.title || '',
      p_thumbnail: thumb,
      p_views: Number(body.views) || 0,
      p_storage_mb: Number(body.storage_mb) || 120,
      p_category_id: Number(body.category_id) || 1
    });
  }
  const vidMatch = pathname.match(/^\/api\/videos\/(\d+)$/);
  if (vidMatch) {
    const id = Number(vidMatch[1]);
    if (method === 'PUT') {
      return callSupabaseRpc('va_update_video', {
        p_token: token,
        p_id: id,
        p_title: body.title ?? null,
        p_thumbnail: body.thumbnail ?? null,
        p_views: body.views !== undefined ? Number(body.views) : null,
        p_storage_mb: body.storage_mb !== undefined ? Number(body.storage_mb) : null,
        p_category_id: body.category_id !== undefined ? Number(body.category_id) : null
      });
    }
    if (method === 'DELETE') {
      return callSupabaseRpc('va_delete_video', { p_token: token, p_id: id });
    }
  }
  if (method === 'GET' && pathname === '/api/users') {
    return callSupabaseRpc('va_list_users', { p_token: token });
  }
  const roleMatch = pathname.match(/^\/api\/users\/(\d+)\/role$/);
  if (method === 'PATCH' && roleMatch) {
    return callSupabaseRpc('va_update_user_role', {
      p_token: token,
      p_target_id: Number(roleMatch[1]),
      p_new_role: body.role || ''
    });
  }
  throw new Error(`Unsupported endpoint: ${method} ${pathname}`);
}

window.AppApi = {
  getToken() {
    return localStorage.getItem(TOKEN_KEY) || '';
  },

  setSession(token, user) {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  },

  clearSession() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  },

  getCachedUser() {
    try {
      return JSON.parse(localStorage.getItem(USER_KEY) || 'null');
    } catch {
      return null;
    }
  },

  async request(url, options = {}) {
    const token = this.getToken();

    // Online (GitHub Pages / static hosting) -> call Supabase REST RPC directly
    if (!isLocalNodeServer()) {
      return dispatchSupabaseApi(url, options, token);
    }

    // Local Node.js server
    const headers = Object.assign({ 'Content-Type': 'application/json' }, options.headers || {});
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const res = await fetch(url, {
      method: options.method || 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || `HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return data;
  },

  formatNumber(num) {
    return new Intl.NumberFormat('vi-VN').format(Number(num) || 0);
  },

  formatStorage(mb) {
    const val = Number(mb) || 0;
    if (val >= 1024) {
      return `${(val / 1024).toFixed(2)} GB`;
    }
    return `${val.toFixed(1)} MB`;
  },

  showToast(message, type = 'success') {
    let el = document.getElementById('app-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'app-toast';
      el.className = 'toast';
      document.body.appendChild(el);
    }
    el.textContent = message;
    el.className = `toast ${type} show`;
    clearTimeout(window.__toastTimer);
    window.__toastTimer = setTimeout(() => {
      el.classList.remove('show');
    }, 3000);
  }
};
