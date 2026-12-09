// Unit test mesin hitung. Jalankan: node --test tests/
// Nilai yang diharapkan di file ini diturunkan secara analitis (bukan dari kode aplikasi).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const C = require(path.join(__dirname, '..', 'app', 'calc.js'));

// ------------------------------------------------------------ pembulatan
test('roundUpToUnit: nilai persis kelipatan Rp1.000 tidak berubah', () => {
  assert.equal(C.roundUpToUnit(7050000n, 1n), 7050000n);
  assert.equal(C.roundUpToUnit(1000n, 1n), 1000n);
  assert.equal(C.roundUpToUnit(0n, 1n), 0n);
  // Pecahan yang nilainya persis kelipatan 1.000: 14.100.000/2 = 7.050.000
  assert.equal(C.roundUpToUnit(14100000n, 2n), 7050000n);
  // Pecahan besar yang tereduksi persis ke kelipatan 1.000
  assert.equal(C.roundUpToUnit(7050000n * 123456789n, 123456789n), 7050000n);
});

test('roundUpToUnit: sedikit di atas kelipatan dibulatkan ke atas', () => {
  assert.equal(C.roundUpToUnit(7050001n, 1n), 7051000n);
  assert.equal(C.roundUpToUnit(14100001n, 2n), 7051000n);       // 7.050.000,5
  assert.equal(C.roundUpToUnit(7050000n * 3n + 1n, 3n), 7051000n); // 7.050.000,333...
  assert.equal(C.roundUpToUnit(1n, 1n), 1000n);
  assert.equal(C.roundUpToUnit(6999999n, 1n), 7000000n);
});

test('roundHalfAwayFromZero: tepat .5 menjauhi nol (setara ROUND Excel)', () => {
  assert.equal(C.roundHalfAwayFromZero(5n, 2n), 3n);     // 2,5 -> 3
  assert.equal(C.roundHalfAwayFromZero(-5n, 2n), -3n);   // -2,5 -> -3
  assert.equal(C.roundHalfAwayFromZero(1n, 2n), 1n);     // 0,5 -> 1
  assert.equal(C.roundHalfAwayFromZero(3n, 2n), 2n);     // 1,5 -> 2 (bukan banker's rounding)
  assert.equal(C.roundHalfAwayFromZero(49n, 100n), 0n);  // 0,49 -> 0
  assert.equal(C.roundHalfAwayFromZero(51n, 100n), 1n);  // 0,51 -> 1
  assert.equal(C.roundHalfAwayFromZero(-49n, 100n), 0n);
  assert.equal(C.roundHalfAwayFromZero(1005n, 1000n), 1n); // 1,005 -> 1 (kasus klasik galat float)
  assert.equal(C.roundHalfAwayFromZero(2000001n, 2n), 1000001n); // 1.000.000,5 -> 1.000.001
});

test('floorDiv/ceilDiv benar untuk bilangan negatif', () => {
  assert.equal(C.floorDiv(-7n, 2n), -4n);
  assert.equal(C.ceilDiv(-7n, 2n), -3n);
  assert.equal(C.floorDiv(7n, 2n), 3n);
  assert.equal(C.ceilDiv(7n, 2n), 4n);
});

// ------------------------------------------------ bunga tepat di titik .5
test('bunga periode tepat .5: Rp100.000.050 x 12%/12 = 1.000.000,5 -> Rp1.000.001', () => {
  // 12% = 120.000 unit; 100.000.050 x 0,01 = 1.000.000,5
  assert.equal(C.periodInterest(100000050n, 120000n), 1000001n);
  const s = C.buildSchedule(100000050n, 120000n, 12);
  assert.equal(s.rows[0].bunga, 1000001n);
  assert.equal(s.rows[0].pokok, s.angsuran - 1000001n);
});

test('periodInterest: titik .5 dan nilai di sekitarnya', () => {
  // 1% (10.000 unit) -> r = 1/1.200. sisa 1.125 -> 0,9375 -> 1
  assert.equal(C.periodInterest(1125n, 10000n), 1n);
  // 6% (60.000 unit) -> r = 0,005. sisa 300 -> 1,5 -> 2 (menjauhi nol)
  assert.equal(C.periodInterest(300n, 60000n), 2n);
  // sisa 100 -> 0,5 -> 1
  assert.equal(C.periodInterest(100n, 60000n), 1n);
  // sisa 99 -> 0,495 -> 0
  assert.equal(C.periodInterest(99n, 60000n), 0n);
});

// ------------------------------------------------------------------ parsing
test('parseRupiah menerima angka bulat dan pemisah ribuan yang benar', () => {
  assert.equal(C.parseRupiah('150000000'), 150000000n);
  assert.equal(C.parseRupiah('150.000.000'), 150000000n);
  assert.equal(C.parseRupiah(' Rp 1.000 '), 1000n);
  assert.equal(C.parseRupiah('0'), 0n);
});

test('parseRupiah menolak desimal, koma, minus, dan pengelompokan salah', () => {
  for (const bad of ['', ' ', '1,5', '1.5', '1.50', '-1000', '1e6', '1 000', '12.34.567', 'abc', '1000,00']) {
    assert.equal(C.parseRupiah(bad), null, `seharusnya ditolak: "${bad}"`);
  }
});

test('parseRatePercent: koma/titik desimal, maksimal 4 desimal', () => {
  assert.equal(C.parseRatePercent('14,75'), 147500n);
  assert.equal(C.parseRatePercent('14.75'), 147500n);
  assert.equal(C.parseRatePercent('1'), 10000n);
  assert.equal(C.parseRatePercent('13,4567'), 134567n);
  assert.equal(C.parseRatePercent('36%'), 360000n);
  for (const bad of ['', '13,45678', 'abc', '-5', '1,', ',5']) {
    assert.equal(C.parseRatePercent(bad), null, `seharusnya ditolak: "${bad}"`);
  }
});

// ---------------------------------------------------------------- validasi
// Basis valid: harga 200 jt, DP 20% (Rp40 jt), pokok otomatis 160 jt.
const VALID = {
  harga: '200000000', dpMode: 'rupiah', dp: '40000000', bunga: '15', tenor: 36,
  provisi: '1000000', administrasi: '500000', fidusia: '100000', premi: '3000000'
};
function withOverride(o) { return Object.assign({}, VALID, o); }

test('validasi: input dasar valid; pokok dihitung = harga - DP', () => {
  const r = C.validateInput(VALID);
  assert.equal(r.ok, true);
  assert.equal(r.value.pokok, 160000000n);
  assert.equal(r.value.dp, 40000000n);
});

test('validasi: pokok yang ikut dikirim harus sama dengan harga - DP (cek silang)', () => {
  assert.equal(C.validateInput(withOverride({ pokok: '160.000.000' })).ok, true);
  const r = C.validateInput(withOverride({ pokok: '160000001' }));
  assert.equal(r.ok, false);
  assert.ok(r.errors.pokok);
});

test('validasi menolak input yang salah', () => {
  const cases = [
    [{ bunga: '0' }, 'bunga', 'bunga 0%'],
    [{ bunga: '0,9999' }, 'bunga', 'bunga di bawah 1%'],
    [{ bunga: '36,0001' }, 'bunga', 'bunga di atas 36%'],
    [{ bunga: '15,12345' }, 'bunga', 'bunga 5 desimal'],
    [{ tenor: 18 }, 'tenor', 'tenor bukan kelipatan 12'],
    [{ tenor: 72 }, 'tenor', 'tenor di atas 60'],
    [{ tenor: 0 }, 'tenor', 'tenor 0'],
    [{ tenor: '' }, 'tenor', 'tenor kosong'],
    [{ provisi: '-1' }, 'provisi', 'biaya negatif'],
    [{ premi: '100,5' }, 'premi', 'premi desimal'],
    [{ harga: '' }, 'harga', 'harga kosong'],
    [{ harga: '0' }, 'harga', 'harga 0'],
    [{ harga: '1000000000000000' }, 'harga', 'harga 16 digit'],
    // DP rupiah di luar 10%-30%
    [{ dp: '0' }, 'dp', 'DP 0'],
    [{ dp: '19999999' }, 'dp', 'DP Rp1 di bawah 10%'],
    [{ dp: '60000001' }, 'dp', 'DP Rp1 di atas 30%'],
    [{ dp: '200000000' }, 'dp', 'DP = harga'],
    [{ dp: '' }, 'dp', 'DP kosong'],
    // DP persen
    [{ dpMode: 'persen', dpPersen: '9,99' }, 'dpPersen', 'DP persen di bawah 10'],
    [{ dpMode: 'persen', dpPersen: '30,01' }, 'dpPersen', 'DP persen di atas 30'],
    [{ dpMode: 'persen', dpPersen: '15,555' }, 'dpPersen', 'DP persen 3 desimal'],
    [{ dpMode: 'persen', dpPersen: '' }, 'dpPersen', 'DP persen kosong'],
    [{ dpMode: 'lain' }, 'dpMode', 'mode DP tidak dikenal'],
    // Pokok hasil hitung di luar rentang
    [{ harga: '12000000', dp: '2400000' }, 'pokok', 'pokok 9,6 jt < minimum'],
    [{ harga: '15000000000', dp: '3000000000' }, 'pokok', 'pokok 12 M > maksimum']
  ];
  for (const [o, field, label] of cases) {
    const r = C.validateInput(withOverride(o));
    assert.equal(r.ok, false, `seharusnya ditolak: ${label}`);
    assert.ok(r.errors[field], `pesan error di field ${field}: ${label} -> ${JSON.stringify(r.errors)}`);
  }
});

test('pesan DP rupiah di luar rentang menyebut batas rupiahnya', () => {
  const r = C.validateInput(withOverride({ dp: '10000000' }));
  assert.match(r.errors.dp, /Rp20\.000\.000 s\.d\. Rp60\.000\.000/);
});

test('validasi menerima batas persis', () => {
  assert.equal(C.validateInput(withOverride({ bunga: '1' })).ok, true);
  assert.equal(C.validateInput(withOverride({ bunga: '36' })).ok, true);
  assert.equal(C.validateInput(withOverride({ dp: '20000000' })).ok, true, 'DP tepat 10%');
  assert.equal(C.validateInput(withOverride({ dp: '60000000' })).ok, true, 'DP tepat 30%');
  assert.equal(C.validateInput(withOverride({ dp: '20.000.000' })).ok, true, 'DP dengan titik');
  assert.equal(C.validateInput(withOverride({ dpMode: 'persen', dpPersen: '10' })).ok, true);
  assert.equal(C.validateInput(withOverride({ dpMode: 'persen', dpPersen: '30' })).ok, true);
  assert.equal(C.validateInput(withOverride({ dpMode: 'persen', dpPersen: '15,25' })).ok, true);
  // pokok tepat minimum dan maksimum
  assert.equal(C.validateInput(withOverride({ harga: '12500000', dp: '2500000' })).value.pokok, 10000000n);
  assert.equal(C.validateInput(withOverride({ harga: '12500000000', dp: '2500000000' })).value.pokok, 10000000000n);
  for (const t of [12, 24, 36, 48, 60, '60']) {
    assert.equal(C.validateInput(withOverride({ tenor: t })).ok, true, `tenor ${t}`);
  }
});

test('mode DP rupiah tidak terpengaruh isian persen, dan sebaliknya', () => {
  assert.equal(C.validateInput(withOverride({ dpPersen: '99' })).ok, true);
  const r = C.validateInput(withOverride({ dpMode: 'persen', dpPersen: '25', dp: '1' }));
  assert.equal(r.ok, true);
  assert.equal(r.value.dp, 50000000n);
});

// ------------------------------------------------------------- DP & rentang
test('dpFromPercent: pembulatan ke rupiah terdekat, .5 menjauhi nol', () => {
  // 20% x 200.000.000 = 40.000.000 (bulat)
  assert.equal(C.dpFromPercent(200000000n, C.parsePercent('20', 2)), 40000000n);
  // 15% x 12.345.671 = 1.851.850,65 -> 1.851.851
  assert.equal(C.dpFromPercent(12345671n, C.parsePercent('15', 2)), 1851851n);
  // 10% x 12.345.675 = 1.234.567,5 -> 1.234.568 (tepat .5, menjauhi nol)
  assert.equal(C.dpFromPercent(12345675n, C.parsePercent('10', 2)), 1234568n);
  // 10% x 12.345.674 = 1.234.567,4 -> 1.234.567
  assert.equal(C.dpFromPercent(12345674n, C.parsePercent('10', 2)), 1234567n);
  // 12,5% x 100.000.003 = 12.500.000,375 -> 12.500.000
  assert.equal(C.dpFromPercent(100000003n, C.parsePercent('12,5', 2)), 12500000n);
});

test('dpRupiahRange: batas 10% dibulatkan ke atas, 30% ke bawah', () => {
  assert.deepEqual(C.dpRupiahRange(200000000n), { min: 20000000n, max: 60000000n });
  // harga 12.345.675: 10% = 1.234.567,5 -> min 1.234.568; 30% = 3.703.702,5 -> max 3.703.702
  assert.deepEqual(C.dpRupiahRange(12345675n), { min: 1234568n, max: 3703702n });
});

test('parsePercent DP: maksimal 2 desimal', () => {
  assert.equal(C.parsePercent('15,25', 2), 152500n);
  assert.equal(C.parsePercent('15.5', 2), 155000n);
  assert.equal(C.parsePercent('15,255', 2), null);
});

// --------------------------------------------------------- format ribuan
test('formatRupiahTyping: pemisah ribuan saat diketik', () => {
  const f = (t, c) => C.formatRupiahTyping(t, c);
  assert.deepEqual(f('50000000'), { value: '50.000.000', caret: 10 });
  assert.equal(f('').value, '');
  assert.equal(f('0').value, '0');
  assert.equal(f('000123').value, '123');
  assert.equal(f('1234').value, '1.234');
  assert.equal(f('Rp 1.2a34').value, '1.234');
  assert.equal(f('1234567890123456789').value, '123.456.789.012.345', 'dipotong ke 15 digit');
  // Kursor tetap di belakang digit yang sama.
  // Ketik "5" setelah "1.2" pada "1.234": teks "1.2534", kursor 4 (di belakang "125")
  // -> "12.534", kursor tetap di belakang "125" = posisi 4.
  assert.deepEqual(f('1.2534', 4), { value: '12.534', caret: 4 });
  // Setelah menghapus satu digit: teks "12.34", kursor 2 (di belakang "12")
  // -> "1.234", kursor tetap di belakang "12" = posisi 3.
  assert.deepEqual(f('12.34', 2), { value: '1.234', caret: 3 });
  // Nilai hasil format selalu bisa dibaca kembali oleh parseRupiah
  for (const t of ['1', '12', '123', '1234', '12345678', '999999999999999']) {
    assert.equal(C.parseRupiah(f(t).value), BigInt(t));
  }
});

// --------------------------------------------------------------- pengaman
test('pengaman: input di bawah pokok minimum yang lunas lebih awal ditolak', () => {
  // Rp1.000.000 @36% 60 bulan (di luar rentang input; menguji pengaman langsung)
  assert.throws(() => C.buildSchedule(1000000n, 360000n, 60), C.ScheduleError);
});

// ----------------------------------------- properti pada input acak (seeded)
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

test('properti: invarian berlaku untuk 3.000 input acak dalam rentang valid', () => {
  const rand = rng(20261209);
  const tenors = [12, 24, 36, 48, 60];
  for (let i = 0; i < 3000; i++) {
    // pokok log-uniform Rp10 jt .. Rp10 M
    const pokok = BigInt(Math.floor(Math.exp(Math.log(1e7) + rand() * (Math.log(1e10) - Math.log(1e7)))));
    const rateUnits = BigInt(10000 + Math.floor(rand() * 350001));
    const n = tenors[Math.floor(rand() * tenors.length)];
    const dp = BigInt(Math.floor(rand() * 5e8));
    const v = {
      harga: pokok + dp, dp, pokok, rateUnits, tenor: n,
      provisi: BigInt(Math.floor(rand() * 1e7)), administrasi: BigInt(Math.floor(rand() * 5e6)),
      fidusia: BigInt(Math.floor(rand() * 2e6)), premi: BigInt(Math.floor(rand() * 5e7))
    };
    const res = C.simulate(v);
    const ctx = `pokok=${pokok} rate=${rateUnits} n=${n}`;

    // Angsuran kelipatan Rp1.000
    assert.equal(res.angsuran % 1000n, 0n, ctx);
    // Jumlah porsi pokok = pokok input; sisa akhir = 0
    assert.equal(res.rows.reduce((a, r) => a + r.pokok, 0n), pokok, ctx);
    assert.equal(res.rows[res.rows.length - 1].sisa, 0n, ctx);
    assert.equal(res.rows.length, n, ctx);
    // Total keseluruhan = DP + biaya + premi + angsuran x (n-1) + angsuran terakhir
    const expectedTotal = v.dp + v.provisi + v.administrasi + v.fidusia + v.premi +
      res.angsuran * BigInt(n - 1) + res.angsuranTerakhir;
    assert.equal(res.totalKeseluruhan, expectedTotal, ctx);
    assert.equal(res.totalKeseluruhan, res.totalDP + res.totalAngsuran, ctx);
    // Pengaman
    assert.ok(res.angsuranTerakhir > 0n, ctx);
    assert.ok(res.angsuranTerakhir <= res.angsuran + BigInt(n), ctx);
    // Pembanding independen: PMT floating point (rumus buku teks)
    const r = Number(rateUnits) / 12e6;
    const pmtFloat = Number(pokok) * r / (1 - Math.pow(1 + r, -n));
    const A = Number(res.angsuran);
    assert.ok(A >= pmtFloat - 1e-3 && A < pmtFloat + 1000 + 1e-3, `${ctx} A=${A} pmt=${pmtFloat}`);
  }
});
