# Kantor AI — PT Indo Legal Consulting

Ruang kerja awal untuk Made Dwi Krismiantara sebagai Direktur Utama bersama Alice (operasional), Putri (administrasi/legal), Maya (marketing/bisnis), Ayu (keuangan/perpajakan), dan Amara (IT/database).

## Yang tersedia

- Dashboard dengan ringkasan tugas, prioritas, dan persetujuan.
- Ruang Alice untuk mencatat instruksi dan menentukan penanggung jawab.
- Profil tim beserta subbidang dan tanggung jawab.
- Pengelolaan tugas, hasil kerja, tenggat, prioritas, dan status.
- Database berupa katalog lokal dengan contoh klien, dokumen, dan perusahaan.
- Alur hasil kerja → pengajuan → persetujuan atau revisi Direktur.
- Cadangan JSON dan pemulihan data yang divalidasi sebelum mengganti data.

## Batas versi awal

Seluruh data awal ditandai sebagai contoh fiktif. Data pengguna tersimpan di localStorage browser yang dipakai, bukan database server. Data tidak otomatis tersinkron antarperangkat, antarbrowser, atau antaralamat website. Gunakan Cadangan data untuk memindahkannya. Menghapus data situs di browser dapat menghapus catatan lokal.

Nama karyawan AI adalah pembagian peran dalam aplikasi. Belum ada model AI, agen otomatis, atau koneksi Gmail/Google Drive yang berjalan. Perubahan status dilakukan melalui tindakan pengguna. Persetujuan hanya mencatat keputusan lokal; tidak mengirim email, membayar, atau mengajukan dokumen. Jangan masukkan kata sandi, API key, atau data rahasia klien ke versi contoh ini.

## Menjalankan

Tidak memerlukan instalasi dependensi. Gunakan Node.js untuk pemeriksaan model data:

```sh
npm test
```

Untuk menjalankan secara lokal, gunakan server HTTP statis, misalnya:

```sh
python3 -m http.server 8080 --directory dist
```

Kemudian buka `http://localhost:8080`. Berkas JavaScript menggunakan ES modules dan sebaiknya dijalankan melalui HTTP, bukan langsung melalui `file://`.

## Berkas

`dist/index.html`, `dist/styles.css`, `dist/app.js`, `dist/domain.js`, dan `dist/favicon.svg` membentuk aplikasi statis. `.openai/hosting.json` menyimpan identitas hosting; tidak mengandung kredensial. Pengujian model data berada di `tests/domain.test.mjs`.

## Alur mencoba

1. Buka Ruang Alice dan buat satu tugas untuk anggota tim.
2. Buka tugas, mulai pekerjaan, dan isi hasil secara manual.
3. Ajukan hasil ke Pusat Persetujuan.
4. Minta revisi beserta catatan, perbarui hasil, dan ajukan lagi.
5. Setujui sebagai Direktur dan periksa perubahan ringkasan.
6. Unduh cadangan JSON sebelum menghapus data browser atau berpindah perangkat.
