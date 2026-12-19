const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const DB_PATH = path.join(__dirname, 'app.db');
const PASSWORD_SALT = 'vibe_video_admin_salt_2026';

function hashPassword(plain) {
  return crypto
    .createHash('sha256')
    .update(`${PASSWORD_SALT}:${plain}`)
    .digest('hex');
}

function makeThumbSvg(label, bg1, bg2) {
  const safe = String(label).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180" viewBox="0 0 320 180">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${bg1}"/>
        <stop offset="100%" stop-color="${bg2}"/>
      </linearGradient>
    </defs>
    <rect width="320" height="180" rx="14" fill="url(#g)"/>
    <circle cx="160" cy="76" r="24" fill="rgba(255,255,255,0.22)"/>
    <polygon points="153,65 174,76 153,87" fill="#ffffff"/>
    <text x="160" y="138" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="14" font-weight="600" fill="#ffffff">${safe}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function initDatabase(dbPath = DB_PATH) {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'USER' CHECK (role IN ('ADMIN', 'USER')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS video_categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      slug TEXT NOT NULL UNIQUE,
      description TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS videos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      thumbnail TEXT NOT NULL,
      views INTEGER NOT NULL DEFAULT 0,
      storage_mb REAL NOT NULL DEFAULT 0,
      duration_sec INTEGER NOT NULL DEFAULT 0,
      category_id INTEGER REFERENCES video_categories(id) ON DELETE SET NULL,
      uploaded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS video_views_daily (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      video_id INTEGER REFERENCES videos(id) ON DELETE CASCADE,
      view_date TEXT NOT NULL,
      view_count INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS password_reset_tokens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      expires_at TEXT NOT NULL
    );
  `);

  // Seed users: admin1 + user1..user10
  const userCount = db.prepare('SELECT COUNT(*) AS cnt FROM users').get().cnt;
  if (userCount === 0) {
    const insertUser = db.prepare(
      'INSERT INTO users (username, email, password_hash, role) VALUES (?, ?, ?, ?)'
    );
    const defaultHash = hashPassword('123456');
    insertUser.run('admin1', 'admin1@gmail.com', defaultHash, 'ADMIN');
    for (let i = 1; i <= 10; i++) {
      insertUser.run(`user${i}`, `user${i}@gmail.com`, defaultHash, 'USER');
    }
  }

  // Seed categories
  const catCount = db.prepare('SELECT COUNT(*) AS cnt FROM video_categories').get().cnt;
  if (catCount === 0) {
    const insertCat = db.prepare(
      'INSERT INTO video_categories (name, slug, description) VALUES (?, ?, ?)'
    );
    const categories = [
      ['Vibe Coding', 'vibe-coding', 'Hướng dẫn lập trình cùng AI và Antigravity'],
      ['Web Development', 'web-development', 'HTML, CSS, JavaScript hiện đại'],
      ['Database & SQL', 'database-sql', 'CSV, SQLite và Supabase PostgreSQL'],
      ['AI & Automation', 'ai-automation', 'API bên thứ 3, Cronjob và Workflow tự động'],
      ['UI/UX Design', 'ui-ux-design', 'Figma, Light Mode Design System và ThreeJS']
    ];
    for (const [name, slug, desc] of categories) {
      insertCat.run(name, slug, desc);
    }
  }

  // Seed videos (12 videos so Top 10 Bar Chart is meaningful)
  const videoCount = db.prepare('SELECT COUNT(*) AS cnt FROM videos').get().cnt;
  if (videoCount === 0) {
    const admin = db.prepare("SELECT id FROM users WHERE username = 'admin1'").get();
    const adminId = admin ? admin.id : 1;
    const insertVideo = db.prepare(`
      INSERT INTO videos (title, thumbnail, views, storage_mb, duration_sec, category_id, uploaded_by)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const seedVideos = [
      ['Bài 1: Làm quen Antigravity & Vibe Coding', makeThumbSvg('Vibe Coding #1', '#2563EB', '#38BDF8'), 15420, 245.5, 1240, 1, adminId],
      ['Bài 2: Viết file PRD.md & Spec chuẩn chỉnh', makeThumbSvg('Markdown Spec', '#4F46E5', '#818CF8'), 12890, 198.0, 980, 1, adminId],
      ['HTML CSS JS Light Mode Admin Dashboard', makeThumbSvg('Light Mode UI', '#0EA5E9', '#22D3EE'), 18750, 312.4, 1520, 2, adminId],
      ['SQLite từ A đến Z cho người mới bắt đầu', makeThumbSvg('SQLite Mastery', '#0D9488', '#34D399'), 21340, 420.8, 1890, 3, adminId],
      ['Kết nối Supabase & Thiết kế Bảng Users', makeThumbSvg('Supabase DB', '#059669', '#10B981'), 19680, 365.2, 1650, 3, adminId],
      ['Xây dựng trang Phân Quyền ADMIN & USER', makeThumbSvg('RBAC Auth', '#7C3AED', '#A78BFA'), 14210, 275.0, 1340, 2, adminId],
      ['Deploy Website lên Cloudflare Pages miễn phí', makeThumbSvg('Cloudflare', '#EA580C', '#FB923C'), 16540, 290.6, 1180, 4, adminId],
      ['Tự động hóa tác vụ với Cronjob mỗi ngày', makeThumbSvg('Cronjob Auto', '#D97706', '#FBBF24'), 11230, 184.5, 920, 4, adminId],
      ['YouTube Ranking App — Dự án tổng hợp Tuần 3', makeThumbSvg('YT Ranking', '#DC2626', '#F87171'), 24890, 518.9, 2140, 1, adminId],
      ['Tích hợp API Thời Tiết & Biểu đồ Chart.js', makeThumbSvg('Weather API', '#0284C7', '#60A5FA'), 13650, 230.2, 1080, 4, adminId],
      ['Thiết kế giao diện Figma sang Code HTML/CSS', makeThumbSvg('Figma to Code', '#DB2777', '#F472B6'), 9420, 215.7, 1020, 5, adminId],
      ['Giới thiệu ThreeJS 3D cơ bản trên Web', makeThumbSvg('ThreeJS 3D', '#334155', '#64748B'), 8150, 340.0, 1410, 5, adminId]
    ];

    for (const v of seedVideos) {
      insertVideo.run(...v);
    }
  }

  // Seed daily & monthly views for Line Chart
  const dailyCount = db.prepare('SELECT COUNT(*) AS cnt FROM video_views_daily').get().cnt;
  if (dailyCount === 0) {
    const firstVideo = db.prepare('SELECT id FROM videos ORDER BY id ASC LIMIT 1').get();
    const vidId = firstVideo ? firstVideo.id : 1;
    const insertDaily = db.prepare(
      'INSERT INTO video_views_daily (video_id, view_date, view_count) VALUES (?, ?, ?)'
    );

    const today = new Date();
    // 14 recent days
    const dailyValues = [4120, 4680, 4390, 5120, 5840, 6210, 5950, 6780, 7120, 6890, 7540, 8120, 7890, 8640];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const iso = d.toISOString().slice(0, 10);
      insertDaily.run(vidId, iso, dailyValues[13 - i]);
    }

    // Previous 5 months (1 representative entry per month so monthly chart shows 6 months total)
    const pastMonthlyValues = [68500, 82400, 96200, 114800, 138500];
    for (let m = 5; m >= 1; m--) {
      const d = new Date(today.getFullYear(), today.getMonth() - m, 15);
      const iso = d.toISOString().slice(0, 10);
      insertDaily.run(vidId, iso, pastMonthlyValues[5 - m]);
    }
  }

  return db;
}

if (require.main === module) {
  const db = initDatabase();
  const u = db.prepare('SELECT COUNT(*) AS cnt FROM users').get().cnt;
  const v = db.prepare('SELECT COUNT(*) AS cnt FROM videos').get().cnt;
  const c = db.prepare('SELECT COUNT(*) AS cnt FROM video_categories').get().cnt;
  console.log(`SQLite database initialized at ${DB_PATH} (users=${u}, categories=${c}, videos=${v})`);
  db.close();
}

module.exports = {
  DB_PATH,
  initDatabase,
  hashPassword,
  makeThumbSvg
};
