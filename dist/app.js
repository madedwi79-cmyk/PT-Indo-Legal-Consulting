import { EMPLOYEES, STATUSES, PRIORITIES, STORAGE_KEY, createInitialState, validateState, makeTask, moveTask } from './domain.js';

const $ = (selector, root = document) => root.querySelector(selector);
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const uid = prefix => `${prefix}-${crypto.randomUUID()}`;
const employee = id => EMPLOYEES.find(item => item.id === id) || EMPLOYEES[0];
const statusLabel = id => STATUSES.find(item => item.id === id)?.label || id;
const priorityLabel = id => PRIORITIES.find(item => item.id === id)?.label || id;
const dateLabel = value => value ? new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Makassar' }).format(new Date(`${value}T00:00:00Z`)) : 'Tanpa tenggat';
const timeLabel = value => new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Makassar' }).format(new Date(value)) + ' WITA';
const iconPaths = {
  dashboard: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  alice: '<path d="M12 3 9 9l-6 3 6 3 3 6 3-6 6-3-6-3-3-6Z"/>',
  team: '<circle cx="9" cy="8" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3M16 5a3 3 0 0 1 0 6m3 10v-3a6 6 0 0 0-2-4"/>',
  tasks: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2h6v2M9 10h6M9 14h6M9 18h4"/>',
  database: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v7c0 4 16 4 16 0V5M4 12v7c0 4 16 4 16 0v-7"/>',
  approvals: '<path d="m12 3 8 3v6c0 5-8 10-8 10S4 17 4 12V6l8-3Z"/><path d="m8 12 3 3 5-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  backup: '<path d="M7 3h10l4 4v14H3V3h4Zm0 0v6h10V3M7 21v-8h10v8"/>',
  file: '<path d="M14 2H5v20h14V7l-5-5Zm0 0v5h5M8 12h8M8 16h8"/>',
  edit: '<path d="m4 16 12-12 4 4L8 20H4v-4ZM14 6l4 4"/>',
  briefcase: '<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V3h8v4M3 12c5 4 13 4 18 0M10 13h4"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
  refresh: '<path d="M20 7v5h-5M4 17v-5h5M6 6a8 8 0 0 1 13 3M5 15a8 8 0 0 0 13 3"/>'
};
const icon = name => `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${iconPaths[name] || iconPaths.file}</svg>`;
const avatar = (id, size = '') => `<span class="avatar avatar-${esc(id)} ${size}">${esc(employee(id).initial)}</span>`;
const sample = item => item.isSample ? '<span class="sample-tag">Contoh</span>' : '';
const badge = task => `<span class="badge status-${esc(task.status)}">${esc(statusLabel(task.status))}</span>`;
const priorityBadge = task => `<span class="badge badge-${esc(task.priority)}">${esc(priorityLabel(task.priority))}</span>`;
const options = (items, selected, labelKey = 'label') => items.map(item => `<option value="${esc(item.id)}"${item.id === selected ? ' selected' : ''}>${esc(item[labelKey])}</option>`).join('');

const navigation = [
  ['dashboard', 'Dashboard Direktur'], ['alice', 'Ruang Alice'], ['team', 'Karyawan AI'],
  ['tasks', 'Manajemen Tugas'], ['database', 'Database Perusahaan'], ['approvals', 'Pusat Persetujuan']
];
let state = createInitialState();
let storedRaw = null;
let storageProblem = '';
let corruptRaw = null;
let importedState = null;
let toastTimer;
let route = 'dashboard';
const filters = { query: '', assignee: '', status: '', priority: '', recordQuery: '', recordType: '' };

try {
  storedRaw = localStorage.getItem(STORAGE_KEY);
  if (storedRaw) state = validateState(JSON.parse(storedRaw));
  else {
    storedRaw = JSON.stringify(state);
    localStorage.setItem(STORAGE_KEY, storedRaw);
  }
} catch (error) {
  if (storedRaw) {
    corruptRaw = storedRaw;
    storageProblem = 'Data tersimpan tidak dapat dibaca. Data lama tetap dipertahankan; unduh salinannya melalui Cadangan data sebelum memulihkan cadangan yang valid.';
  } else storageProblem = 'Penyimpanan browser tidak tersedia. Perubahan tidak dapat disimpan; aktifkan penyimpanan browser untuk melanjutkan.';
}

function toast(message) {
  clearTimeout(toastTimer);
  $('#toast').textContent = message;
  $('#toast').classList.add('visible');
  const activeDialog = $('#modal');
  if (activeDialog?.open) {
    let dialogMessage = $('#dialog-message', activeDialog);
    if (!dialogMessage) {
      dialogMessage = document.createElement('div');
      dialogMessage.id = 'dialog-message';
      dialogMessage.className = 'notice notice-info';
      dialogMessage.setAttribute('role', 'alert');
      dialogMessage.setAttribute('aria-live', 'assertive');
      dialogMessage.setAttribute('aria-atomic', 'true');
      $('.dialog-body', activeDialog).prepend(dialogMessage);
    }
    dialogMessage.textContent = message;
  }
  toastTimer = setTimeout(() => $('#toast').classList.remove('visible'), 5500);
}

function commit(change, message, allowRecovery = false) {
  try {
    if (storageProblem && !allowRecovery) throw new Error(storageProblem);
    const currentRaw = localStorage.getItem(STORAGE_KEY);
    if (currentRaw !== storedRaw && !allowRecovery) {
      if (currentRaw) state = validateState(JSON.parse(currentRaw));
      else state = createInitialState();
      storedRaw = currentRaw;
      if (modal.open) modal.close();
      render();
      throw new Error('Data berubah di tab lain. Tampilan sudah diperbarui; buka kembali tugas sebelum menyimpan.');
    }
    let next = structuredClone(state);
    const replacement = change(next);
    if (replacement) next = replacement;
    next = validateState(next);
    const raw = JSON.stringify(next);
    localStorage.setItem(STORAGE_KEY, raw);
    state = next;
    storedRaw = raw;
    storageProblem = '';
    corruptRaw = null;
    render();
    if (message) toast(message);
    return true;
  } catch (error) {
    toast(error.name === 'QuotaExceededError' ? 'Penyimpanan browser penuh. Unduh cadangan sebelum mengurangi data.' : error.message);
    return false;
  }
}

function activity(next, text) {
  next.activity.unshift({ id: uid('activity'), text, at: new Date().toISOString() });
  next.activity = next.activity.slice(0, 1000);
}

function header(title, description, actions = '', eyebrow = 'PT INDO LEGAL CONSULTING') {
  return `<div class="page-header"><div><p class="eyebrow">${esc(eyebrow)}</p><h1>${esc(title)}</h1><p class="page-description">${esc(description)}</p></div>${actions ? `<div class="page-actions">${actions}</div>` : ''}</div>`;
}
const newTaskButton = '<button class="btn btn-primary" data-action="new-task">' + icon('plus') + 'Tugas baru</button>';
function empty(title, text, action = '') {
  return `<div class="empty-state"><div class="empty-icon">${icon('check')}</div><h3>${esc(title)}</h3><p>${esc(text)}</p>${action}</div>`;
}
function taskRow(task) {
  return `<div class="task-row"><span class="task-symbol">${icon('tasks')}</span><div class="task-main"><button class="task-title" data-action="task" data-id="${esc(task.id)}">${esc(task.title)}</button><div class="task-meta">${avatar(task.assignee, 'avatar-sm')}<span>${esc(employee(task.assignee).name)}</span><span>· ${esc(dateLabel(task.dueDate))}</span>${sample(task)}</div></div><div class="task-tail">${badge(task)}</div></div>`;
}
function activityList(limit = 5) {
  return `<div class="activity-list">${state.activity.slice(0, limit).map(item => `<div class="activity-item"><span class="activity-marker"></span><div><div class="activity-text">${esc(item.text)}</div><div class="activity-time">${esc(timeLabel(item.at))}</div></div></div>`).join('') || '<p class="text-muted">Aktivitas akan tercatat di sini.</p>'}</div>`;
}
function employeeCard(person, detail = false) {
  const assigned = state.tasks.filter(task => task.assignee === person.id && task.status !== 'done').length;
  return `<article class="employee-card">${avatar(person.id, 'avatar-large')}<h3 class="employee-name">${esc(person.name)}</h3><p class="employee-role">${esc(person.role)}</p>${detail ? `<ul class="responsibilities">${person.responsibilities.map(item => `<li>${esc(item)}</li>`).join('')}</ul>` : ''}<p class="employee-work">${assigned} tugas tercatat</p><button class="btn btn-ghost btn-sm" data-action="team-tasks" data-id="${esc(person.id)}">Lihat tugas</button>${detail ? `<button class="btn btn-secondary btn-sm" data-action="new-task" data-assignee="${esc(person.id)}">Beri tugas</button>` : ''}</article>`;
}

function dashboardView() {
  const active = state.tasks.filter(task => task.status !== 'done');
  const review = state.tasks.filter(task => task.status === 'review');
  const done = state.tasks.filter(task => task.status === 'done');
  const today = new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Makassar' }).format(new Date());
  return header('Selamat datang, Pak Made.', 'Pantau pekerjaan, arahkan tim, dan ambil keputusan dalam satu ruang.', newTaskButton, today) +
    `<section class="hero"><div class="hero-copy"><div class="hero-eyebrow">${icon('alice')} RUANG ALICE</div><h2>Mulai dari satu instruksi.</h2><p>Catat arahan Bapak, tentukan penanggung jawab, dan pantau tindak lanjutnya bersama tim Kantor AI.</p><div class="hero-actions"><a class="btn btn-primary" href="#alice">${icon('plus')}Beri instruksi</a><a class="btn btn-secondary" href="#team">Kenali tim</a></div></div><div class="hero-emblem" aria-hidden="true">A</div></section>` +
    `<div class="stats-grid"><article class="stat-card"><span class="stat-icon">${icon('tasks')}</span><div class="stat-label">Tugas terbuka</div><div class="stat-number">${active.length}</div><p class="stat-note">Termasuk tugas contoh</p></article><article class="stat-card"><span class="stat-icon">${icon('approvals')}</span><div class="stat-label">Perlu persetujuan</div><div class="stat-number">${review.length}</div><p class="stat-note">Menunggu keputusan Direktur</p></article><article class="stat-card"><span class="stat-icon">${icon('check')}</span><div class="stat-label">Tugas selesai</div><div class="stat-number">${done.length}</div><p class="stat-note">Hasil telah disetujui</p></article></div>` +
    `<div class="dashboard-grid"><div><section class="panel"><div class="panel-header"><div><h2 class="panel-title">Pekerjaan tim</h2><p class="panel-subtitle">Tugas yang masih memerlukan tindak lanjut</p></div><a class="btn btn-ghost btn-sm" href="#tasks">Lihat semua</a></div><div class="panel-body task-list">${active.slice(0, 5).map(taskRow).join('') || empty('Semua tugas tertangani', 'Buat tugas baru untuk melanjutkan pekerjaan.', newTaskButton)}</div></section></div><div><section class="panel"><div class="panel-header"><h2 class="panel-title">Meja persetujuan</h2><span class="badge status-review">${review.length}</span></div><div class="panel-body">${review.slice(0, 2).map(task => `<article class="approval-card"><h3>${esc(task.title)}</h3><div class="approval-meta">${avatar(task.assignee, 'avatar-sm')}${esc(employee(task.assignee).name)} ${sample(task)}</div><button class="btn btn-secondary btn-sm" data-action="task" data-id="${esc(task.id)}">Tinjau hasil</button></article>`).join('') || '<p class="text-muted">Belum ada hasil yang menunggu persetujuan.</p>'}</div></section><section class="panel"><div class="panel-header"><h2 class="panel-title">Aktivitas terbaru</h2></div><div class="panel-body">${activityList(3)}</div></section></div></div>` +
    `<section class="section-gap"><div class="panel-header"><div><h2 class="panel-title">Tim Kantor AI</h2><p class="panel-subtitle">Lima peran, satu ruang koordinasi</p></div><a class="btn btn-ghost btn-sm" href="#team">Detail tim</a></div><div class="team-grid">${EMPLOYEES.map(person => employeeCard(person)).join('')}</div></section>`;
}

function taskFields(task = {}, readonly = false) {
  const disabled = readonly ? ' disabled' : '';
  const ro = readonly ? ' readonly' : '';
  return `<div class="form-grid"><div class="field field-full"><label for="task-title">Judul tugas <span class="required">*</span></label><input id="task-title" name="title" maxlength="200" required value="${esc(task.title || '')}" placeholder="Contoh: Susun daftar kebutuhan klien"${ro}></div><div class="field field-full"><label for="task-description">Instruksi dan hasil yang diharapkan</label><textarea id="task-description" name="description" maxlength="20000" rows="4" placeholder="Tuliskan konteks, langkah yang diperlukan, dan bentuk hasilnya."${ro}>${esc(task.description || '')}</textarea></div><div class="field"><label for="task-assignee">Penanggung jawab</label><select id="task-assignee" name="assignee"${disabled}>${options(EMPLOYEES, task.assignee || 'alice', 'name')}</select></div><div class="field"><label for="task-priority">Prioritas</label><select id="task-priority" name="priority"${disabled}>${options(PRIORITIES, task.priority || 'normal')}</select></div><div class="field field-full"><label for="task-dueDate">Tenggat</label><input id="task-dueDate" type="date" name="dueDate" value="${esc(task.dueDate || '')}"${ro}></div></div>`;
}
function aliceView() {
  return header('Ruang Alice', 'Tempat mencatat instruksi dan mengatur pembagian pekerjaan.') +
    `<div class="notice notice-info"><strong class="notice-title">AI belum terhubung</strong>Instruksi dicatat sebagai tugas. Penanggung jawab dipilih oleh Bapak; pekerjaan belum dijalankan secara otomatis.</div><div class="split-grid"><section class="panel"><div class="panel-header"><div><h2 class="panel-title">Instruksi baru</h2><p class="panel-subtitle">Mulai dengan arahan yang jelas dan terukur</p></div>${avatar('alice')}</div><div class="panel-body"><form data-form="new-task">${taskFields()}<button type="submit" class="btn btn-primary">${icon('plus')}Catat dan bagikan tugas</button></form></div></section><div><section class="panel"><div class="panel-header"><h2 class="panel-title">Pembagian bidang</h2></div><div class="panel-body">${EMPLOYEES.map(person => `<div class="task-row">${avatar(person.id)}<div class="task-main"><strong class="task-title">${esc(person.name)}</strong><div class="text-small text-muted">${esc(person.role)}</div></div></div>`).join('')}</div></section><section class="panel"><div class="panel-header"><h2 class="panel-title">Catatan aktivitas</h2></div><div class="panel-body">${activityList(4)}</div></section></div></div>`;
}
function teamView() {
  return header('Karyawan AI', 'Bapak memimpin sebagai Direktur Utama. Alice mengoordinasikan empat bidang kerja.') +
    '<div class="notice notice-info"><strong class="notice-title">Struktur tim sudah tersedia</strong>Peran dan penugasan dapat dikelola di sini. Koneksi AI otomatis untuk setiap peran belum diaktifkan.</div>' +
    `<div class="team-grid">${EMPLOYEES.map(person => employeeCard(person, true)).join('')}</div>`;
}
function taskMatches(task) {
  return (!filters.query || `${task.title} ${task.description} ${employee(task.assignee).name}`.toLowerCase().includes(filters.query.toLowerCase())) && (!filters.assignee || task.assignee === filters.assignee) && (!filters.status || task.status === filters.status) && (!filters.priority || task.priority === filters.priority);
}
function taskResults() {
  const tasks = state.tasks.filter(taskMatches);
  if (!tasks.length) return empty('Tidak ada tugas yang cocok', 'Ubah filter pencarian atau buat tugas baru.', newTaskButton);
  return `<div class="table-wrap"><table><thead><tr><th scope="col">Tugas</th><th scope="col">Penanggung jawab</th><th scope="col">Status</th><th scope="col">Prioritas</th><th scope="col">Tenggat</th><th scope="col">Detail</th></tr></thead><tbody>${tasks.map(task => `<tr><td><button class="task-title" data-action="task" data-id="${esc(task.id)}">${esc(task.title)}</button><div>${sample(task)}</div></td><td><div class="inline-row">${avatar(task.assignee, 'avatar-sm')}${esc(employee(task.assignee).name)}</div></td><td>${badge(task)}</td><td>${priorityBadge(task)}</td><td>${esc(dateLabel(task.dueDate))}</td><td><button class="btn btn-ghost btn-sm" data-action="task" data-id="${esc(task.id)}" aria-label="Buka ${esc(task.title)}">Buka</button></td></tr>`).join('')}</tbody></table></div><p class="text-small text-muted section-gap">${tasks.length} dari ${state.tasks.length} tugas ditampilkan. Data contoh ditandai “Contoh”.</p>`;
}
function tasksView() {
  return header('Manajemen Tugas', 'Dari instruksi pertama sampai hasil disetujui.', newTaskButton) +
    `<div class="toolbar"><div class="search-box">${icon('search')}<input type="search" aria-label="Cari tugas" placeholder="Cari judul atau instruksi…" data-filter="query" value="${esc(filters.query)}"></div><div class="filters"><select aria-label="Filter penanggung jawab" data-filter="assignee"><option value="">Semua anggota</option>${options(EMPLOYEES, filters.assignee, 'name')}</select><select aria-label="Filter status tugas" data-filter="status"><option value="">Semua status</option>${options(STATUSES, filters.status)}</select><select aria-label="Filter prioritas" data-filter="priority"><option value="">Semua prioritas</option>${options(PRIORITIES, filters.priority)}</select></div></div><div id="task-results">${taskResults()}</div>`;
}
const recordTypes = [{ id: 'client', label: 'Klien' }, { id: 'document', label: 'Dokumen' }, { id: 'company', label: 'Perusahaan' }];
function recordResults() {
  const records = state.records.filter(item => (!filters.recordQuery || `${item.name} ${item.notes}`.toLowerCase().includes(filters.recordQuery.toLowerCase())) && (!filters.recordType || item.type === filters.recordType));
  return records.length ? `<div class="records-grid">${records.map(record => `<article class="record-card"><div class="record-type">${icon(record.type === 'document' ? 'file' : 'briefcase')}${esc(recordTypes.find(item => item.id === record.type).label)} ${sample(record)}</div><h3 class="record-title">${esc(record.name)}</h3><span class="badge badge-normal">${esc(record.status)}</span><p class="record-notes">${esc(record.notes || 'Belum ada catatan tambahan.')}</p><div class="inline-row"><span class="task-meta">${avatar(record.owner, 'avatar-sm')}${esc(employee(record.owner).name)}</span><button class="btn btn-ghost btn-sm" data-action="record" data-id="${esc(record.id)}">Edit catatan</button></div></article>`).join('')}</div>` : empty('Belum ada catatan yang cocok', 'Tambahkan catatan atau ubah pencarian.');
}
function databaseView() {
  return header('Database Perusahaan', 'Katalog catatan untuk mencoba pengelolaan informasi kantor.', `<button class="btn btn-primary" data-action="new-record">${icon('plus')}Tambah catatan</button>`) +
    '<div class="notice notice-info"><strong class="notice-title">Database contoh di browser ini</strong>Gunakan data latihan pada tahap awal. Katalog ini belum mengambil data perusahaan dari Gmail, Google Drive, atau database lain.</div>' +
    `<div class="toolbar"><div class="search-box">${icon('search')}<input type="search" aria-label="Cari catatan" data-filter="recordQuery" value="${esc(filters.recordQuery)}" placeholder="Cari nama atau catatan…"></div><div class="filters"><select aria-label="Filter jenis catatan" data-filter="recordType"><option value="">Semua jenis</option>${options(recordTypes, filters.recordType)}</select></div></div><div id="record-results">${recordResults()}</div><section class="panel section-gap"><div class="panel-header"><h2 class="panel-title">Koneksi data</h2></div><div class="panel-body connection-grid">${['Gmail kantor', 'Google Drive', 'Database bersama'].map(name => `<div class="connection-card"><h3>${name}</h3><span class="connection-status">Belum terhubung</span><p>Disiapkan untuk tahap pengembangan berikutnya.</p></div>`).join('')}</div></section>`;
}
function approvalsView() {
  const tasks = state.tasks.filter(task => task.status === 'review');
  return header('Pusat Persetujuan', 'Tinjau hasil pekerjaan sebelum memberi keputusan.') +
    '<div class="notice notice-info">Persetujuan mencatat keputusan Direktur dan menyelesaikan tugas di aplikasi ini. Tidak ada email, pembayaran, atau pengajuan dokumen yang dijalankan.</div>' +
    (tasks.length ? `<div class="split-grid">${tasks.map(task => `<article class="panel"><div class="panel-header"><div><h2 class="panel-title">${esc(task.title)}</h2><div class="approval-meta">${avatar(task.assignee, 'avatar-sm')}${esc(employee(task.assignee).name)} ${sample(task)} ${priorityBadge(task)}</div></div></div><div class="panel-body"><p class="text-small text-muted">${esc(task.description)}</p><div class="result-block">${esc(task.output)}</div><div class="approval-actions"><button class="btn btn-primary" data-action="approve" data-id="${esc(task.id)}">${icon('check')}Setujui</button><button class="btn btn-secondary" data-action="revise" data-id="${esc(task.id)}">Minta revisi</button><button class="btn btn-ghost" data-action="task" data-id="${esc(task.id)}">Detail</button></div></div></article>`).join('')}</div>` : `<section class="panel">${empty('Tidak ada persetujuan tertunda', 'Tugas akan muncul setelah hasil pekerjaan diisi dan diajukan untuk ditinjau.', '<a href="#tasks" class="btn btn-secondary">Buka tugas</a>')}</section>`);
}

function render() {
  const views = { dashboard: dashboardView, alice: aliceView, team: teamView, tasks: tasksView, database: databaseView, approvals: approvalsView };
  const reviewCount = state.tasks.filter(task => task.status === 'review').length;
  $('#navigation').innerHTML = navigation.map(([id, title]) => `<a class="nav-item${route === id ? ' active' : ''}" href="#${id}"${route === id ? ' aria-current="page"' : ''}><span class="nav-icon">${icon(id)}</span>${title}${id === 'approvals' && reviewCount ? `<span class="nav-count">${reviewCount}</span>` : ''}</a>`).join('');
  $('#breadcrumb-title').textContent = navigation.find(item => item[0] === route)[1];
  $('#main').innerHTML = (storageProblem ? `<div class="notice notice-warning" role="alert"><strong class="notice-title">Penyimpanan memerlukan perhatian</strong>${esc(storageProblem)} <button class="btn btn-secondary btn-sm" data-action="backup">Cadangan data</button></div>` : '') + views[route]();
}

const modal = $('#modal');
function showModal(title, body, footer = '') {
  $('#dialog-content').innerHTML = `<div class="dialog-header"><h2 id="modal-title" class="modal-title">${esc(title)}</h2><button class="btn btn-ghost btn-icon close-btn" data-action="close-modal" aria-label="Tutup dialog">${icon('close')}</button></div><div class="dialog-body">${body}</div>${footer ? `<div class="dialog-footer">${footer}</div>` : ''}`;
  if (!modal.open) modal.showModal();
}
function closeModal() { modal.close(); }
function newTask(assignee = 'alice') {
  showModal('Tugas baru', `<form data-form="new-task">${taskFields({ assignee })}<p class="field-hint">Tugas dicatat untuk ditindaklanjuti. AI otomatis belum terhubung.</p><div class="dialog-footer"><button type="button" class="btn btn-secondary" data-action="close-modal">Batal</button><button type="submit" class="btn btn-primary">Simpan tugas</button></div></form>`);
}
function historyView(task) {
  return task.history?.length ? `<div class="section-gap"><h3 class="panel-title">Riwayat keputusan</h3>${[...task.history].reverse().slice(0, 8).map(item => `<div class="activity-item"><span class="activity-marker"></span><div><div class="activity-text">${esc(statusLabel(item.from))} menjadi ${esc(statusLabel(item.to))}${item.note ? `<br>${esc(item.note)}` : ''}</div><div class="activity-time">${esc(timeLabel(item.at))}</div></div></div>`).join('')}</div>` : '';
}
function taskDetail(id) {
  const task = state.tasks.find(item => item.id === id);
  if (!task) return toast('Tugas tidak ditemukan.');
  const locked = ['review', 'done'].includes(task.status);
  const lastRevision = [...(task.history || [])].reverse().find(item => item.to === 'revision');
  const intro = `<div class="inline-row">${badge(task)} ${priorityBadge(task)} ${sample(task)}</div>${task.status === 'revision' && lastRevision ? `<div class="notice notice-warning section-gap"><strong class="notice-title">Catatan revisi</strong>${esc(lastRevision.note)}</div>` : ''}`;
  if (locked) {
    const actions = task.status === 'review' ? `<button class="btn btn-primary" data-action="approve" data-id="${esc(id)}">${icon('check')}Setujui</button><button class="btn btn-secondary" data-action="revise" data-id="${esc(id)}">Minta revisi</button>` : `<button class="btn btn-secondary" data-action="reopen" data-id="${esc(id)}">Buka kembali</button>`;
    showModal(task.title, `${intro}<div class="approval-meta section-gap">${avatar(task.assignee)}${esc(employee(task.assignee).name)} · ${esc(dateLabel(task.dueDate))}</div><p class="record-notes">${esc(task.description || 'Tidak ada instruksi tambahan.')}</p><h3 class="panel-title">Hasil pekerjaan</h3><div class="result-block">${esc(task.output)}</div><p class="field-hint">${task.status === 'review' ? 'Hasil dikunci selama peninjauan. Minta revisi untuk mengubah hasil.' : 'Hasil yang disetujui dikunci. Buka kembali untuk melakukan perubahan.'}</p>${historyView(task)}`, actions);
  } else {
    showModal('Detail tugas', `${intro}<form data-form="edit-task" data-id="${esc(id)}" class="section-gap">${taskFields(task)}<div class="field"><label for="task-output">Hasil pekerjaan</label><textarea id="task-output" name="output" rows="6" maxlength="50000" placeholder="Isi hasil atau draf pekerjaan untuk ditinjau Direktur.">${esc(task.output)}</textarea><p class="field-hint">Hasil diisi secara manual pada versi awal ini.</p></div><div class="dialog-footer"><button type="submit" name="intent" value="save" class="btn btn-secondary">Simpan perubahan</button>${task.status !== 'progress' ? '<button type="submit" name="intent" value="progress" class="btn btn-secondary">Mulai tugas</button>' : ''}<button type="submit" name="intent" value="review" class="btn btn-primary">Ajukan hasil</button></div></form>${historyView(task)}`);
  }
}

function decision(id, revise = false) {
  const task = state.tasks.find(item => item.id === id);
  if (!task || task.status !== 'review') return toast('Tugas ini tidak sedang menunggu persetujuan.');
  showModal(revise ? 'Minta revisi hasil' : 'Setujui hasil pekerjaan', `<p><strong>${esc(task.title)}</strong> ${sample(task)}</p><div class="result-block">${esc(task.output)}</div><form data-form="decision" data-id="${esc(id)}" data-status="${revise ? 'revision' : 'done'}"><div class="field"><label for="decision-note">${revise ? 'Catatan revisi *' : 'Catatan Direktur (opsional)'}</label><textarea name="note" id="decision-note" maxlength="5000" rows="3"${revise ? ' required' : ''} placeholder="${revise ? 'Jelaskan bagian yang perlu diperbaiki.' : 'Tambahkan catatan keputusan.'}"></textarea></div><p class="field-hint">Keputusan dicatat di aplikasi; tidak menjalankan tindakan di luar aplikasi.</p><div class="dialog-footer"><button type="button" class="btn btn-secondary" data-action="task" data-id="${esc(id)}">Kembali</button><button type="submit" class="btn btn-primary">${revise ? 'Kirim catatan revisi' : 'Setujui tugas'}</button></div></form>`);
}

function recordDialog(id) {
  const record = state.records.find(item => item.id === id) || { id: '', name: '', type: 'client', owner: 'putri', status: 'Draf', notes: '', isSample: false };
  showModal(id ? 'Edit catatan' : 'Tambah catatan', `<form data-form="record" data-id="${esc(record.id)}"><div class="form-grid"><div class="field field-full"><label for="record-name">Nama catatan *</label><input id="record-name" name="name" maxlength="200" value="${esc(record.name)}" required></div><div class="field"><label for="record-type">Jenis</label><select name="type" id="record-type">${options(recordTypes, record.type)}</select></div><div class="field"><label for="record-owner">Penanggung jawab</label><select name="owner" id="record-owner">${options(EMPLOYEES, record.owner, 'name')}</select></div><div class="field field-full"><label for="record-status">Status *</label><input id="record-status" name="status" maxlength="80" value="${esc(record.status)}" required></div><div class="field field-full"><label for="record-notes">Catatan</label><textarea id="record-notes" name="notes" maxlength="20000" rows="4">${esc(record.notes)}</textarea></div></div><p class="field-hint">Gunakan data latihan. ${record.isSample ? 'Catatan ini tetap ditandai sebagai data contoh.' : 'Catatan hanya tersimpan di browser ini.'}</p><div class="dialog-footer">${id ? `<button type="button" class="btn btn-danger" data-action="delete-record" data-id="${esc(id)}">Hapus catatan</button>` : '<button type="button" class="btn btn-secondary" data-action="close-modal">Batal</button>'}<button type="submit" class="btn btn-primary">Simpan catatan</button></div></form>`);
}

function download(text, filename) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function exportData() {
  download(JSON.stringify(state, null, 2), `kantor-ai-cadangan-${new Date().toISOString().slice(0, 10)}.json`);
  toast('Cadangan disiapkan untuk diunduh. Simpan berkasnya di tempat yang aman.');
}
function backupDialog() {
  showModal('Cadangan data kantor', `<div class="notice notice-info"><strong class="notice-title">Data berada di browser dan perangkat ini</strong>Data tidak otomatis tersinkron ke perangkat lain. Unduh cadangan sebelum membersihkan browser atau mengganti perangkat.</div><p>${state.tasks.length} tugas · ${state.records.length} catatan · ${state.activity.length} aktivitas</p><div class="inline-row"><button class="btn btn-primary" data-action="export">${icon('download')}Unduh cadangan</button><button class="btn btn-secondary" data-action="import">${icon('refresh')}Pulihkan cadangan</button></div>${corruptRaw ? '<div class="notice notice-warning section-gap">Data lama belum dapat dibaca. <button class="btn btn-secondary btn-sm" data-action="export-corrupt">Unduh data lama</button></div>' : ''}<p class="text-small text-muted section-gap">Pemulihan memeriksa format berkas sebelum mengganti data lokal. Hanya berkas cadangan JSON dari Kantor AI yang didukung.</p>`);
}

function navigate() {
  const hash = location.hash.slice(1);
  if (hash === 'main') { $('#main').focus(); return; }
  route = navigation.some(item => item[0] === hash) ? hash : 'dashboard';
  render();
  toggleMenu(false);
  window.scrollTo({ top: 0, behavior: 'auto' });
}
function toggleMenu(open) {
  $('#sidebar').classList.toggle('open', open);
  $('#nav-overlay').hidden = !open;
  $('#menu-toggle').setAttribute('aria-expanded', String(open));
}

document.addEventListener('click', event => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const { action, id, assignee } = button.dataset;
  if (action === 'close-modal') closeModal();
  if (action === 'new-task') newTask(assignee);
  if (action === 'task') taskDetail(id);
  if (action === 'approve') decision(id, false);
  if (action === 'revise') decision(id, true);
  if (action === 'team-tasks') {
    filters.assignee = id; filters.status = ''; filters.query = ''; filters.priority = '';
    if (location.hash === '#tasks') { route = 'tasks'; render(); } else location.hash = 'tasks';
  }
  if (action === 'reopen') {
    showModal('Buka kembali tugas', '<p>Tugas kembali berstatus Dikerjakan agar hasil dapat diperbarui dan diajukan ulang.</p>', `<button class="btn btn-secondary" data-action="task" data-id="${esc(id)}">Batal</button><button class="btn btn-primary" data-action="confirm-reopen" data-id="${esc(id)}">Buka kembali</button>`);
  }
  if (action === 'confirm-reopen') {
    if (commit(next => { const index = next.tasks.findIndex(item => item.id === id); next.tasks[index] = moveTask(next.tasks[index], 'progress', 'Dibuka kembali oleh Direktur untuk pembaruan hasil.'); activity(next, `Tugas “${next.tasks[index].title}” dibuka kembali.`); }, 'Tugas dibuka kembali.')) taskDetail(id);
  }
  if (action === 'new-record') recordDialog();
  if (action === 'record') recordDialog(id);
  if (action === 'delete-record') {
    const record = state.records.find(item => item.id === id);
    if (record) showModal('Hapus catatan ini?', `<p>Catatan <strong>${esc(record.name)}</strong> akan dihapus dari browser ini. Unduh cadangan jika catatan masih diperlukan.</p>`, `<button class="btn btn-secondary" data-action="record" data-id="${esc(id)}">Batal</button><button class="btn btn-danger" data-action="confirm-delete-record" data-id="${esc(id)}">Hapus catatan</button>`);
  }
  if (action === 'confirm-delete-record') {
    if (commit(next => { const record = next.records.find(item => item.id === id); next.records = next.records.filter(item => item.id !== id); activity(next, `Catatan “${record.name}” dihapus.`); }, 'Catatan dihapus.')) closeModal();
  }
  if (action === 'backup') backupDialog();
  if (action === 'export') exportData();
  if (action === 'export-corrupt' && corruptRaw) download(corruptRaw, 'kantor-ai-data-lama.json');
  if (action === 'import') { $('#import-file').value = ''; $('#import-file').click(); }
  if (action === 'confirm-import' && importedState) {
    if (commit(() => importedState, 'Cadangan dipulihkan. Data lokal telah diperbarui.', true)) { importedState = null; closeModal(); }
  }
});

document.addEventListener('submit', event => {
  const form = event.target.closest('form[data-form]');
  if (!form) return;
  event.preventDefault();
  const data = Object.fromEntries(new FormData(form));
  const { id } = form.dataset;
  const kind = form.dataset.form;
  if (kind === 'new-task') {
    const success = commit(next => { const task = makeTask(data); next.tasks.unshift(task); activity(next, `Tugas “${task.title}” diberikan kepada ${employee(task.assignee).name}.`); }, 'Instruksi tersimpan sebagai tugas.');
    if (success) {
      closeModal();
      filters.query = ''; filters.status = ''; filters.assignee = ''; filters.priority = '';
      if (location.hash === '#tasks') { route = 'tasks'; render(); }
      else location.hash = 'tasks';
    }
  }
  if (kind === 'edit-task') {
    const intent = event.submitter?.value || 'save';
    const success = commit(next => {
      const index = next.tasks.findIndex(item => item.id === id);
      const old = next.tasks[index];
      if (!old || ['review', 'done'].includes(old.status)) throw new Error('Tugas terkunci untuk peninjauan. Buka kembali detail terbaru.');
      let updated = { ...old, title: data.title, description: data.description, assignee: data.assignee, priority: data.priority, dueDate: data.dueDate, output: data.output, updatedAt: new Date().toISOString() };
      if (intent !== 'save') updated = moveTask(updated, intent, intent === 'review' ? 'Hasil diajukan untuk ditinjau Direktur.' : 'Pengerjaan ditandai mulai secara manual.');
      next.tasks[index] = updated;
      activity(next, intent === 'review' ? `Hasil “${updated.title}” diajukan untuk persetujuan.` : intent === 'progress' ? `Tugas “${updated.title}” ditandai dikerjakan.` : `Tugas “${updated.title}” diperbarui.`);
    }, intent === 'review' ? 'Hasil masuk ke Pusat Persetujuan.' : 'Perubahan tugas tersimpan.');
    if (success) taskDetail(id);
  }
  if (kind === 'decision') {
    const target = form.dataset.status;
    const success = commit(next => {
      if (target === 'revision' && !data.note.trim()) throw new Error('Isi catatan revisi terlebih dahulu.');
      const index = next.tasks.findIndex(item => item.id === id);
      if (index < 0 || next.tasks[index].status !== 'review') throw new Error('Status tugas telah berubah. Buka kembali detailnya.');
      next.tasks[index] = moveTask(next.tasks[index], target, data.note || 'Disetujui Direktur.');
      activity(next, target === 'done' ? `Direktur menyetujui hasil “${next.tasks[index].title}”.` : `Direktur meminta revisi “${next.tasks[index].title}”.`);
    }, target === 'done' ? 'Hasil disetujui. Tugas selesai.' : 'Catatan revisi tersimpan.');
    if (success) closeModal();
  }
  if (kind === 'record') {
    if (commit(next => {
      const index = next.records.findIndex(item => item.id === id);
      const record = { id: id || uid('record'), name: data.name, type: data.type, owner: data.owner, status: data.status, notes: data.notes, isSample: index >= 0 ? next.records[index].isSample : false };
      if (index >= 0) next.records[index] = record; else next.records.unshift(record);
      activity(next, `Catatan “${record.name}” ${index >= 0 ? 'diperbarui' : 'ditambahkan'}.`);
    }, 'Catatan tersimpan.')) closeModal();
  }
});

function filterChanged(event) {
  const input = event.target.closest('[data-filter]');
  if (!input) return;
  filters[input.dataset.filter] = input.value;
  if ($('#task-results')) $('#task-results').innerHTML = taskResults();
  if ($('#record-results')) $('#record-results').innerHTML = recordResults();
}
document.addEventListener('input', filterChanged);
document.addEventListener('change', filterChanged);
$('#import-file').addEventListener('change', async event => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    if (file.size > 8 * 1024 * 1024) throw new Error('Berkas terlalu besar. Batas cadangan adalah 8 MB.');
    importedState = validateState(JSON.parse(await file.text()));
    showModal('Pulihkan cadangan ini?', `<div class="notice notice-warning"><strong class="notice-title">Data lokal akan diganti</strong>Unduh cadangan saat ini sebelum melanjutkan. Data dari berkas tidak akan digabungkan dengan data yang ada.</div><p>Berkas: <strong>${esc(file.name)}</strong></p><p>${importedState.tasks.length} tugas · ${importedState.records.length} catatan · ${importedState.activity.length} aktivitas</p><button class="btn btn-secondary" data-action="${corruptRaw ? 'export-corrupt' : 'export'}">${corruptRaw ? 'Unduh data lama yang belum terbaca' : 'Unduh cadangan saat ini'}</button>`, '<button class="btn btn-secondary" data-action="close-modal">Batal</button><button class="btn btn-primary" data-action="confirm-import">Ganti dengan cadangan</button>');
  } catch (error) { importedState = null; toast(`Cadangan tidak dipulihkan: ${error.message}`); }
});
window.addEventListener('storage', event => {
  if (event.key !== STORAGE_KEY) return;
  if (modal.open) { toast('Data berubah di tab lain. Tutup dialog dan buka kembali sebelum menyimpan.'); return; }
  try { state = event.newValue ? validateState(JSON.parse(event.newValue)) : createInitialState(); storedRaw = event.newValue; render(); toast('Data diperbarui dari tab lain.'); } catch { toast('Data di tab lain tidak dapat dibaca; data saat ini dipertahankan.'); }
});
$('#menu-toggle').innerHTML = icon('menu');
$('#backup-icon').innerHTML = icon('backup');
$('#menu-toggle').addEventListener('click', () => toggleMenu(!$('#sidebar').classList.contains('open')));
$('#nav-overlay').addEventListener('click', () => toggleMenu(false));
document.addEventListener('keydown', event => { if (event.key === 'Escape') toggleMenu(false); });
window.addEventListener('hashchange', navigate);
navigate();
