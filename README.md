# Kantor AI — PT Indo Legal Consulting

Ruang kerja Direktur Made Dwi Krismiantara, Alice (operasional), Putri (administrasi/legal), Maya (marketing/bisnis), Ayu (keuangan/perpajakan), dan Amara (IT/database).

## Versi 2

Dashboard, Ruang Alice, tim, tugas, katalog perusahaan, dan pusat persetujuan tetap tersedia. Versi ini menambahkan penyimpanan akun melalui database D1, pengamanan perubahan bersamaan, ekspor hasil pekerjaan, dan alat kantor yang dapat dipakai ChatGPT melalui koneksi privat milik situs.

### Cara kerja AI

AI mengerjakan tugas melalui percakapan ChatGPT yang terhubung ke Kantor AI. Alat kantor dapat membaca instruksi, membuat atau memulai tugas, dan menyimpan hasil sebagai **Perlu persetujuan**. Persetujuan akhir tetap dilakukan Direktur di website. Tombol persiapan instruksi di website menyiapkan teks untuk ChatGPT; menekannya tidak menjalankan model AI otomatis.

Tidak ada model API eksternal atau API key yang disimpan dalam aplikasi ini. Tidak ada pekerjaan terjadwal yang berjalan sendiri ketika percakapan ditutup. Gmail, Google Drive, pengiriman pesan, pembayaran, dan pengajuan dokumen belum terhubung dari website.

Laporan keuangan harus menggunakan data yang benar-benar diberikan pengguna. Jika transaksi atau periode belum tersedia, AI perlu meminta data atau menyusun kerangka yang diberi label jelas; angka perusahaan tidak boleh dibuat-buat.

### Data dan migrasi

Alamat situs dan kunci localStorage versi awal dipertahankan. Tugas yang dibuat sebelum pembaruan berada di browser lama pengguna sampai website dibuka kembali pada browser tersebut dan sinkronisasi berhasil. Server tidak menanam data contoh sebelum menerima data browser. Salinan lokal tetap tersedia untuk pemulihan.

Setiap data server terikat pada identitas pengguna yang diberikan platform. Penulisan menggunakan revisi yang diharapkan, sehingga perubahan dari tab/perangkat lain tidak ditimpa diam-diam. Jika sinkronisasi gagal atau terdapat konflik, antarmuka menampilkan status dan pilihan pemulihan; unduh cadangan sebelum mengganti data.

Cadangan lokal tidak sama dengan sinkronisasi akun. Status berhasil disinkronkan hanya ditampilkan setelah server menerima data. Jangan menganggap tugas lama sudah dipindahkan hanya karena website berhasil diterbitkan.

### Keamanan

- API data dan panggilan alat kantor memerlukan identitas pengguna dari platform.
- Perubahan melalui browser memeriksa asal permintaan dan format JSON.
- Data pengguna divalidasi dan teks ditampilkan dengan escaping.
- Daftar alat tidak menyediakan persetujuan final, penghapusan massal, pengiriman email, atau transaksi keuangan.
- Konfigurasi tidak memuat kata sandi, token, maupun API key.
- Publikasi tetap memakai pengaturan akses privat situs yang sudah ada.

## Pengembangan

Aplikasi memakai starter Vinext yang disediakan Sites untuk server, dengan antarmuka HTML/CSS/JavaScript pada `public/office/`.

```sh
npm run install:ci
npm test
npm run dev
npm run build
```

`app/route.ts` menyajikan antarmuka utama; API akun ada di `app/api/office/`; endpoint alat ChatGPT ada di `app/mcp/`. Logika dan validasi data dibagi dengan antarmuka. Migrations berada di `drizzle/` dan disertakan dalam hasil build. Perubahan skema berikutnya harus memakai migration baru.

`OPENAI_API_KEY` tidak dibutuhkan untuk jalur AI melalui ChatGPT. Implementasi inferensi langsung di website, apabila diminta kemudian, memerlukan koneksi model terpisah beserta pengaturan biaya dan penyimpanan rahasia yang sesuai.

## Pengujian

`npm test` memeriksa model tugas, alur persetujuan, validasi impor, autentikasi, isolasi data, dan konflik revisi. Pengujian lokal memakai data latihan dan database yang berbeda dari publikasi. Hasil produksi dan koneksi plugin tetap perlu diverifikasi setelah publikasi.
