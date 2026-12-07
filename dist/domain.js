/** Kantor AI data model. No external requests or automatic AI execution. */
export const STORAGE_KEY = 'indo-legal-ai-office:v1';

export const EMPLOYEES = Object.freeze([
  { id: 'alice', name: 'Alice', role: 'Kepala Operasional', department: 'Operasional', initial: 'A', color: '#9d8bff', responsibilities: ['Mencatat instruksi direktur', 'Mengoordinasikan pembagian tugas', 'Menyiapkan ringkasan pekerjaan'] },
  { id: 'putri', name: 'Putri', role: 'Administrasi & Legal', department: 'Administrasi & Legal', initial: 'P', color: '#72a7f7', responsibilities: ['Administrasi klien dan dokumen', 'Daftar perizinan dan kontrak', 'Menyiapkan draf untuk ditinjau'] },
  { id: 'maya', name: 'Maya', role: 'Marketing & Pengembangan Bisnis', department: 'Marketing & Bisnis', initial: 'M', color: '#e79ac9', responsibilities: ['Perencanaan konten', 'Pencatatan prospek contoh', 'Penyusunan materi penawaran'] },
  { id: 'ayu', name: 'Ayu', role: 'Keuangan & Perpajakan', department: 'Keuangan & Pajak', initial: 'A', color: '#e5b96a', responsibilities: ['Pencatatan transaksi contoh', 'Penyusunan ringkasan keuangan', 'Daftar administrasi perpajakan'] },
  { id: 'amara', name: 'Amara', role: 'IT & Database', department: 'IT & Database', initial: 'A', color: '#67c7b4', responsibilities: ['Pengelolaan katalog data', 'Pencadangan data lokal', 'Pencatatan kebutuhan sistem'] }
]);

export const STATUSES = Object.freeze([
  { id: 'todo', label: 'Menunggu' },
  { id: 'progress', label: 'Dikerjakan' },
  { id: 'review', label: 'Perlu persetujuan' },
  { id: 'done', label: 'Selesai' },
  { id: 'revision', label: 'Perlu revisi' }
]);

export const PRIORITIES = Object.freeze([
  { id: 'normal', label: 'Normal' },
  { id: 'high', label: 'Tinggi' },
  { id: 'urgent', label: 'Mendesak' }
]);

const employeeIds = new Set(EMPLOYEES.map(item => item.id));
const statusIds = new Set(STATUSES.map(item => item.id));
const priorityIds = new Set(PRIORITIES.map(item => item.id));
const transitions = {
  todo: new Set(['progress', 'review']),
  progress: new Set(['todo', 'review']),
  review: new Set(['done', 'revision']),
  revision: new Set(['progress', 'review', 'todo']),
  done: new Set(['progress'])
};

function assertObject(value, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${label} tidak valid.`);
}

function text(value, label, limit = 2000, required = false) {
  if (value == null && !required) return '';
  if (typeof value !== 'string') throw new Error(`${label} harus berupa teks.`);
  const clean = value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
  if (required && !clean) throw new Error(`${label} wajib diisi.`);
  if (clean.length > limit) throw new Error(`${label} maksimal ${limit} karakter.`);
  return clean;
}

function option(value, valid, label) {
  if (typeof value !== 'string' || !valid.has(value)) throw new Error(`${label} tidak dikenal.`);
  return value;
}

function dateOnly(value) {
  if (value === '' || value == null) return '';
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error('Tenggat harus berformat YYYY-MM-DD.');
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) throw new Error('Tanggal tenggat tidak valid.');
  return value;
}

function timestamp(value, label) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T/.test(value)) throw new Error(`${label} tidak valid.`);
  const parsed = new Date(value);
  if (!Number.isFinite(parsed.getTime())) throw new Error(`${label} tidak valid.`);
  return parsed.toISOString();
}

function id(value, label = 'ID') {
  const clean = text(value, label, 100, true);
  if (!/^[a-zA-Z0-9_-]+$/.test(clean)) throw new Error(`${label} tidak valid.`);
  return clean;
}

function makeId(prefix) {
  const unique = globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  return `${prefix}-${unique}`;
}

function validateHistory(value) {
  if (value == null) return [];
  if (!Array.isArray(value) || value.length > 1000) throw new Error('Riwayat tugas tidak valid.');
  return value.map(entry => {
    assertObject(entry, 'Riwayat tugas');
    const from = option(entry.from, statusIds, 'Status asal');
    const to = option(entry.to, statusIds, 'Status tujuan');
    if (from !== to && !transitions[from].has(to)) throw new Error('Perubahan status dalam riwayat tidak valid.');
    return { from, to, note: text(entry.note, 'Catatan keputusan', 5000), at: timestamp(entry.at, 'Waktu keputusan') };
  });
}

function validateTask(value) {
  assertObject(value, 'Tugas');
  const status = option(value.status, statusIds, 'Status tugas');
  const output = text(value.output, 'Hasil pekerjaan', 50000);
  if ((status === 'review' || status === 'done') && !output) throw new Error('Isi hasil pekerjaan sebelum meminta atau memberikan persetujuan.');
  if (typeof value.isSample !== 'boolean') throw new Error('Penanda data contoh tugas tidak valid.');
  const task = {
    id: id(value.id, 'ID tugas'),
    title: text(value.title, 'Judul tugas', 200, true),
    description: text(value.description, 'Uraian tugas', 20000),
    assignee: option(value.assignee, employeeIds, 'Penanggung jawab'),
    priority: option(value.priority, priorityIds, 'Prioritas'),
    status,
    dueDate: dateOnly(value.dueDate),
    output,
    createdAt: timestamp(value.createdAt, 'Waktu dibuat'),
    updatedAt: timestamp(value.updatedAt, 'Waktu diperbarui'),
    isSample: value.isSample
  };
  if (value.history != null) task.history = validateHistory(value.history);
  return task;
}

function validateRecord(value) {
  assertObject(value, 'Catatan database');
  if (typeof value.isSample !== 'boolean') throw new Error('Penanda data contoh catatan tidak valid.');
  return {
    id: id(value.id, 'ID catatan'),
    name: text(value.name, 'Nama catatan', 200, true),
    type: option(value.type, new Set(['client', 'document', 'company']), 'Jenis catatan'),
    owner: option(value.owner, employeeIds, 'Penanggung jawab catatan'),
    status: text(value.status, 'Status catatan', 80, true),
    notes: text(value.notes, 'Catatan', 20000),
    isSample: value.isSample
  };
}

function validateCollection(value, label, maximum, validator) {
  if (!Array.isArray(value) || value.length > maximum) throw new Error(`${label} tidak valid atau melebihi batas ${maximum}.`);
  const ids = new Set();
  return value.map(item => {
    const clean = validator(item);
    if (ids.has(clean.id)) throw new Error(`ID ganda ditemukan pada ${label.toLowerCase()}.`);
    ids.add(clean.id);
    return clean;
  });
}

/** Validate imported JSON, clone permitted fields, and reject incompatible versions. */
export function validateState(raw) {
  assertObject(raw, 'Data kantor');
  if (raw.schemaVersion !== 1) throw new Error('Versi data tidak didukung. Gunakan cadangan Kantor AI versi 1.');
  assertObject(raw.settings, 'Pengaturan');
  return {
    schemaVersion: 1,
    tasks: validateCollection(raw.tasks, 'Daftar tugas', 5000, validateTask),
    records: validateCollection(raw.records, 'Daftar catatan', 5000, validateRecord),
    activity: validateCollection(raw.activity, 'Riwayat aktivitas', 10000, item => {
      assertObject(item, 'Aktivitas');
      return { id: id(item.id, 'ID aktivitas'), text: text(item.text, 'Teks aktivitas', 2000, true), at: timestamp(item.at, 'Waktu aktivitas') };
    }),
    settings: {
      company: text(raw.settings.company, 'Nama perusahaan', 200, true),
      director: text(raw.settings.director, 'Nama direktur', 200, true)
    }
  };
}

/** New instructions are queued; this function does not run AI or fabricate output. */
export function makeTask(input) {
  assertObject(input, 'Instruksi tugas');
  const now = new Date().toISOString();
  return validateTask({
    id: makeId('task'),
    title: input.title,
    description: input.description ?? '',
    assignee: input.assignee ?? 'alice',
    priority: input.priority ?? 'normal',
    status: 'todo',
    dueDate: input.dueDate ?? '',
    output: '',
    createdAt: now,
    updatedAt: now,
    isSample: false,
    history: []
  });
}

/** Apply an explicit human status decision without mutating the original task. */
export function moveTask(task, status, note = '') {
  const clean = validateTask(task);
  const target = option(status, statusIds, 'Status tujuan');
  const decisionNote = text(note, 'Catatan keputusan', 5000);
  if (target === clean.status) return clean;
  if (!transitions[clean.status].has(target)) {
    if (target === 'done') throw new Error('Tugas harus masuk pusat persetujuan sebelum dapat diselesaikan.');
    throw new Error('Perubahan status ini tidak tersedia.');
  }
  if (target === 'review' && !clean.output) throw new Error('Isi hasil pekerjaan sebelum meminta persetujuan.');
  const now = new Date().toISOString();
  const history = [...(clean.history || []), { from: clean.status, to: target, note: decisionNote, at: now }];
  if (history.length > 1000) throw new Error('Riwayat tugas sudah penuh. Buat tugas lanjutan.');
  return { ...clean, status: target, updatedAt: now, history };
}

export function createInitialState() {
  const baseline = '2026-12-07T01:00:00.000Z';
  const sample = (id, title, description, assignee, priority, status, dueDate, output = '') => ({
    id, title, description, assignee, priority, status, dueDate, output,
    createdAt: baseline, updatedAt: baseline, isSample: true, history: []
  });
  return {
    schemaVersion: 1,
    tasks: [
      sample('sample-task-01', 'Daftar dokumen klien contoh', 'Contoh fiktif: siapkan daftar dokumen PT Contoh Nusantara untuk demonstrasi alur persetujuan.', 'putri', 'high', 'review', '2026-12-08', 'CONTOH FIKTIF — bukan dokumen klien sebenarnya.\n\nDraf daftar: profil perusahaan, identitas penanggung jawab, dan daftar kebutuhan layanan. Daftar ini hanya menunjukkan cara meninjau hasil pekerjaan; kebutuhan dokumen nyata perlu diperiksa sesuai layanan.'),
      sample('sample-task-02', 'Ringkasan kas operasional contoh', 'Contoh fiktif: ringkas angka simulasi untuk ditinjau direktur.', 'ayu', 'normal', 'review', '2026-12-08', 'CONTOH FIKTIF — angka simulasi, bukan laporan keuangan perusahaan.\n\nSaldo awal Rp5.000.000; pemasukan contoh Rp2.000.000; pengeluaran contoh Rp500.000; saldo akhir simulasi Rp6.500.000. Tidak ada transaksi yang dijalankan.'),
      sample('sample-task-03', 'Rencana konten minggu ini', 'Contoh fiktif: susun tiga ide konten pengenalan layanan perusahaan.', 'maya', 'normal', 'progress', '2026-12-09'),
      sample('sample-task-04', 'Rapikan katalog dokumen contoh', 'Contoh fiktif: buat kategori administrasi, legal, dan keuangan untuk katalog lokal.', 'amara', 'normal', 'todo', '2026-12-10'),
      sample('sample-task-05', 'Susun prioritas kerja tim', 'Contoh fiktif: tinjau tenggat dan siapkan daftar tugas tim untuk direktur.', 'alice', 'high', 'todo', '2026-12-08'),
      sample('sample-task-06', 'Perbarui ringkasan profil contoh', 'Contoh fiktif: perbaiki draf profil perusahaan simulasi sesuai catatan direktur.', 'putri', 'normal', 'revision', '2026-12-11', 'CONTOH FIKTIF — draf profil PT Contoh Nusantara. Catatan simulasi: lengkapi deskripsi layanan sebelum diajukan kembali.')
    ],
    records: [
      { id: 'sample-record-01', name: 'PT Contoh Nusantara', type: 'client', owner: 'putri', status: 'Contoh aktif', notes: 'Perusahaan fiktif untuk demonstrasi. Bukan klien PT Indo Legal Consulting.', isSample: true },
      { id: 'sample-record-02', name: 'Daftar dokumen administrasi contoh', type: 'document', owner: 'amara', status: 'Draf contoh', notes: 'Catatan lokal demonstrasi. Tidak ada dokumen Google Drive yang dihubungkan.', isSample: true },
      { id: 'sample-record-03', name: 'Profil perusahaan simulasi', type: 'company', owner: 'alice', status: 'Contoh', notes: 'Profil fiktif untuk memperlihatkan pencatatan informasi perusahaan.', isSample: true }
    ],
    activity: [{ id: 'sample-activity-01', text: 'Data contoh fiktif disiapkan untuk mencoba alur tugas dan persetujuan.', at: baseline }],
    settings: { company: 'PT Indo Legal Consulting', director: 'Made Dwi Krismiantara' }
  };
}
