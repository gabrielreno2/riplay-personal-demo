# Test Case End-to-End — Tabel Input (KPM Demo)

Semua angka dummy. **Hasil yang diharapkan sengaja dikosongkan.** Hasil dihitung terpisah di Excel oleh pemilik template, lalu diisi ke blok `expected` di `tests/cases.json`.

Sumber data yang berlaku adalah `tests/cases.json`. Tabel di bawah hanya tampilan dari file tersebut.

## Input

| ID | Kategori | Harga | DP | Pokok | Bunga (%/thn) | Tenor (bln) | Provisi | Administrasi | Fidusia | Premi |
|---|---|--:|--:|--:|--:|--:|--:|--:|--:|--:|
| TC01 | Normal | 285.000.000 | 57.000.000 | 228.000.000 | 14,75 | 36 | 4.560.000 | 2.500.000 | 350.000 | 9.875.000 |
| TC02 | Normal | 178.500.000 | 26.775.000 | 151.725.000 | 11,25 | 48 | 1.517.250 | 2.000.000 | 250.000 | 7.140.000 |
| TC03 | Tenor minimum (12 bulan) | 132.000.000 | 33.000.000 | 99.000.000 | 9,5 | 12 | 990.000 | 1.500.000 | 150.000 | 2.640.000 |
| TC04 | Tenor maksimum (60 bulan) | 520.000.000 | 104.000.000 | 416.000.000 | 17,85 | 60 | 8.320.000 | 3.000.000 | 600.000 | 28.600.000 |
| TC05 | Pokok minimum (Rp10.000.000) | 12.500.000 | 2.500.000 | 10.000.000 | 24 | 60 | 200.000 | 500.000 | 50.000 | 375.000 |
| TC06 | Pokok maksimum (Rp10.000.000.000) | 12.000.000.000 | 2.000.000.000 | 10.000.000.000 | 13,4567 | 48 | 100.000.000 | 7.500.000 | 2.500.000 | 186.000.000 |
| TC07 | Biaya opsional: semua biaya dan premi 0 | 210.000.000 | 42.000.000 | 168.000.000 | 15,5 | 24 | 0 | 0 | 0 | 0 |
| TC08 | Biaya opsional: sebagian 0, DP 0 | 345.600.000 | 0 | 345.600.000 | 12,8 | 36 | 0 | 1.750.000 | 0 | 11.230.000 |
| TC09 | Kombinasi batas: bunga 1%, pokok maksimum, tenor 12 | 10.250.000.000 | 250.000.000 | 10.000.000.000 | 1 | 12 | 0 | 0 | 0 | 1 |
| TC10 | Kombinasi batas: bunga 36%, pokok minimum, tenor 60 | 10.000.000 | 0 | 10.000.000 | 36 | 60 | 0 | 0 | 0 | 0 |

## Angka yang perlu dihitung di Excel (per test case)

| Field di `expected` | Rumus Excel |
|---|---|
| `angsuran` | `=ROUNDUP(PMT(bunga/12, tenor, -pokok), -3)` |
| Jadwal per baris (tidak diisi ke JSON) | bunga `=ROUND(sisa*bunga/12, 0)`; pokok `=angsuran-bunga`; sisa baru `=sisa-pokok` |
| `angsuranTerakhir` | sisa sebelum baris terakhir + `ROUND(sisa*bunga/12, 0)` |
| `totalBunga` | jumlah kolom bunga di jadwal |
| `totalAngsuran` | `=angsuran*(tenor-1) + angsuranTerakhir` |
| `totalDP` | `=DP + provisi + administrasi + Fidusia + premi` |
| `totalKeseluruhan` | `=totalDP + totalAngsuran` |

Contoh blok yang sudah diisi (angkanya hanya ilustrasi format):

```json
"expected": {
  "angsuran": "1234000", "angsuranTerakhir": "1233456", "totalBunga": "...",
  "totalAngsuran": "...", "totalDP": "...", "totalKeseluruhan": "..."
},
"catatanSelisih": null
```

Kalau hasil Excel berbeda Rp1 dari aplikasi pada baris yang bunganya tepat di .5, hitungan eksak (aplikasi) yang menjadi acuan. Tulis penjelasannya di `catatanSelisih`, lalu isi `expected` dengan angka eksak.

## Yang sudah diuji tanpa menunggu angka Excel

- Seluruh input di atas lolos validasi dan menghasilkan jadwal.
- Jumlah porsi pokok di jadwal = pokok input.
- Sisa pokok setelah angsuran terakhir = Rp0.
- Total pembayaran keseluruhan = DP + biaya + premi + angsuran × (tenor − 1) + angsuran terakhir.
