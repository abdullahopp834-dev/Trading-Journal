// ===== Data Layer =====
const STORAGE_KEY = 'rr_journal_entries';

function getEntries() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveEntries(entries) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
}

function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function addEntry(entry) {
  const entries = getEntries();
  entry.id = generateId();
  entry.createdAt = Date.now();
  entries.push(entry);
  saveEntries(entries);
  return entry;
}

function updateEntry(id, updates) {
  const entries = getEntries();
  const idx = entries.findIndex(e => e.id === id);
  if (idx !== -1) {
    entries[idx] = { ...entries[idx], ...updates };
    saveEntries(entries);
  }
}

function deleteEntry(id) {
  const entries = getEntries().filter(e => e.id !== id);
  saveEntries(entries);
}

// ===== Statistics =====
function calcStats(entries) {
  const ratios = ['1:1', '1:2', '1:3', '1:4', '1:5'];
  const stats = {};

  ratios.forEach(rr => {
    const filtered = entries.filter(e => e.rr === rr);
    const wins = filtered.filter(e => e.result === 'win').length;
    const losses = filtered.filter(e => e.result === 'loss').length;
    const total = filtered.length;
    const winRate = total > 0 ? Math.round((wins / total) * 100) : null;
    stats[rr] = { total, wins, losses, winRate };
  });

  // Overall
  const totalAll = entries.length;
  const winsAll = entries.filter(e => e.result === 'win').length;
  const overallRate = totalAll > 0 ? Math.round((winsAll / totalAll) * 100) : null;
  stats.overall = { total: totalAll, wins: winsAll, losses: totalAll - winsAll, winRate: overallRate };

  return stats;
}

// ===== State =====
let currentPage = 'home';
let editingId = null;
let deleteTargetId = null;
let activeFilters = { strategy: null, rr: null, result: null };

// ===== Navigation =====
function navigate(page) {
  currentPage = page;
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));

  document.getElementById(`page-${page}`).classList.add('active');
  document.querySelector(`[data-page="${page}"]`)?.classList.add('active');

  // Show/hide FAB
  document.getElementById('fab').style.display = page === 'home' ? 'flex' : 'none';

  if (page === 'home') renderJournal();
  if (page === 'stats') renderStats();
  if (page === 'add') initForm();
}

// ===== Render Journal =====
function renderJournal() {
  const list = document.getElementById('journal-list');
  let entries = getEntries();

  // Sort newest first
  entries.sort((a, b) => new Date(b.date) - new Date(a.date) || b.createdAt - a.createdAt);

  // Search
  const q = document.getElementById('search-input')?.value?.toLowerCase().trim() || '';
  if (q) {
    entries = entries.filter(e =>
      e.date.includes(q) ||
      e.strategy.toLowerCase().includes(q) ||
      (e.notes || '').toLowerCase().includes(q)
    );
  }

  // Filters
  if (activeFilters.rr) entries = entries.filter(e => e.rr === activeFilters.rr);
  if (activeFilters.result) entries = entries.filter(e => e.result === activeFilters.result);
  if (activeFilters.strategy) entries = entries.filter(e => e.strategy === activeFilters.strategy);

  if (entries.length === 0) {
    list.innerHTML = `
      <div class="empty-state">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
        <h3>${q || activeFilters.rr || activeFilters.result || activeFilters.strategy ? 'No matching entries' : 'No entries yet'}</h3>
        <p>${q || activeFilters.rr || activeFilters.result || activeFilters.strategy ? 'Try adjusting your search or filters' : 'Tap the + button to add your first trade'}</p>
      </div>`;
    return;
  }

  list.innerHTML = entries.map(e => `
    <div class="journal-card ${e.result}" data-id="${e.id}">
      <div class="card-top">
        <span class="card-date">${formatDate(e.date)}</span>
        <span class="card-result ${e.result}">${e.result.toUpperCase()}</span>
      </div>
      <div class="card-strategy">${escapeHtml(e.strategy)}</div>
      <span class="card-rr">R:R ${e.rr}</span>
      ${e.notes ? `<p class="card-notes">${escapeHtml(e.notes)}</p>` : ''}
      <div class="card-actions">
        <button class="card-action-btn edit" onclick="editEntry('${e.id}')">Edit</button>
        <button class="card-action-btn delete" onclick="confirmDelete('${e.id}')">Delete</button>
      </div>
    </div>
  `).join('');

  renderFilterChips();
}

function renderFilterChips() {
  const entries = getEntries();

  // Unique strategies
  const strategies = [...new Set(entries.map(e => e.strategy))].sort();

  const stratContainer = document.getElementById('filter-strategies');
  if (stratContainer) {
    stratContainer.innerHTML = strategies.map(s =>
      `<button class="filter-chip ${activeFilters.strategy === s ? 'active' : ''}" onclick="toggleFilter('strategy','${escapeAttr(s)}')">${escapeHtml(s)}</button>`
    ).join('');
  }
}

function toggleFilter(type, value) {
  activeFilters[type] = activeFilters[type] === value ? null : value;
  renderJournal();
  updateFilterUI();
}

function updateFilterUI() {
  // RR chips
  document.querySelectorAll('[data-filter-rr]').forEach(el => {
    el.classList.toggle('active', activeFilters.rr === el.dataset.filterRr);
  });
  // Result chips
  document.querySelectorAll('[data-filter-result]').forEach(el => {
    el.classList.toggle('active', activeFilters.result === el.dataset.filterResult);
  });
  renderFilterChips();
}

// ===== Render Stats =====
function renderStats() {
  const entries = getEntries();
  const stats = calcStats(entries);
  const ratios = ['1:1', '1:2', '1:3', '1:4', '1:5'];

  // Overall
  const ov = stats.overall;
  const ovEl = document.getElementById('overall-stats');
  ovEl.innerHTML = `
    <div class="overall-title">Overall Win Rate</div>
    <div class="overall-value">${ov.winRate !== null ? ov.winRate : '—'}<span class="percent">${ov.winRate !== null ? '%' : ''}</span></div>
    <div class="overall-sub">${ov.total} trades · ${ov.wins} wins · ${ov.losses} losses</div>
  `;

  // Per ratio
  const grid = document.getElementById('stats-grid');
  grid.innerHTML = ratios.map(rr => {
    const s = stats[rr];
    const rateClass = s.winRate === null ? 'none' : s.winRate >= 60 ? 'high' : s.winRate >= 40 ? 'medium' : 'low';
    const barClass = s.winRate === null ? '' : s.winRate >= 60 ? '' : s.winRate >= 40 ? 'medium' : 'low';
    return `
      <div class="stat-card">
        <div class="stat-header">
          <span class="stat-rr-label">R:R ${rr}</span>
          <span class="stat-winrate ${rateClass}">${s.winRate !== null ? s.winRate : '—'}<span class="percent">${s.winRate !== null ? '%' : ''}</span></span>
        </div>
        <div class="stat-bar-track">
          <div class="stat-bar-fill ${barClass}" style="width:${s.winRate || 0}%"></div>
        </div>
        <div class="stat-details">
          <div class="stat-detail">
            <div class="stat-detail-value">${s.total}</div>
            <div class="stat-detail-label">Trades</div>
          </div>
          <div class="stat-detail wins">
            <div class="stat-detail-value">${s.wins}</div>
            <div class="stat-detail-label">Wins</div>
          </div>
          <div class="stat-detail losses">
            <div class="stat-detail-value">${s.losses}</div>
            <div class="stat-detail-label">Losses</div>
          </div>
        </div>
      </div>`;
  }).join('');
}

// ===== Form =====
function initForm(entry = null) {
  const title = document.getElementById('form-title');
  const saveLabel = document.getElementById('save-label');

  if (entry) {
    title.textContent = 'Edit Entry';
    saveLabel.textContent = 'Update Entry';
    document.getElementById('f-date').value = entry.date;
    document.getElementById('f-strategy').value = entry.strategy;
    document.getElementById('f-notes').value = entry.notes || '';
    selectRR(entry.rr);
    selectResult(entry.result);
    editingId = entry.id;
  } else {
    title.textContent = 'New Entry';
    saveLabel.textContent = 'Save Journal Entry';
    document.getElementById('f-date').value = todayStr();
    document.getElementById('f-strategy').value = '';
    document.getElementById('f-notes').value = '';
    selectRR(null);
    selectResult(null);
    editingId = null;
  }
}

let selectedRR = null;
let selectedResult = null;

function selectRR(value) {
  selectedRR = value;
  document.querySelectorAll('.rr-option').forEach(el => {
    el.classList.toggle('selected', el.dataset.rr === value);
  });
}

function selectResult(value) {
  selectedResult = value;
  document.querySelectorAll('.result-btn').forEach(el => {
    el.classList.toggle('selected', el.dataset.result === value);
  });
}

function saveForm() {
  const date = document.getElementById('f-date').value;
  const strategy = document.getElementById('f-strategy').value.trim();
  const notes = document.getElementById('f-notes').value.trim();

  if (!date) { showToast('Please select a date', 'error'); return; }
  if (!strategy) { showToast('Please enter a strategy', 'error'); return; }
  if (!selectedRR) { showToast('Please select a R:R ratio', 'error'); return; }
  if (!selectedResult) { showToast('Please select Win or Loss', 'error'); return; }

  const entry = { date, strategy, rr: selectedRR, result: selectedResult, notes };

  if (editingId) {
    updateEntry(editingId, entry);
    showToast('Entry updated', 'success');
  } else {
    addEntry(entry);
    showToast('Entry saved', 'success');
  }

  navigate('home');
}

function editEntry(id) {
  const entry = getEntries().find(e => e.id === id);
  if (!entry) return;
  navigate('add');
  initForm(entry);
}

// ===== Delete =====
function confirmDelete(id) {
  deleteTargetId = id;
  document.getElementById('delete-modal').classList.add('show');
}

function closeModal() {
  document.getElementById('delete-modal').classList.remove('show');
  deleteTargetId = null;
}

function executeDelete() {
  if (deleteTargetId) {
    deleteEntry(deleteTargetId);
    showToast('Entry deleted', 'success');
    closeModal();
    renderJournal();
  }
}

// ===== Toast =====
let toastTimeout;
function showToast(msg, type = '') {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = 'toast ' + type;
  requestAnimationFrame(() => t.classList.add('show'));
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => t.classList.remove('show'), 2200);
}

// ===== Helpers =====
function todayStr() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function formatDate(dateStr) {
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}

function escapeHtml(str) {
  const d = document.createElement('div');
  d.textContent = str;
  return d.innerHTML;
}

function escapeAttr(str) {
  return str.replace(/'/g, "\\'").replace(/"/g, '&quot;');
}

// ===== Init =====
document.addEventListener('DOMContentLoaded', () => {
  navigate('home');

  // Search
  document.getElementById('search-input').addEventListener('input', () => renderJournal());

  // Expose globals for inline handlers
  window.navigate = navigate;
  window.selectRR = selectRR;
  window.selectResult = selectResult;
  window.saveForm = saveForm;
  window.editEntry = editEntry;
  window.confirmDelete = confirmDelete;
  window.closeModal = closeModal;
  window.executeDelete = executeDelete;
  window.toggleFilter = toggleFilter;
});
