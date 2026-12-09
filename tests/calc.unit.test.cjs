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
const VALID = {
  harga: '200000000', dp: '40000000', pokok: '160000000', bunga: '15', tenor: 36,
  provisi: '1000000', administrasi: '500000', fidusia: '100000', premi: '3000000'
};
function withOverride(o) { return Object.assign({}, VALID, o); }

test('validasi: input dasar valid', () => {
  assert.equal(C.validateInput(VALID).ok, true);
});

test('validasi menolak input yang salah', () => {
  const cases = [
    [{ pokok: '160000001' }, 'pokok', 'pokok != harga - DP'],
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
    [{ dp: '200000000', pokok: '0' }, 'dp', 'DP = harga'],
    [{ dp: '250000000' }, 'dp', 'DP > harga'],
    [{ harga: '19999999', dp: '10000000', pokok: '9999999' }, 'pokok', 'pokok di bawah minimum'],
    [{ harga: '10000000001', dp: '0', pokok: '10000000001' }, 'pokok', 'pokok di atas maksimum'],
    [{ harga: '' }, 'harga', 'harga kosong']
  ];
  for (const [o, field, label] of cases) {
    const r = C.validateInput(withOverride(o));
    assert.equal(r.ok, false, `seharusnya ditolak: ${label}`);
    assert.ok(r.errors[field], `pesan error di field ${field}: ${label}`);
  }
});

test('validasi menerima batas persis', () => {
  assert.equal(C.validateInput(withOverride({ bunga: '1' })).ok, true);
  assert.equal(C.validateInput(withOverride({ bunga: '36' })).ok, true);
  assert.equal(C.validateInput(withOverride({ harga: '10000000', dp: '0', pokok: '10000000' })).ok, true);
  assert.equal(C.validateInput(withOverride({ harga: '10000000000', dp: '0', pokok: '10000000000' })).ok, true);
  for (const t of [12, 24, 36, 48, 60, '60']) {
    assert.equal(C.validateInput(withOverride({ tenor: t })).ok, true, `tenor ${t}`);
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
