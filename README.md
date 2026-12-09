# Generator RIPLAY Personal — KPM (Demo)

Aplikasi web statis untuk menyusun **RIPLAY Personal** produk demo KPM (Kepemilikan Mobil) dari term pembiayaan final, lalu mencetaknya ke PDF.

> ⚠️ **Jangan isi data asli. Aplikasi ini hanya demo.**

## Tentang aplikasi ini

- **Aplikasi demo dengan data dummy.** Penerbit yang tercetak adalah nama fiktif ("PT Contoh Pembiayaan"), dan setiap halaman PDF diberi watermark *DEMO – BUKAN DOKUMEN RESMI*. Semua angka di kode, test, dan dokumentasi adalah dummy.
- **Tidak memuat logika atau tarif internal apa pun.** Harga, DP, bunga, tenor, biaya, dan premi diketik admin sebagai term final. Pokok dihitung otomatis dari harga − DP. Aplikasi hanya menghitung anuitas, jadwal angsuran, dan total.
- **Tidak menyimpan dan tidak mengirim data.**
  - Seluruh proses berjalan di browser. Tidak ada server, database, localStorage, sessionStorage, maupun cookie.
  - Content-Security-Policy memblokir semua permintaan jaringan (`connect-src 'none'`, `form-action 'none'`).
  - Form selalu kosong saat halaman dibuka atau di-refresh.
  - Autofill browser dimatikan (`autocomplete="off"`) pada kolom nama, NIK, alamat, dan nomor HP. Beberapa browser bisa saja mengabaikan atribut ini, jadi anggap ini lapisan tambahan, bukan jaminan.
  - **Setelah dialog cetak/simpan PDF ditutup, form dan pratinjau dikosongkan otomatis**, lalu muncul pesan "Data nasabah sudah dibersihkan dari layar."
  - Setiap perubahan isian menghapus pratinjau, sehingga angka basi tidak bisa tercetak.

## Cara membuka

**Di komputer sendiri (tanpa server):** buka `app/index.html` dengan klik dua kali. Gunakan Chrome, Edge, atau Firefox versi terbaru.

**Lewat web:**
- **GitHub Pages:** workflow `.github/workflows/pages.yml` menjalankan test, lalu mempublikasikan **hanya** folder `app/`. Aktifkan sekali lewat *Settings → Pages → Build and deployment → Source: GitHub Actions*.
- **Hosting statis lain** (Netlify, Cloudflare Pages, S3, dan sejenisnya): unggah isi folder `app/`. Tidak ada build step.

## Cara menjalankan test

Butuh Node.js 18 atau lebih baru. Test hitung tidak butuh dependensi. Test browser memakai Playwright dan **otomatis dilewati** kalau Playwright tidak terpasang. Untuk menjalankannya secara lokal:

```bash
npm install --no-save playwright && npx playwright install chromium
```

Perintah test:

```bash
node --test tests/*.test.cjs
```

- **Unit test:** pembulatan (termasuk nilai persis kelipatan Rp1.000 dan titik .5), parsing, validasi/penolakan input, serta 3.000 input acak untuk invarian.
- **Test browser** (`tests/browser.test.cjs`): autofill mati di kolom data nasabah; form dan pratinjau kosong setelah cetak; Ctrl+P tanpa pratinjau tidak menghapus isian; tidak ada sisa data nasabah di dokumen berikutnya.
- **10 test case end-to-end:** `tests/cases.json`, dengan tabel input di `tests/TEST-CASES.md`. Hasil yang diharapkan diisi dari Excel (`ROUNDUP(PMT)` dan `ROUND`), dihitung terpisah dari kode. Selama belum diisi, test hanya memeriksa validasi dan invarian.

## Langkah mencetak PDF

1. Isi semua field dengan **data dummy**.
   - Kolom rupiah otomatis diberi pemisah ribuan saat diketik.
   - DP bisa diisi dalam **Rupiah** atau **Persen**, dengan rentang 10%–30% dari harga kendaraan.
   - **Pokok pembiayaan terisi otomatis** (harga − DP) dan tidak bisa diketik.
2. Klik **Buat pratinjau**. Kalau ada isian yang salah, semua kesalahannya ditampilkan sekaligus.
3. Periksa pratinjau dokumen di bawah form.
4. Klik **Cetak / Simpan PDF**, lalu pilih tujuan **Save as PDF / Simpan sebagai PDF**.
5. Di dialog cetak:
   - Ukuran kertas: **A4**.
   - **Matikan "Headers and footers"**. Kalau dibiarkan menyala, browser menambahkan URL atau path file ke kaki halaman.
   - **Aktifkan "Background graphics"** supaya warna judul bagian ikut tercetak.
6. Setelah dialog cetak ditutup, **form dan pratinjau dikosongkan otomatis**. Ini juga terjadi kalau dialog dibatalkan, jadi buat pratinjau ulang bila perlu. Tombol **Kosongkan semua** tetap tersedia kapan saja.

## Struktur

```
riplay-demo/
├── app/                   ← satu-satunya folder yang dihosting
│   ├── index.html
│   ├── styles.css
│   ├── calc.js            mesin hitung (BigInt, tanpa floating point)
│   └── app.js             form, validasi, template dokumen
├── tests/                 test (tidak ikut dihosting)
├── docs/SPESIFIKASI.md    spesifikasi lengkap metode hitung dan output
└── .github/workflows/     test + deploy GitHub Pages
```
