// 10 test case end-to-end dari tests/cases.json.
// - Selalu: input harus lolos validasi, jadwal terbentuk, dan invarian terpenuhi.
// - Jika blok "expected" sudah diisi (dari Excel, dihitung terpisah), angka dicocokkan persis.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const C = require(path.join(__dirname, '..', 'app', 'calc.js'));

const { cases } = JSON.parse(fs.readFileSync(path.join(__dirname, 'cases.json'), 'utf8'));
const FIELDS = ['angsuran', 'angsuranTerakhir', 'totalBunga', 'totalAngsuran', 'totalDP', 'totalKeseluruhan'];

for (const tc of cases) {
  test(`${tc.id} — ${tc.kategori}`, (t) => {
    const val = C.validateInput(tc.input);
    assert.equal(val.ok, true, `${tc.id} gagal validasi: ${JSON.stringify(val.errors)}`);
    const v = val.value;
    const res = C.simulate(v);
    const n = v.tenor;

    // Invarian
    assert.equal(res.rows.length, n);
    assert.equal(res.rows.reduce((a, r) => a + r.pokok, 0n), v.pokok, 'jumlah porsi pokok = pokok input');
    assert.equal(res.rows[n - 1].sisa, 0n, 'sisa pokok akhir = Rp0');
    assert.equal(
      res.totalKeseluruhan,
      v.dp + v.provisi + v.administrasi + v.fidusia + v.premi + res.angsuran * BigInt(n - 1) + res.angsuranTerakhir,
      'total keseluruhan = DP + biaya + premi + angsuran x (n-1) + angsuran terakhir'
    );

    if (!tc.expected) {
      t.diagnostic(`${tc.id}: expected belum diisi — hanya validasi & invarian yang diuji.`);
      return;
    }
    for (const f of FIELDS) {
      if (tc.expected[f] === undefined || tc.expected[f] === '') continue;
      assert.equal(res[f], BigInt(tc.expected[f]), `${tc.id}.${f}`);
    }
  });
}
