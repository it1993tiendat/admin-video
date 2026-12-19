const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { URL } = require('node:url');
const { repo, hashPassword, makeThumbSvg, getDbStatus } = require('./db');

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = path.join(__dirname, '..');
const DOCS_ZIP_PATH = path.join(__dirname, '..', 'video-admin-docs.zip');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.zip': 'application/zip'
};

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body)
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 2 * 1024 * 1024) {
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      if (!data.trim()) return resolve({});
      try {
        resolve(JSON.parse(data));
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

async function getAuthUser(req) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;

  const user = await repo.getSessionUser(token);
  if (!user) return null;
  return { token, user };
}

function serveStaticFile(res, filePath) {
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    return false;
  }
  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME_TYPES[ext] || 'application/octet-stream';
  const content = fs.readFileSync(filePath);
  const headers = {
    'Content-Type': mime,
    'Content-Length': content.length
  };
  if (ext === '.zip') {
    headers['Content-Disposition'] = `attachment; filename="${path.basename(filePath)}"`;
  }
  res.writeHead(200, headers);
  res.end(content);
  return true;
}

async function handleApi(req, res, urlObj) {
  const method = req.method.toUpperCase();
  const pathname = urlObj.pathname;

  if (method === 'GET' && pathname === '/api/health') {
    return sendJson(res, 200, { ok: true, db: getDbStatus() });
  }

  // ---- AUTH ----
  if (method === 'POST' && pathname === '/api/auth/login') {
    const body = await readJsonBody(req);
    const identifier = String(body.identifier || body.username || body.email || '').trim();
    const password = String(body.password || '');

    if (!identifier || !password) {
      return sendJson(res, 400, { error: 'Vui lòng nhập đầy đủ tên đăng nhập/email và mật khẩu.' });
    }

    const user = await repo.findUserByIdentifier(identifier);
    if (!user || user.password_hash !== hashPassword(password)) {
      return sendJson(res, 401, { error: 'Tài khoản hoặc mật khẩu không chính xác.' });
    }

    const token = await repo.createSession(user.id);
    return sendJson(res, 200, {
      token,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        role: user.role,
        created_at: user.created_at
      }
    });
  }

  if (method === 'POST' && pathname === '/api/auth/register') {
    const body = await readJsonBody(req);
    const username = String(body.username || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');

    if (!username || !email || !password) {
      return sendJson(res, 400, { error: 'Vui lòng điền đầy đủ username, email và mật khẩu.' });
    }
    if (username.length < 3) {
      return sendJson(res, 400, { error: 'Username phải có ít nhất 3 ký tự.' });
    }
    if (!email.includes('@')) {
      return sendJson(res, 400, { error: 'Email không hợp lệ.' });
    }
    if (password.length < 6) {
      return sendJson(res, 400, { error: 'Mật khẩu phải có ít nhất 6 ký tự.' });
    }

    if (await repo.userExists(username, email)) {
      return sendJson(res, 409, { error: 'Username hoặc email đã tồn tại trong hệ thống.' });
    }

    const newUser = await repo.createUser(username, email, hashPassword(password), 'USER');
    const token = await repo.createSession(newUser.id);
    return sendJson(res, 201, {
      message: 'Đăng ký tài khoản thành công!',
      token,
      user: newUser
    });
  }

  if (method === 'POST' && pathname === '/api/auth/forgot-password') {
    const body = await readJsonBody(req);
    const email = String(body.email || '').trim().toLowerCase();
    if (!email) {
      return sendJson(res, 400, { error: 'Vui lòng nhập email đã đăng ký.' });
    }
    const user = await repo.findUserByEmail(email);
    if (!user) {
      return sendJson(res, 404, { error: 'Không tìm thấy tài khoản với email này.' });
    }

    const resetCode = String(Math.floor(100000 + Math.random() * 900000));
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    await repo.createResetToken(user.id, resetCode, expiresAt);

    return sendJson(res, 200, {
      message: 'Đã tạo mã đặt lại mật khẩu (hiệu lực 15 phút).',
      demoResetCode: resetCode
    });
  }

  if (method === 'POST' && pathname === '/api/auth/reset-password') {
    const body = await readJsonBody(req);
    const email = String(body.email || '').trim().toLowerCase();
    const token = String(body.token || '').trim();
    const newPassword = String(body.newPassword || '');

    if (!email || !token || newPassword.length < 6) {
      return sendJson(res, 400, { error: 'Vui lòng nhập email, mã xác nhận và mật khẩu mới (>= 6 ký tự).' });
    }

    const user = await repo.findUserByEmail(email);
    if (!user) {
      return sendJson(res, 404, { error: 'Email không tồn tại.' });
    }

    const ok = await repo.verifyAndConsumeResetToken(user.id, token);
    if (!ok) {
      return sendJson(res, 400, { error: 'Mã xác nhận không hợp lệ hoặc đã hết hạn.' });
    }

    await repo.updateUserPassword(user.id, hashPassword(newPassword));
    return sendJson(res, 200, { message: 'Đặt lại mật khẩu thành công! Bạn có thể đăng nhập ngay.' });
  }

  // ---- PROTECTED ----
  const auth = await getAuthUser(req);
  if (!auth) {
    return sendJson(res, 401, { error: 'Phiên đăng nhập hết hạn hoặc chưa đăng nhập.' });
  }

  if (method === 'GET' && pathname === '/api/auth/me') {
    return sendJson(res, 200, { user: auth.user, db: getDbStatus() });
  }

  if (method === 'POST' && pathname === '/api/auth/logout') {
    await repo.deleteSession(auth.token);
    return sendJson(res, 200, { message: 'Đã đăng xuất.' });
  }

  // ---- DASHBOARD ----
  if (method === 'GET' && pathname === '/api/dashboard/summary') {
    const summary = await repo.getDashboardSummary();
    return sendJson(res, 200, summary);
  }

  // ---- CATEGORIES ----
  if (method === 'GET' && pathname === '/api/categories') {
    const categories = await repo.listCategories();
    return sendJson(res, 200, { categories });
  }

  // ---- VIDEOS ----
  if (method === 'GET' && pathname === '/api/videos') {
    const search = (urlObj.searchParams.get('search') || '').trim();
    const categoryId = urlObj.searchParams.get('categoryId');
    const videos = await repo.listVideos({ search, categoryId });
    return sendJson(res, 200, { videos });
  }

  if (method === 'POST' && pathname === '/api/videos') {
    const body = await readJsonBody(req);
    const title = String(body.title || '').trim();
    if (!title) {
      return sendJson(res, 400, { error: 'Tiêu đề video không được để trống.' });
    }
    const views = Math.max(0, Number(body.views) || 0);
    const storageMb = Math.max(0, Number(body.storage_mb) || 120);
    const durationSec = Math.max(0, Number(body.duration_sec) || 600);
    const categoryId = body.category_id ? Number(body.category_id) : 1;
    const thumbnail =
      String(body.thumbnail || '').trim() ||
      makeThumbSvg(title.slice(0, 18), '#2563EB', '#38BDF8');

    const created = await repo.createVideo({
      title,
      thumbnail,
      views,
      storageMb,
      durationSec,
      categoryId,
      uploadedBy: auth.user.id
    });
    return sendJson(res, 201, { message: 'Thêm video thành công!', video: created });
  }

  const videoMatch = pathname.match(/^\/api\/videos\/(\d+)$/);
  if (videoMatch) {
    const videoId = Number(videoMatch[1]);
    const existing = await repo.getVideoById(videoId);
    if (!existing) {
      return sendJson(res, 404, { error: 'Không tìm thấy video.' });
    }

    if (method === 'PUT') {
      const body = await readJsonBody(req);
      const title = String(body.title ?? existing.title).trim();
      if (!title) {
        return sendJson(res, 400, { error: 'Tiêu đề video không được để trống.' });
      }
      const thumbnail = String(body.thumbnail ?? existing.thumbnail).trim() || existing.thumbnail;
      const views = body.views !== undefined ? Math.max(0, Number(body.views) || 0) : existing.views;
      const storageMb =
        body.storage_mb !== undefined ? Math.max(0, Number(body.storage_mb) || 0) : existing.storage_mb;
      const categoryId =
        body.category_id !== undefined ? Number(body.category_id) : existing.category_id;

      const updated = await repo.updateVideo(videoId, {
        title,
        thumbnail,
        views,
        storageMb,
        categoryId
      });
      return sendJson(res, 200, { message: 'Cập nhật video thành công!', video: updated });
    }

    if (method === 'DELETE') {
      await repo.deleteVideo(videoId);
      return sendJson(res, 200, { message: 'Đã xóa video thành công!' });
    }
  }

  // ---- ROLE MANAGEMENT (ADMIN ONLY) ----
  if (method === 'GET' && pathname === '/api/users') {
    if (auth.user.role !== 'ADMIN') {
      return sendJson(res, 403, { error: 'Bạn không có quyền truy cập trang Phân Quyền (chỉ dành cho ADMIN).' });
    }
    const users = await repo.listUsers();
    return sendJson(res, 200, { users });
  }

  const userRoleMatch = pathname.match(/^\/api\/users\/(\d+)\/role$/);
  if (method === 'PATCH' && userRoleMatch) {
    if (auth.user.role !== 'ADMIN') {
      return sendJson(res, 403, { error: 'Chỉ tài khoản ADMIN mới được phép phân quyền.' });
    }
    const targetId = Number(userRoleMatch[1]);
    const body = await readJsonBody(req);
    const newRole = String(body.role || '').toUpperCase();

    if (newRole !== 'ADMIN' && newRole !== 'USER') {
      return sendJson(res, 400, { error: 'Role không hợp lệ. Chỉ chấp nhận ADMIN hoặc USER.' });
    }

    const target = await repo.findUserById(targetId);
    if (!target) {
      return sendJson(res, 404, { error: 'Không tìm thấy tài khoản.' });
    }

    if (target.id === auth.user.id && newRole !== 'ADMIN') {
      return sendJson(res, 400, { error: 'Không thể tự hạ quyền của chính tài khoản ADMIN đang đăng nhập.' });
    }

    const updated = await repo.updateUserRole(targetId, newRole);
    return sendJson(res, 200, {
      message: `Đã cập nhật quyền của ${updated.username} thành ${updated.role}.`,
      user: updated
    });
  }

  return sendJson(res, 404, { error: 'API endpoint not found.' });
}

async function start() {
  await repo.init();

  const server = http.createServer(async (req, res) => {
    try {
      const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
      const pathname = urlObj.pathname;

      if (pathname.startsWith('/api/')) {
        return await handleApi(req, res, urlObj);
      }

      if (pathname === '/download/docs.zip') {
        if (serveStaticFile(res, DOCS_ZIP_PATH)) return;
        return sendJson(res, 404, { error: 'Docs ZIP not found.' });
      }

      const safeRel = pathname === '/' ? '/index.html' : pathname;
      const isAllowed =
        /^\/[a-zA-Z0-9_-]+\.html$/.test(safeRel) ||
        safeRel.startsWith('/css/') ||
        safeRel.startsWith('/js/') ||
        safeRel === '/video-admin-docs.zip';
      if (!isAllowed) {
        res.writeHead(403);
        return res.end('Forbidden');
      }
      const resolved = path.normalize(path.join(PUBLIC_DIR, safeRel));
      if (!resolved.startsWith(PUBLIC_DIR)) {
        res.writeHead(403);
        return res.end('Forbidden');
      }

      if (serveStaticFile(res, resolved)) return;

      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 Not Found');
    } catch (err) {
      console.error('[Server Error]', err);
      sendJson(res, 500, { error: err.message || 'Internal Server Error' });
    }
  });

  server.listen(PORT, () => {
    const status = getDbStatus();
    console.log(`Video Admin Portal running at http://localhost:${PORT}`);
    console.log(`Database mode: ${status.engine.toUpperCase()} (${status.supabaseUrl || 'local SQLite'})`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
