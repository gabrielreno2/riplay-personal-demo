// Test perilaku layar di browser sungguhan (Chromium via Playwright).
// Dilewati otomatis jika Playwright tidak terpasang, supaya `node --test`
// tetap bisa jalan tanpa dependensi. Di CI, workflow memasang Playwright.
//
// Dialog cetak tidak bisa dibuka di browser headless, jadi window.print
// diganti tiruan yang memicu beforeprint lalu afterprint, urutan yang sama
// dengan dialog sungguhan (termasuk saat dialog dibatalkan).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

let chromium = null;
try { ({ chromium } = require('playwright')); } catch (e) { chromium = null; }
const SKIP = chromium ? false : 'Playwright tidak terpasang — test browser dilewati';

const APP_URL = pathToFileURL(path.join(__dirname, '..', 'app', 'index.html')).href;
const PERSONAL_FIELDS = ['nama', 'nik', 'alamat', 'hp'];
const ALL_TEXT_FIELDS = ['register', 'nama', 'nik', 'alamat', 'hp', 'harga', 'dp', 'dpPersen',
  'pokok', 'bunga', 'provisi', 'administrasi', 'fidusia', 'premi'];

const VALID = {
  register: 'REG/DEMO/0001', nama: 'Budi Contoh', nik: '3170000000000001',
  alamat: 'Jl. Fiktif No. 1, Kota Demo', hp: '081200000000',
  harga: '285000000', dp: '57000000', bunga: '14,75', tenor: '36',
  provisi: '4560000', administrasi: '2500000', fidusia: '350000', premi: '9875000'
};

async function openApp(browser) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(APP_URL);
  // Tiruan dialog cetak: beforeprint lalu afterprint.
  await page.evaluate(() => {
    window.__printCalls = 0;
    window.print = () => {
      window.__printCalls++;
      window.dispatchEvent(new Event('beforeprint'));
      window.dispatchEvent(new Event('afterprint'));
    };
  });
  return { page, errors };
}

async function fillValid(page, data = VALID) {
  for (const [k, v] of Object.entries(data)) {
    if (k === 'tenor') await page.selectOption('[name=tenor]', v);
    else await page.fill(`[name=${k}]`, v);
  }
}

const state = (page) => page.evaluate(() => ({
  hasDoc: document.body.classList.contains('has-doc'),
  docChildren: document.getElementById('doc').childElementCount,
  docWrapHidden: document.getElementById('doc-wrap').hidden,
  printDisabled: document.getElementById('btn-print').disabled,
  noticeHidden: document.getElementById('notice').hidden,
  noticeText: document.getElementById('notice').textContent,
  title: document.title
}));

test('browser', { skip: SKIP }, async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());

  await t.test('kolom data nasabah tidak memakai autofill browser', async () => {
    const { page } = await openApp(browser);
    assert.equal(await page.getAttribute('#form', 'autocomplete'), 'off');
    for (const n of PERSONAL_FIELDS) {
      assert.equal(await page.getAttribute(`[name=${n}]`, 'autocomplete'), 'off', `kolom ${n}`);
    }
    await page.close();
  });

  await t.test('setelah cetak dokumen valid: form dan pratinjau kosong, pesan tampil', async () => {
    const { page, errors } = await openApp(browser);
    const originalTitle = await page.title();
    await fillValid(page);
    await page.check('input[name=dpMode][value=persen]');
    await page.fill('[name=dpPersen]', '20');
    await page.click('button[type=submit]');
    let s = await state(page);
    assert.equal(s.hasDoc, true, 'pratinjau terbentuk sebelum cetak');
    assert.equal(s.noticeHidden, true, 'pesan belum tampil sebelum cetak');

    await page.click('#btn-print');
    assert.equal(await page.evaluate(() => window.__printCalls), 1, 'dialog cetak dipanggil');

    s = await state(page);
    assert.equal(s.hasDoc, false, 'pratinjau dihapus');
    assert.equal(s.docChildren, 0, 'isi dokumen dikosongkan');
    assert.equal(s.docWrapHidden, true);
    assert.equal(s.printDisabled, true, 'tombol cetak nonaktif lagi');
    assert.equal(s.noticeHidden, false, 'pesan tampil');
    assert.equal(s.noticeText, 'Data nasabah sudah dibersihkan dari layar.');
    assert.equal(s.title, originalTitle, 'judul tab dikembalikan');
    for (const n of ALL_TEXT_FIELDS) {
      assert.equal(await page.inputValue(`[name=${n}]`), '', `kolom ${n} kosong`);
    }
    assert.equal(await page.inputValue('[name=tenor]'), '', 'tenor kosong');
    assert.equal(await page.$eval('input[name=dpMode]:checked', (e) => e.value), 'rupiah', 'mode DP kembali Rupiah');
    assert.equal(await page.isVisible('[name=dpPersen]'), false, 'kolom DP persen tersembunyi lagi');
    assert.match(await page.inputValue('[name=tanggal]'), /^\d{4}-\d{2}-\d{2}$/, 'tanggal kembali ke hari ini');
    assert.equal(await page.$$eval('[aria-invalid]', (els) => els.length), 0, 'tidak ada tanda error tersisa');

    // Pesan hilang begitu admin mulai mengisi dokumen berikutnya.
    await page.fill('[name=nama]', 'X');
    assert.equal((await state(page)).noticeHidden, true, 'pesan hilang saat mulai mengetik');
    assert.deepEqual(errors, []);
    await page.close();
  });

  await t.test('Ctrl+P tanpa pratinjau valid tidak menghapus isian yang belum selesai', async () => {
    const { page } = await openApp(browser);
    await page.fill('[name=nama]', 'Budi Contoh');
    await page.fill('[name=harga]', '285000000');
    await page.evaluate(() => {
      window.dispatchEvent(new Event('beforeprint'));
      window.dispatchEvent(new Event('afterprint'));
    });
    assert.equal(await page.inputValue('[name=nama]'), 'Budi Contoh');
    assert.equal(await page.inputValue('[name=harga]'), '285.000.000');
    assert.equal((await state(page)).noticeHidden, true, 'tidak ada pesan pembersihan');
    await page.close();
  });

  await t.test('cetak berikutnya bekerja normal setelah pembersihan', async () => {
    const { page } = await openApp(browser);
    await fillValid(page);
    await page.click('button[type=submit]');
    await page.click('#btn-print');
    await fillValid(page, Object.assign({}, VALID, { register: 'REG/DEMO/0002', nama: 'Siti Contoh' }));
    await page.click('button[type=submit]');
    const s = await state(page);
    assert.equal(s.hasDoc, true);
    assert.equal(s.noticeHidden, true);
    const docText = await page.textContent('#doc');
    assert.match(docText, /Siti Contoh/);
    assert.doesNotMatch(docText, /Budi Contoh/, 'tidak ada sisa data nasabah sebelumnya');
    await page.close();
  });

  await t.test('perubahan isian setelah pratinjau menghapus pratinjau (regresi)', async () => {
    const { page } = await openApp(browser);
    await fillValid(page);
    await page.click('button[type=submit]');
    assert.equal((await state(page)).hasDoc, true);
    await page.fill('[name=bunga]', '14,8');
    const s = await state(page);
    assert.equal(s.hasDoc, false);
    assert.equal(s.printDisabled, true);
    await page.close();
  });
});
