/*
 * app.js — Logika layar admin dan template RIPLAY Personal (DEMO).
 * Tidak menyimpan apa pun (tanpa localStorage/sessionStorage/cookie) dan
 * tidak mengirim apa pun (CSP connect-src 'none').
 * Semua isi dokumen dibangun dengan DOM API (textContent), tanpa innerHTML,
 * sehingga teks yang diketik admin tidak pernah dieksekusi sebagai HTML.
 */
(function () {
  'use strict';

  var C = window.RiplayCalc;
  var PENERBIT = 'PT Contoh Pembiayaan';
  var BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli',
    'Agustus', 'September', 'Oktober', 'November', 'Desember'];

  var form = document.getElementById('form');
  var docWrap = document.getElementById('doc-wrap');
  var docEl = document.getElementById('doc');
  var btnPrint = document.getElementById('btn-print');
  var btnReset = document.getElementById('btn-reset');
  var errorsBox = document.getElementById('form-errors');
  var statusEl = document.getElementById('status');
  var originalTitle = document.title;

  // ------------------------------------------------------------------ util
  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else node.setAttribute(k, attrs[k]);
      });
    }
    (children || []).forEach(function (c) {
      if (c === null || c === undefined) return;
      node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return node;
  }

  function todayISO() {
    var d = new Date();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + m + '-' + day;
  }

  function formatTanggal(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
    if (!m) return iso;
    return Number(m[3]) + ' ' + BULAN[Number(m[2]) - 1] + ' ' + m[1];
  }

  function isValidDate(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    if (!m) return false;
    var d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return d.getFullYear() === Number(m[1]) && d.getMonth() === Number(m[2]) - 1 &&
      d.getDate() === Number(m[3]);
  }

  function val(name) {
    return form.elements[name].value;
  }

  // ------------------------------------------------------------ state reset
  function clearDoc(message) {
    docEl.textContent = '';
    docWrap.hidden = true;
    document.body.classList.remove('has-doc');
    btnPrint.disabled = true;
    statusEl.textContent = message || 'Pratinjau belum dibuat.';
  }

  function clearErrors() {
    errorsBox.hidden = true;
    errorsBox.textContent = '';
    Array.prototype.forEach.call(form.querySelectorAll('[aria-invalid]'), function (f) {
      f.removeAttribute('aria-invalid');
    });
    Array.prototype.forEach.call(form.querySelectorAll('.field-error'), function (e) {
      e.remove();
    });
  }

  function resetAll() {
    form.reset();
    form.elements.tanggal.value = todayISO();
    applyDpMode();
    updateDerived();
    clearErrors();
    clearDoc();
  }

  // ------------------------------------------- format ribuan & isian turunan
  function dpMode() {
    var checked = form.querySelector('input[name="dpMode"]:checked');
    return checked ? checked.value : 'rupiah';
  }

  /** Tampilkan field DP sesuai mode; field mode lain dikosongkan agar tidak ada nilai basi. */
  function applyDpMode() {
    var persen = dpMode() === 'persen';
    document.getElementById('dp-rupiah-wrap').hidden = persen;
    document.getElementById('dp-persen-wrap').hidden = !persen;
    form.elements.dp.required = !persen;
    form.elements.dpPersen.required = persen;
    if (persen) form.elements.dp.value = ''; else form.elements.dpPersen.value = '';
  }

  /** Isi pokok otomatis (harga − DP) dan petunjuk DP. Validasi penuh tetap saat "Buat pratinjau". */
  function updateDerived() {
    var hint = document.getElementById('dp-hint');
    var harga = C.parseRupiah(val('harga'));
    var dp = null;
    if (harga !== null && harga > 0n) {
      var range = C.dpRupiahRange(harga);
      if (dpMode() === 'persen') {
        var pct = C.parsePercent(val('dpPersen'), C.LIMITS.dpPercentMaxDecimals);
        if (pct !== null && pct >= C.LIMITS.dpMinUnits && pct <= C.LIMITS.dpMaxUnits) {
          dp = C.dpFromPercent(harga, pct);
          hint.textContent = 'DP = ' + C.formatRupiah(dp) + ' (dibulatkan ke rupiah terdekat). Rentang 10% s.d. 30%.';
        } else {
          hint.textContent = '10% s.d. 30% dari harga kendaraan, maksimal 2 desimal.';
        }
      } else {
        dp = C.parseRupiah(val('dp'));
        hint.textContent = 'Rentang yang sah: ' + C.formatRupiah(range.min) + ' s.d. ' +
          C.formatRupiah(range.max) + ' (10%–30% dari harga).';
      }
    } else {
      hint.textContent = '10% s.d. 30% dari harga kendaraan.';
    }
    form.elements.pokok.value = (harga !== null && dp !== null && dp < harga)
      ? C.formatRupiah(harga - dp).replace(/^Rp/, '') : '';
  }

  function onRupiahInput(e) {
    var input = e.target;
    var res = C.formatRupiahTyping(input.value, input.selectionStart);
    if (res.value !== input.value) {
      input.value = res.value;
      input.setSelectionRange(res.caret, res.caret);
    }
  }

  /**
   * Menempel teks: hanya diterima jika memang rupiah bulat yang sah
   * ("50000000", "50.000.000", "Rp 50.000.000"). Teks seperti "1.500,50" ditolak
   * agar tidak diam-diam berubah menjadi angka lain.
   */
  function onRupiahPaste(e) {
    var text = (e.clipboardData || window.clipboardData).getData('text');
    if (C.parseRupiah(text) === null) {
      e.preventDefault();
      var input = e.target;
      input.setAttribute('aria-invalid', 'true');
      statusEl.textContent = 'Teks yang ditempel bukan rupiah bulat yang sah ("' + text.slice(0, 30) +
        '"). Ketik ulang angkanya tanpa desimal.';
    }
  }

  Array.prototype.forEach.call(form.querySelectorAll('input.rupiah'), function (input) {
    input.addEventListener('input', onRupiahInput);
    input.addEventListener('paste', onRupiahPaste);
  });

  // ------------------------------------------------------------ validation
  function validateMeta() {
    var errors = {};
    if (!val('register').trim()) errors.register = 'Nomor register wajib diisi.';
    if (!isValidDate(val('tanggal'))) errors.tanggal = 'Tanggal dokumen tidak valid.';
    if (!val('nama').trim()) errors.nama = 'Nama wajib diisi.';
    if (!/^\d{16}$/.test(val('nik').trim())) errors.nik = 'NIK harus 16 digit angka.';
    if (!val('alamat').trim()) errors.alamat = 'Alamat wajib diisi.';
    if (!/^(\+62|0)\d{8,13}$/.test(val('hp').trim())) {
      errors.hp = 'Nomor HP diawali 0 atau +62, 9–15 digit.';
    }
    return errors;
  }

  function showErrors(errors) {
    var keys = Object.keys(errors);
    keys.forEach(function (k) {
      var field = form.elements[k];
      if (!field || !field.parentNode) return;
      field.setAttribute('aria-invalid', 'true');
      field.parentNode.appendChild(el('small', { class: 'field-error' }, [errors[k]]));
    });
    errorsBox.textContent = '';
    errorsBox.appendChild(el('strong', null, ['Pratinjau tidak dibuat. Periksa ' + keys.length + ' isian:']));
    var ul = el('ul');
    keys.forEach(function (k) { ul.appendChild(el('li', null, [errors[k]])); });
    errorsBox.appendChild(ul);
    errorsBox.hidden = false;
    var first = form.elements[keys[0]];
    if (first && first.focus && !first.readOnly) first.focus();
  }

  // -------------------------------------------------------------- document
  function kvTable(rows, cls) {
    var tbody = el('tbody');
    rows.forEach(function (r) {
      tbody.appendChild(el('tr', r[2] ? { class: r[2] } : null, [
        el('th', { scope: 'row' }, [r[0]]),
        el('td', null, [r[1]])
      ]));
    });
    return el('table', { class: 'kv ' + (cls || '') }, [tbody]);
  }

  function section(title, children) {
    return el('section', { class: 'doc-section' }, [el('h2', null, [title])].concat(children));
  }

  function renderDoc(meta, res) {
    var v = res.input;
    var R = C.formatRupiah;
    docEl.textContent = '';

    // Kepala dokumen
    docEl.appendChild(el('header', { class: 'doc-head' }, [
      el('div', { class: 'doc-title' }, [
        el('div', { class: 't1' }, ['RINGKASAN INFORMASI PRODUK DAN/ATAU LAYANAN (RIPLAY)']),
        el('div', { class: 't2' }, ['VERSI PERSONAL'])
      ]),
      kvTable([
        ['Penerbit', PENERBIT + ' (nama fiktif — demo)'],
        ['Nomor register', meta.register],
        ['Tanggal dokumen', formatTanggal(meta.tanggal)]
      ], 'compact')
    ]));

    docEl.appendChild(section('Data Konsumen', [kvTable([
      ['Nama', meta.nama],
      ['NIK', meta.nik],
      ['Alamat', meta.alamat],
      ['Nomor HP', meta.hp]
    ])]));

    docEl.appendChild(section('Informasi Produk', [kvTable([
      ['Nama produk', 'KPM (Kepemilikan Mobil) — produk demo'],
      ['Mata uang', 'Rupiah (IDR)'],
      ['Metode perhitungan bunga', 'Tetap (fixed), efektif anuitas; angsuran dibayar di akhir setiap bulan']
    ])]));

    var angsuranText = R(res.angsuran);
    var rincian = [
      ['Harga kendaraan', R(v.harga)],
      ['Uang muka (DP)', R(v.dp) + (v.dpMode === 'persen'
        ? ' (' + C.formatRate(v.dpPersenUnits) + ' dari harga kendaraan)' : '')],
      ['Pokok pembiayaan', R(v.pokok)],
      ['Suku bunga efektif', C.formatRate(v.rateUnits) + ' per tahun'],
      ['Jangka waktu (tenor)', v.tenor + ' bulan'],
      ['Angsuran per bulan', angsuranText + (res.angsuranTerakhir !== res.angsuran
        ? ' (angsuran ke-' + v.tenor + ': ' + R(res.angsuranTerakhir) + ')' : ''), 'em']
    ];
    docEl.appendChild(section('Rincian Pembiayaan', [kvTable(rincian)]));

    docEl.appendChild(section('Pembayaran Pertama (Total DP)', [kvTable([
      ['Uang muka (DP)', R(v.dp)],
      ['Biaya provisi', R(v.provisi)],
      ['Biaya administrasi', R(v.administrasi)],
      ['Biaya Fidusia', R(v.fidusia)],
      ['Premi asuransi kendaraan', R(v.premi)],
      ['Total DP', R(res.totalDP), 'total']
    ])]));

    docEl.appendChild(section('Ringkasan Kewajiban', [
      kvTable([
        ['Total bunga sesuai tenor', R(res.totalBunga)],
        ['Total angsuran¹', R(res.totalAngsuran)],
        ['Total pembayaran keseluruhan²', R(res.totalKeseluruhan), 'total']
      ]),
      el('p', { class: 'foot' }, ['¹ Jumlah seluruh angsuran pada jadwal (pokok + bunga).']),
      el('p', { class: 'foot' }, ['² Total DP + total angsuran. Biaya dan premi hanya dihitung satu kali, di Total DP.'])
    ]));

    // Jadwal angsuran
    var thead = el('thead', null, [el('tr', null, [
      el('th', null, ['Ke-']), el('th', null, ['Angsuran']), el('th', null, ['Pokok']),
      el('th', null, ['Bunga']), el('th', null, ['Sisa pokok'])
    ])]);
    var tbody = el('tbody');
    res.rows.forEach(function (r) {
      tbody.appendChild(el('tr', null, [
        el('td', null, [String(r.ke)]), el('td', null, [R(r.angsuran)]), el('td', null, [R(r.pokok)]),
        el('td', null, [R(r.bunga)]), el('td', null, [R(r.sisa)])
      ]));
    });
    var tfoot = el('tfoot', null, [el('tr', null, [
      el('th', null, ['Total']), el('th', null, [R(res.totalAngsuran)]), el('th', null, [R(v.pokok)]),
      el('th', null, [R(res.totalBunga)]), el('th', null, [''])
    ])]);
    docEl.appendChild(section('Jadwal Angsuran', [el('table', { class: 'schedule' }, [thead, tbody, tfoot])]));

    docEl.appendChild(section('Catatan Penting', [el('ol', { class: 'notes' }, [
      el('li', null, ['Angsuran per bulan dihitung dengan metode efektif anuitas (bunga bulanan = suku bunga efektif per tahun ÷ 12) dan dibulatkan ke atas ke kelipatan Rp1.000. Angsuran terakhir menyesuaikan sisa pokok.']),
      el('li', null, ['Bunga setiap bulan dihitung atas sisa pokok dan dibulatkan ke rupiah terdekat.']),
      el('li', null, ['Keterlambatan pembayaran dapat dikenakan denda dan memengaruhi catatan riwayat pembiayaan Anda. Ketentuan denda mengikuti Perjanjian Pembiayaan.']),
      el('li', null, ['Apabila Anda tidak memenuhi kewajiban, kendaraan yang menjadi agunan dapat dieksekusi sesuai ketentuan yang berlaku.']),
      el('li', null, ['Anda berhak bertanya dan meminta penjelasan atas seluruh isi dokumen ini sebelum menandatangani Perjanjian Pembiayaan.']),
      el('li', null, ['Dokumen ini dihasilkan oleh aplikasi demo. Isinya bukan penawaran, bukan perjanjian, dan tidak mengikat. ' + PENERBIT + ' adalah nama fiktif.'])
    ])]));

    docEl.appendChild(el('footer', { class: 'doc-foot' }, [
      'RIPLAY Personal — ' + meta.register + ' — ' + formatTanggal(meta.tanggal) + ' — DEMO, BUKAN DOKUMEN RESMI'
    ]));

    docWrap.hidden = false;
    document.body.classList.add('has-doc');
    btnPrint.disabled = false;
    statusEl.textContent = 'Pratinjau siap. Periksa isinya, lalu klik “Cetak / Simpan PDF”. Mengubah isian apa pun akan menghapus pratinjau.';
  }

  // ---------------------------------------------------------------- events
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    clearErrors();
    clearDoc();

    var metaErrors = validateMeta();
    var calc = C.validateInput({
      harga: val('harga'), dpMode: dpMode(), dp: val('dp'), dpPersen: val('dpPersen'), bunga: val('bunga'),
      tenor: val('tenor'), provisi: val('provisi'), administrasi: val('administrasi'),
      fidusia: val('fidusia'), premi: val('premi')
    });
    var errors = Object.assign({}, metaErrors, calc.ok ? {} : calc.errors);
    if (Object.keys(errors).length) {
      showErrors(errors);
      statusEl.textContent = 'Pratinjau tidak dibuat karena ada isian yang belum valid.';
      return;
    }

    var res;
    try {
      res = C.simulate(calc.value);
    } catch (err) {
      showErrors({ pokok: err.message });
      statusEl.textContent = 'Pratinjau tidak dibuat.';
      return;
    }

    renderDoc({
      register: val('register').trim(),
      tanggal: val('tanggal'),
      nama: val('nama').trim(),
      nik: val('nik').trim(),
      alamat: val('alamat').trim(),
      hp: val('hp').trim()
    }, res);
    docWrap.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  Array.prototype.forEach.call(form.querySelectorAll('input[name="dpMode"]'), function (r) {
    r.addEventListener('change', function () { applyDpMode(); updateDerived(); });
  });
  ['harga', 'dp', 'dpPersen'].forEach(function (n) {
    form.elements[n].addEventListener('input', updateDerived);
  });

  // Setiap perubahan isian membatalkan pratinjau: tidak ada angka basi yang bisa tercetak.
  form.addEventListener('input', function () {
    if (document.body.classList.contains('has-doc')) {
      clearDoc('Isian berubah — pratinjau dihapus. Klik “Buat pratinjau” lagi.');
    }
  });
  form.addEventListener('change', function () {
    if (document.body.classList.contains('has-doc')) {
      clearDoc('Isian berubah — pratinjau dihapus. Klik “Buat pratinjau” lagi.');
    }
  });

  btnPrint.addEventListener('click', function () {
    if (!document.body.classList.contains('has-doc')) return;
    var reg = val('register').trim().replace(/[^A-Za-z0-9._-]+/g, '-').slice(0, 60);
    document.title = 'RIPLAY-Personal-' + (reg || 'demo');
    window.print();
  });
  // ---------------------------------------- bersihkan layar setelah cetak
  // Dicatat saat dialog cetak dibuka: apakah yang dicetak dokumen yang valid?
  // Ctrl+P tanpa pratinjau (yang tercetak hanya pesan penolakan) TIDAK
  // mengosongkan form, supaya isian admin yang belum selesai tidak hilang.
  var printingValidDoc = false;
  window.addEventListener('beforeprint', function () {
    printingValidDoc = document.body.classList.contains('has-doc');
  });
  window.addEventListener('afterprint', function () {
    document.title = originalTitle;
    if (!printingValidDoc) return;
    printingValidDoc = false;
    resetAll();
    showNotice('Data nasabah sudah dibersihkan dari layar.');
    window.scrollTo(0, 0);
  });

  var noticeEl = document.getElementById('notice');
  function showNotice(text) {
    noticeEl.textContent = text;
    noticeEl.hidden = false;
  }
  function hideNotice() {
    noticeEl.hidden = true;
    noticeEl.textContent = '';
  }
  // Pesan hilang begitu admin mulai mengisi dokumen berikutnya.
  form.addEventListener('input', hideNotice);
  form.addEventListener('change', hideNotice);

  btnReset.addEventListener('click', function () { hideNotice(); resetAll(); });

  // Selalu mulai kosong, termasuk saat halaman dipulihkan dari cache tombol Back.
  window.addEventListener('pageshow', resetAll);
  resetAll();
})();
