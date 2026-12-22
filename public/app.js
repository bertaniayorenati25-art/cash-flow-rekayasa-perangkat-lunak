const state = {
  user: null,
  transactions: [],
  filter: 'all',
  search: '',
  txType: 'expense',
  deleteTargetId: null
};

const CATEGORY_ICONS = {
  'Food & Dining': '🍽️',
  'Housing': '🏠',
  'Transportation': '🚗',
  'Subscriptions': '📱',
  'Shopping': '🛍️',
  'Salary': '💼',
  'Freelance': '💻',
  'Investments': '📈',
  'Other': '💳'
};

// Elements
const authView = document.getElementById('auth-view');
const appView = document.getElementById('app-view');
const authError = document.getElementById('auth-error');
const loginForm = document.getElementById('login-form');
const registerForm = document.getElementById('register-form');
const authTabs = document.getElementById('auth-tabs');

const txListEl = document.getElementById('tx-list');
const emptyStateEl = document.getElementById('empty-state');
const txCountEl = document.getElementById('tx-count');
const netBalanceEl = document.getElementById('net-balance');
const totalIncomeEl = document.getElementById('total-income');
const totalExpenseEl = document.getElementById('total-expense');
const userGreetingEl = document.getElementById('user-greeting');

const txModal = document.getElementById('tx-modal');
const txForm = document.getElementById('tx-form');
const modalTitle = document.getElementById('modal-title');
const deleteModal = document.getElementById('delete-modal');

// Helpers
function formatCurrency(num) {
  return '$' + Math.abs(num).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

async function api(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Request failed');
  }
  return data;
}

function showAuthError(msg) {
  authError.textContent = msg;
  authError.classList.remove('hidden');
}

function clearAuthError() {
  authError.classList.add('hidden');
}

// Auth Tab Switching
authTabs.addEventListener('click', (e) => {
  const btn = e.target.closest('.seg-btn');
  if (!btn) return;
  clearAuthError();
  authTabs.querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  if (btn.dataset.tab === 'login') {
    loginForm.classList.remove('hidden');
    registerForm.classList.add('hidden');
  } else {
    loginForm.classList.add('hidden');
    registerForm.classList.remove('hidden');
  }
});

// Login
loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearAuthError();
  try {
    const email = document.getElementById('login-email').value;
    const password = document.getElementById('login-password').value;
    const data = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    });
    state.user = data.user;
    await enterApp();
  } catch (err) {
    showAuthError(err.message);
  }
});

// Demo Login
document.getElementById('demo-login-btn').addEventListener('click', async () => {
  document.getElementById('login-email').value = 'demo@cashflow.app';
  document.getElementById('login-password').value = 'demo1234';
  loginForm.dispatchEvent(new Event('submit'));
});

// Password Show/Hide Toggle
const EYE_OPEN_SVG = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>';
const EYE_OFF_SVG = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>';

document.querySelectorAll('.pw-toggle').forEach(btn => {
  btn.addEventListener('click', () => {
    const input = document.getElementById(btn.dataset.target);
    if (!input) return;
    const isPassword = input.type === 'password';
    input.type = isPassword ? 'text' : 'password';
    btn.innerHTML = isPassword ? EYE_OFF_SVG : EYE_OPEN_SVG;
    btn.setAttribute('aria-label', isPassword ? 'Hide password' : 'Show password');
  });
});

// Register
registerForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearAuthError();
  try {
    const name = document.getElementById('reg-name').value;
    const email = document.getElementById('reg-email').value;
    const password = document.getElementById('reg-password').value;
    const confirmPassword = document.getElementById('reg-confirm-password').value;
    if (password !== confirmPassword) {
      showAuthError('Passwords do not match. Please re-enter.');
      return;
    }
    const data = await api('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password })
    });
    state.user = data.user;
    await enterApp();
  } catch (err) {
    showAuthError(err.message);
  }
});

// Logout
async function handleLogout() {
  await api('/api/auth/logout', { method: 'POST' });
  state.user = null;
  state.transactions = [];
  appView.classList.add('hidden');
  authView.classList.remove('hidden');
}

document.getElementById('logout-btn').addEventListener('click', handleLogout);
document.getElementById('mobile-logout-btn').addEventListener('click', handleLogout);

// App Init & Data Loading
async function enterApp() {
  authView.classList.add('hidden');
  appView.classList.remove('hidden');
  userGreetingEl.textContent = `Hi, ${state.user.name}`;
  await loadTransactions();
}

async function loadTransactions() {
  const data = await api('/api/transactions');
  state.transactions = data.transactions || [];
  renderDashboard();
}

function renderDashboard() {
  let income = 0;
  let expense = 0;
  state.transactions.forEach(tx => {
    if (tx.type === 'income') income += tx.amount;
    else expense += tx.amount;
  });
  const net = income - expense;

  netBalanceEl.textContent = (net < 0 ? '-' : '') + formatCurrency(net);
  totalIncomeEl.textContent = '+' + formatCurrency(income);
  totalExpenseEl.textContent = '-' + formatCurrency(expense);

  const query = state.search.trim().toLowerCase();
  const filtered = state.transactions.filter(tx => {
    if (state.filter !== 'all' && tx.type !== state.filter) return false;
    if (query) {
      return (
        tx.title.toLowerCase().includes(query) ||
        tx.category.toLowerCase().includes(query) ||
        (tx.note && tx.note.toLowerCase().includes(query))
      );
    }
    return true;
  });

  txCountEl.textContent = `${filtered.length} ${filtered.length === 1 ? 'item' : 'items'}`;
  txListEl.innerHTML = '';

  if (filtered.length === 0) {
    txListEl.classList.add('hidden');
    emptyStateEl.classList.remove('hidden');
    return;
  }

  txListEl.classList.remove('hidden');
  emptyStateEl.classList.add('hidden');

  filtered.forEach(tx => {
    const row = document.createElement('div');
    row.className = 'tx-row';
    const icon = CATEGORY_ICONS[tx.category] || '💳';
    const sign = tx.type === 'income' ? '+' : '-';

    row.innerHTML = `
      <div class="tx-left">
        <div class="tx-icon ${tx.type}">${icon}</div>
        <div class="tx-info">
          <div class="tx-title">${escapeHtml(tx.title)}</div>
          <div class="tx-meta">${escapeHtml(tx.category)} · ${escapeHtml(tx.date)}</div>
        </div>
      </div>
      <div class="tx-right">
        <div class="tx-amount ${tx.type}">${sign}${formatCurrency(tx.amount)}</div>
        <div class="tx-actions">
          <button type="button" class="tx-action-btn edit-btn" data-id="${tx.id}">Edit</button>
          <button type="button" class="tx-action-btn delete delete-btn" data-id="${tx.id}">Delete</button>
        </div>
      </div>
    `;
    txListEl.appendChild(row);
  });
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Filters & Search
document.getElementById('filter-tabs').addEventListener('click', (e) => {
  const btn = e.target.closest('.seg-btn');
  if (!btn) return;
  document.querySelectorAll('#filter-tabs .seg-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  state.filter = btn.dataset.filter;
  renderDashboard();
});

document.getElementById('search-input').addEventListener('input', (e) => {
  state.search = e.target.value;
  renderDashboard();
});

// Add / Edit Modal
function openTxModal(tx = null) {
  txForm.reset();
  if (tx) {
    modalTitle.textContent = 'Edit Transaction';
    document.getElementById('tx-id').value = tx.id;
    document.getElementById('tx-title').value = tx.title;
    document.getElementById('tx-amount').value = tx.amount;
    document.getElementById('tx-category').value = tx.category;
    document.getElementById('tx-date').value = tx.date;
    document.getElementById('tx-note').value = tx.note || '';
    setTxType(tx.type);
  } else {
    modalTitle.textContent = 'New Transaction';
    document.getElementById('tx-id').value = '';
    document.getElementById('tx-date').value = new Date().toISOString().split('T')[0];
    setTxType('expense');
  }
  txModal.classList.remove('hidden');
}

function setTxType(type) {
  state.txType = type;
  document.querySelectorAll('#tx-type-control .seg-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.type === type);
  });
}

document.getElementById('tx-type-control').addEventListener('click', (e) => {
  const btn = e.target.closest('.seg-btn');
  if (btn) setTxType(btn.dataset.type);
});

document.getElementById('desktop-add-btn').addEventListener('click', () => openTxModal());
document.getElementById('mobile-add-btn').addEventListener('click', () => openTxModal());
document.getElementById('empty-add-btn').addEventListener('click', () => openTxModal());
document.getElementById('close-modal-btn').addEventListener('click', () => txModal.classList.add('hidden'));

txForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = document.getElementById('tx-id').value;
  const payload = {
    type: state.txType,
    title: document.getElementById('tx-title').value,
    amount: document.getElementById('tx-amount').value,
    category: document.getElementById('tx-category').value,
    date: document.getElementById('tx-date').value,
    note: document.getElementById('tx-note').value
  };

  if (id) {
    await api(`/api/transactions/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
  } else {
    await api('/api/transactions', { method: 'POST', body: JSON.stringify(payload) });
  }

  txModal.classList.add('hidden');
  await loadTransactions();
});

// Edit & Delete Row Actions
txListEl.addEventListener('click', (e) => {
  const editBtn = e.target.closest('.edit-btn');
  if (editBtn) {
    const tx = state.transactions.find(t => t.id === editBtn.dataset.id);
    if (tx) openTxModal(tx);
    return;
  }
  const delBtn = e.target.closest('.delete-btn');
  if (delBtn) {
    state.deleteTargetId = delBtn.dataset.id;
    deleteModal.classList.remove('hidden');
  }
});

document.getElementById('cancel-delete-btn').addEventListener('click', () => {
  state.deleteTargetId = null;
  deleteModal.classList.add('hidden');
});

document.getElementById('confirm-delete-btn').addEventListener('click', async () => {
  if (!state.deleteTargetId) return;
  await api(`/api/transactions/${state.deleteTargetId}`, { method: 'DELETE' });
  state.deleteTargetId = null;
  deleteModal.classList.add('hidden');
  await loadTransactions();
});

// Boot
(async function init() {
  try {
    const data = await api('/api/auth/me');
    state.user = data.user;
    await enterApp();
  } catch {
    authView.classList.remove('hidden');
  }
})();
