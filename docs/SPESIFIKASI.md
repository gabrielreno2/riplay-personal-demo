# Spesifikasi — Generator RIPLAY Personal KPM (Aplikasi Demo)

Versi 1.2 · 9 Desember 2026 (v1.1: DP Rupiah/Persen 10–30%, pokok otomatis, pemisah ribuan; v1.2: autofill mati di data nasabah, pembersihan otomatis setelah cetak)

## 1. Tujuan dan batasan

Aplikasi web statis yang menyusun **RIPLAY Personal** untuk satu produk demo, yaitu KPM (Kepemilikan Mobil), dari term pembiayaan final yang diketik admin. Hasilnya dicetak ke PDF melalui fungsi cetak browser.

**Prinsip yang tidak boleh dilanggar**

1. **Demo publik.** Aplikasi tidak memuat logika atau tarif internal apa pun: tanpa refund dealer, cashback, komisi PIC, All In, tarif asuransi, maupun konversi harga.
2. **Tanpa data internal.** Tidak ada angka, tarif, atau teks dari dokumen internal perusahaan di dalam kode, test, atau dokumentasi. Semua angka contoh adalah dummy.
3. **Tanpa penyimpanan dan pengiriman.** Tidak memakai localStorage, sessionStorage, cookie, maupun server. Content-Security-Policy memblokir semua permintaan jaringan (`connect-src 'none'`, `form-action 'none'`). Form selalu kosong saat halaman dibuka, termasuk saat dipulihkan lewat tombol Back. Autofill browser dimatikan (`autocomplete="off"` pada form serta kolom nama, NIK, alamat, dan nomor HP); browser tertentu bisa mengabaikannya, jadi ini lapisan tambahan, bukan jaminan. Setelah dokumen dicetak, layar dibersihkan otomatis (§4).
4. **Identitas fiktif.** Penerbit yang tercetak adalah "PT Contoh Pembiayaan (nama fiktif — demo)". Setiap halaman PDF memuat watermark "DEMO – BUKAN DOKUMEN RESMI".

**Sengaja belum dibuat:** penilaian risiko APU PPT, risk register dan gap analysis, persetujuan digital, database, register nomor otomatis, produk selain KPM, serta hitung ganda dan input ganda.

## 2. Input

Semua isian diketik admin dan wajib diisi.

| Kelompok | Field | Aturan |
|---|---|---|
| Dokumen | Nomor register | Teks bebas, maks. 60 karakter |
| | Tanggal dokumen | Default hari ini, bisa diedit |
| Nasabah (dummy) | Nama | Teks, maks. 100 karakter |
| | NIK | Tepat 16 digit angka |
| | Alamat | Teks, maks. 200 karakter |
| | Nomor HP | Diawali `0` atau `+62`, total 9–15 digit |
| Term final | Harga kendaraan | Rupiah bulat > 0 |
| | Uang muka (DP) | Dua cara pengisian, dipilih admin. **Rupiah:** rupiah bulat yang harus berada di antara **10% dan 30% dari harga** (inklusif; batas bawah dibulatkan ke atas, batas atas ke bawah ke rupiah). **Persen:** **10 s.d. 30**, maks. 2 desimal; DP rupiah = harga × persen, dibulatkan ke **rupiah terdekat** (.5 menjauhi nol). Di mode Persen yang divalidasi adalah persennya |
| | Pokok pembiayaan | **Terisi otomatis = harga − DP, hanya baca.** Harus **Rp10.000.000 s.d. Rp10.000.000.000**; di luar itu ditolak dengan anjuran menyesuaikan harga atau DP |
| | Suku bunga efektif | **1% s.d. 36% per tahun**, maks. 4 desimal (koma atau titik). 0% tidak diizinkan |
| | Tenor | **12, 24, 36, 48, atau 60 bulan** |
| Biaya awal | Provisi, administrasi, Fidusia, premi asuransi | Rupiah bulat ≥ 0. Tanpa tarif atau persentase bawaan |

Semua kolom rupiah menampilkan **pemisah ribuan titik saat diketik** (`50000000` → `50.000.000`); posisi kursor dipertahankan, karakter non-digit dibuang, nol di depan dibuang, maksimal 15 digit. Nilai yang dihitung tetap bilangan bulat. **Menempel** teks yang bukan rupiah bulat sah (mis. `1.500,50`) **ditolak**, tidak diubah diam-diam menjadi angka lain; `Rp 2.500.000` diterima.

Mengganti mode DP mengosongkan isian mode lainnya, supaya tidak ada nilai basi.

**Mengapa pokok minimum Rp10.000.000:** karena angsuran dibulatkan ke atas ke Rp1.000, pokok kecil dengan tenor panjang bisa lunas sebelum periode terakhir. Scan analitis menunjukkan kegagalan terjadi pada pokok sampai sekitar Rp4,4 juta (tenor 36–60 bulan). Batas Rp10 juta memberi margin lebih dari 2× sehingga pengaman di §3.6 tidak terpicu oleh input yang valid.

## 3. Metode hitung

Notasi: P = pokok, n = tenor (bulan), r = bunga efektif per tahun ÷ 12.

1. **Anuitas efektif, angsuran dibayar di belakang** (setara PMT Excel dengan `type = 0`).
2. **Angsuran reguler** A = PMT(r, n, P) dibulatkan **ke atas ke kelipatan Rp1.000**. *(Aturan dummy untuk demo.)* Nilai yang persis kelipatan Rp1.000 tidak berubah.
3. **Bunga periode k** = sisa pokok × r, dibulatkan ke Rp1 terdekat. Nilai tepat .5 dibulatkan **menjauhi nol** (setara `ROUND(x,0)` Excel).
4. **Porsi pokok periode k** = A − bunga periode k. Sisa pokok baru = sisa − porsi pokok.
5. **Angsuran terakhir** = sisa pokok + bunga periode terakhir, sehingga sisa akhir tepat Rp0.
6. **Pengaman (tolak cetak):**
   - pinjaman lunas sebelum periode terakhir, atau angsuran terakhir ≤ 0;
   - angsuran terakhir > A + n rupiah (toleransi akumulasi pembulatan bunga per baris).
7. **Presisi:** semua uang dihitung dalam rupiah bulat dengan BigInt dan pecahan eksak. **Tidak ada floating point** di jalur hitung. Suku bunga disimpan sebagai bilangan bulat dengan satuan 0,0001%. PMT dihitung eksak sebagai pecahan: P·N·(D+N)ⁿ / (D·((D+N)ⁿ − Dⁿ)), dengan N = unit bunga dan D = 12.000.000.
8. **Acuan bila berbeda dari Excel:** hasil hitungan eksak yang berlaku. Selisih dicatat di test case.

## 4. Output

**Yang tercetak di PDF RIPLAY Personal:**

| Bagian | Isi |
|---|---|
| Kepala | Judul RIPLAY Versi Personal, penerbit fiktif, nomor register, tanggal dokumen |
| Data Konsumen | Nama, NIK, alamat, nomor HP |
| Informasi Produk | Nama produk (KPM demo), mata uang, metode bunga |
| Rincian Pembiayaan | Harga kendaraan, DP (di mode Persen ditambah keterangan "x% dari harga kendaraan"), pokok, suku bunga efektif, tenor, angsuran per bulan (plus angsuran terakhir bila berbeda) |
| Pembayaran Pertama | DP, provisi, administrasi, Fidusia, premi, **Total DP** |
| Ringkasan Kewajiban | **Total bunga**, **Total angsuran**, **Total pembayaran keseluruhan**, dengan catatan kaki definisi |
| Jadwal Angsuran | Ke-, angsuran, pokok, bunga, sisa pokok; baris total di akhir tabel |
| Catatan Penting | Metode dan pembulatan, keterlambatan (merujuk perjanjian, tanpa angka), agunan, hak bertanya, status demo |

**Definisi total.** Biaya dan premi hanya dihitung sekali.

| Angka | Definisi |
|---|---|
| Total DP | DP + provisi + administrasi + Fidusia + premi. Angsuran ke-1 **tidak** termasuk (angsuran dibayar di belakang) |
| Total bunga | Jumlah kolom bunga di jadwal |
| Total angsuran | Jumlah seluruh angsuran di jadwal (pokok + bunga) |
| Total pembayaran keseluruhan | Total DP + Total angsuran |

**Perilaku layar**
- Pratinjau hanya dibuat jika seluruh isian valid. Semua kesalahan ditampilkan sekaligus.
- **Setiap perubahan isian menghapus pratinjau** dan menonaktifkan tombol cetak, sehingga angka basi tidak bisa tercetak.
- Kalau admin menekan Ctrl+P tanpa pratinjau valid, yang tercetak hanya pesan penolakan.
- Teks yang diketik admin dimasukkan ke dokumen sebagai teks biasa (bukan HTML).
- **Pembersihan setelah cetak.** Saat event `beforeprint`, aplikasi mencatat apakah ada pratinjau yang valid. Saat `afterprint`, kalau yang dicetak memang dokumen valid, seluruh form dikosongkan: data nasabah, term, biaya, nomor register, mode DP kembali ke Rupiah, dan tanggal kembali ke hari ini. Pratinjau dihapus, tombol cetak dinonaktifkan, judul tab dikembalikan, dan muncul pesan **"Data nasabah sudah dibersihkan dari layar."** Pesan hilang begitu admin mulai mengisi lagi.
  - `afterprint` juga terpicu saat dialog **dibatalkan**, jadi pembatalan pun mengosongkan layar. Ini disengaja: lebih aman menghapus terlalu cepat daripada meninggalkan data di layar.
  - Ctrl+P **tanpa** pratinjau valid (yang tercetak hanya pesan penolakan) **tidak** mengosongkan form, supaya isian yang belum selesai tidak hilang.

## 5. Pengujian

| Jenis | Isi | Lokasi |
|---|---|---|
| Unit — pembulatan | Kelipatan Rp1.000 persis (tidak berubah), sedikit di atas kelipatan, .5 menjauhi nol, bilangan negatif | `tests/calc.unit.test.cjs` |
| Unit — titik .5 | Pokok Rp100.000.050 @12% → bunga bulan ke-1 Rp1.000.000,5 → Rp1.000.001 | idem |
| Unit — penolakan | DP rupiah 0 / Rp1 di bawah 10% / Rp1 di atas 30% / = harga; DP persen < 10, > 30, 3 desimal; pokok hasil hitung di luar rentang; cek silang pokok; bunga 0% / < 1% / > 36% / 5 desimal; tenor tidak valid; nilai negatif/desimal; harga 0 atau > 15 digit | idem |
| Unit — DP & format | DP persen → rupiah (termasuk tepat .5), rentang DP rupiah (ceil/floor), format ribuan saat diketik termasuk posisi kursor | idem |
| Properti | 3.000 input acak dalam rentang valid: angsuran kelipatan Rp1.000, invarian, pengaman, pembanding PMT floating point | idem |
| Browser | Autofill mati di 4 kolom data nasabah; pembersihan setelah cetak (semua kolom, mode DP, pratinjau, tombol, judul, pesan); Ctrl+P tanpa pratinjau tidak menghapus isian; tidak ada sisa data nasabah di dokumen berikutnya; regresi pratinjau basi. Dialog cetak ditiru dengan memicu `beforeprint`/`afterprint`. Dilewati jika Playwright tidak terpasang | `tests/browser.test.cjs` |
| End-to-end | 10 test case dari matriks pemilik template; hasil yang diharapkan diisi dari Excel | `tests/cases.json`, `tests/TEST-CASES.md` |

**Invarian di setiap perhitungan** (juga dicek saat runtime; kalau gagal, dokumen tidak dibuat):
- jumlah porsi pokok = pokok input;
- sisa pokok akhir = Rp0;
- total pembayaran keseluruhan = DP + biaya + premi + A × (n − 1) + angsuran terakhir.

Jalankan: `node --test tests/*.test.cjs` (Node 18+). Test hitung tanpa dependensi; test browser butuh Playwright dan dilewati jika tidak tersedia. Di CI (GitHub Actions) Playwright dipasang sehingga semua test berjalan sebelum deploy.
