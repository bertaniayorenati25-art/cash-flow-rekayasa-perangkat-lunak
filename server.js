const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const SECRET = process.env.SESSION_SECRET || 'cashflow-ios-secret-key-2026';
const DATA_DIR = process.env.VERCEL ? '/tmp' : path.join(__dirname, 'data');
const DB_PATH = path.join(DATA_DIR, 'db.json');
const PUBLIC_DIR = path.join(__dirname, 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json'
};

// --- Database Helpers ---
function ensureDb() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_PATH)) {
    const demoUserId = 'usr_demo_001';
    const initialData = {
      users: [
        {
          id: demoUserId,
          name: 'Alex Morgan',
          email: 'demo@cashflow.app',
          passwordHash: hashPassword('demo1234'),
          createdAt: new Date().toISOString()
        }
      ],
      transactions: [
        {
          id: 'tx_001',
          userId: demoUserId,
          type: 'income',
          title: 'Monthly Salary',
          category: 'Salary',
          amount: 4500.00,
          date: '2026-12-01',
          note: 'December payroll deposit',
          createdAt: '2026-12-01T09:00:00.000Z'
        },
        {
          id: 'tx_002',
          userId: demoUserId,
          type: 'expense',
          title: 'Apartment Rent',
          category: 'Housing',
          amount: 1450.00,
          date: '2026-12-03',
          note: 'Monthly rent payment',
          createdAt: '2026-12-03T10:30:00.000Z'
        },
        {
          id: 'tx_003',
          userId: demoUserId,
          type: 'expense',
          title: 'Whole Foods Market',
          category: 'Food & Dining',
          amount: 128.45,
          date: '2026-12-10',
          note: 'Weekly groceries',
          createdAt: '2026-12-10T17:15:00.000Z'
        },
        {
          id: 'tx_004',
          userId: demoUserId,
          type: 'income',
          title: 'UI Design Freelance',
          category: 'Freelance',
          amount: 850.00,
          date: '2026-12-15',
          note: 'Mobile app prototype',
          createdAt: '2026-12-15T14:20:00.000Z'
        },
        {
          id: 'tx_005',
          userId: demoUserId,
          type: 'expense',
          title: 'Apple One & iCloud+',
          category: 'Subscriptions',
          amount: 24.95,
          date: '2026-12-18',
          note: 'Monthly subscription',
          createdAt: '2026-12-18T08:00:00.000Z'
        }
      ]
    };
    fs.writeFileSync(DB_PATH, JSON.stringify(initialData, null, 2));
  }
}

function readDb() {
  ensureDb();
  return JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
}

function writeDb(data) {
  ensureDb();
  fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2));
}

// --- Auth Helpers ---
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  const [salt, key] = storedHash.split(':');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(key, 'hex'), Buffer.from(derived, 'hex'));
}

function signToken(payload) {
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyToken(token) {
  if (!token || !token.includes('.')) return null;
  const [data, sig] = token.split('.');
  const expectedSig = crypto.createHmac('sha256', SECRET).update(data).digest('base64url');
  if (sig.length !== expectedSig.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))) return null;
  try {
    return JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

function getAuthToken(req) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7);
  }
  const cookieHeader = req.headers.cookie || '';
  const match = cookieHeader.split(';').map(c => c.trim()).find(c => c.startsWith('cf_token='));
  return match ? decodeURIComponent(match.split('=')[1]) : null;
}

function getUserId(req) {
  const token = getAuthToken(req);
  const payload = verifyToken(token);
  return payload && payload.userId ? payload.userId : null;
}

function sendJson(res, status, data, extraHeaders = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...extraHeaders });
  res.end(JSON.stringify(data));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', chunk => { raw += chunk; });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = url.pathname;
  const method = req.method;

  try {
    // --- Auth Routes ---
    if (pathname === '/api/auth/register' && method === 'POST') {
      const { name, email, password } = await readBody(req);
      if (!name || !email || !password) {
        return sendJson(res, 400, { error: 'Name, email, and password are required.' });
      }
      if (password.length < 6) {
        return sendJson(res, 400, { error: 'Password must be at least 6 characters.' });
      }
      const db = readDb();
      const normalizedEmail = email.trim().toLowerCase();
      if (db.users.some(u => u.email === normalizedEmail)) {
        return sendJson(res, 409, { error: 'An account with this email already exists.' });
      }
      const newUser = {
        id: 'usr_' + crypto.randomBytes(6).toString('hex'),
        name: name.trim(),
        email: normalizedEmail,
        passwordHash: hashPassword(password),
        createdAt: new Date().toISOString()
      };
      db.users.push(newUser);
      writeDb(db);
      const token = signToken({ userId: newUser.id, email: newUser.email });
      return sendJson(res, 201, {
        user: { id: newUser.id, name: newUser.name, email: newUser.email },
        token
      }, { 'Set-Cookie': `cf_token=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=604800` });
    }

    if (pathname === '/api/auth/login' && method === 'POST') {
      const { email, password } = await readBody(req);
      if (!email || !password) {
        return sendJson(res, 400, { error: 'Email and password are required.' });
      }
      const db = readDb();
      const normalizedEmail = email.trim().toLowerCase();
      const user = db.users.find(u => u.email === normalizedEmail);
      if (!user || !verifyPassword(password, user.passwordHash)) {
        return sendJson(res, 401, { error: 'Invalid email or password.' });
      }
      const token = signToken({ userId: user.id, email: user.email });
      return sendJson(res, 200, {
        user: { id: user.id, name: user.name, email: user.email },
        token
      }, { 'Set-Cookie': `cf_token=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=604800` });
    }

    if (pathname === '/api/auth/logout' && method === 'POST') {
      return sendJson(res, 200, { ok: true }, { 'Set-Cookie': 'cf_token=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0' });
    }

    if (pathname === '/api/auth/me' && method === 'GET') {
      const userId = getUserId(req);
      if (!userId) return sendJson(res, 401, { error: 'Unauthorized. Please sign in.' });
      const db = readDb();
      const user = db.users.find(u => u.id === userId);
      if (!user) return sendJson(res, 404, { error: 'User not found.' });
      return sendJson(res, 200, { user: { id: user.id, name: user.name, email: user.email } });
    }

    // --- Transaction CRUD Routes ---
    if (pathname === '/api/transactions' && method === 'GET') {
      const userId = getUserId(req);
      if (!userId) return sendJson(res, 401, { error: 'Unauthorized. Please sign in.' });
      const db = readDb();
      const userTx = db.transactions
        .filter(t => t.userId === userId)
        .sort((a, b) => new Date(b.date) - new Date(a.date) || new Date(b.createdAt) - new Date(a.createdAt));
      return sendJson(res, 200, { transactions: userTx });
    }

    if (pathname === '/api/transactions' && method === 'POST') {
      const userId = getUserId(req);
      if (!userId) return sendJson(res, 401, { error: 'Unauthorized. Please sign in.' });
      const { type, title, category, amount, date, note } = await readBody(req);
      if (!['income', 'expense'].includes(type)) {
        return sendJson(res, 400, { error: 'Type must be income or expense.' });
      }
      if (!title || !category || !amount || !date) {
        return sendJson(res, 400, { error: 'Title, category, amount, and date are required.' });
      }
      const parsedAmount = parseFloat(amount);
      if (isNaN(parsedAmount) || parsedAmount <= 0) {
        return sendJson(res, 400, { error: 'Amount must be a positive number.' });
      }
      const db = readDb();
      const tx = {
        id: 'tx_' + crypto.randomBytes(6).toString('hex'),
        userId,
        type,
        title: title.trim(),
        category: category.trim(),
        amount: Math.round(parsedAmount * 100) / 100,
        date,
        note: (note || '').trim(),
        createdAt: new Date().toISOString()
      };
      db.transactions.push(tx);
      writeDb(db);
      return sendJson(res, 201, { transaction: tx });
    }

    if (pathname.startsWith('/api/transactions/')) {
      const userId = getUserId(req);
      if (!userId) return sendJson(res, 401, { error: 'Unauthorized. Please sign in.' });
      const id = pathname.split('/').pop();
      const db = readDb();
      const idx = db.transactions.findIndex(t => t.id === id && t.userId === userId);
      if (idx === -1) return sendJson(res, 404, { error: 'Transaction not found.' });

      if (method === 'PUT') {
        const { type, title, category, amount, date, note } = await readBody(req);
        const parsedAmount = parseFloat(amount);
        if (isNaN(parsedAmount) || parsedAmount <= 0) {
          return sendJson(res, 400, { error: 'Amount must be a positive number.' });
        }
        db.transactions[idx] = {
          ...db.transactions[idx],
          type: ['income', 'expense'].includes(type) ? type : db.transactions[idx].type,
          title: title ? title.trim() : db.transactions[idx].title,
          category: category ? category.trim() : db.transactions[idx].category,
          amount: Math.round(parsedAmount * 100) / 100,
          date: date || db.transactions[idx].date,
          note: note !== undefined ? note.trim() : db.transactions[idx].note,
          updatedAt: new Date().toISOString()
        };
        writeDb(db);
        return sendJson(res, 200, { transaction: db.transactions[idx] });
      }

      if (method === 'DELETE') {
        db.transactions.splice(idx, 1);
        writeDb(db);
        return sendJson(res, 200, { ok: true });
      }
    }

    // --- Static Files ---
    const safePath = pathname === '/' ? '/index.html' : pathname;
    const filePath = path.join(PUBLIC_DIR, path.normalize(safePath));
    if (filePath.startsWith(PUBLIC_DIR) && fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      const ext = path.extname(filePath);
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      return fs.createReadStream(filePath).pipe(res);
    }

    res.writeHead(404);
    res.end('Not Found');
  } catch (err) {
    sendJson(res, 500, { error: err.message || 'Internal Server Error' });
  }
});

if (require.main === module) {
  server.listen(PORT, () => {
    ensureDb();
    console.log(`CashFlow server running at http://localhost:${PORT}`);
  });
}

module.exports = server;
