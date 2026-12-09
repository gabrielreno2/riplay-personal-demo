/*
 * calc.js — Mesin hitung simulasi RIPLAY Personal (DEMO).
 *
 * Semua perhitungan uang memakai BigInt dan pecahan eksak. Tidak ada
 * floating point di jalur hitung, sehingga pembulatan identik dengan
 * definisi matematisnya (setara ROUND / ROUNDUP Excel tanpa galat biner).
 *
 * Konvensi (lihat docs/SPESIFIKASI.md):
 *   - Bunga bulanan r = bunga efektif per tahun / 12.
 *   - Anuitas, angsuran dibayar di belakang (arrears).
 *   - Angsuran = PMT dibulatkan KE ATAS ke kelipatan Rp1.000 (aturan dummy).
 *   - Bunga per baris = sisa pokok x r, dibulatkan ke Rp1 terdekat,
 *     setengah dibulatkan menjauhi nol.
 *   - Angsuran terakhir = sisa pokok + bunga periode terakhir.
 *
 * Suku bunga disimpan sebagai bilangan bulat "rateUnits" dengan presisi
 * 0,0001% (1% = 10.000 unit). Maka r bulanan = rateUnits / 12.000.000.
 *
 * File ini dipakai oleh browser (global window.RiplayCalc) dan oleh Node
 * (module.exports) untuk test. Tanpa dependensi.
 */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.RiplayCalc = api;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ---------------------------------------------------------------------
  // Batas input (disepakati di spesifikasi)
  // ---------------------------------------------------------------------
  var RATE_SCALE = 10000n;               // unit per 1%
  var LIMITS = Object.freeze({
    rateMinUnits: 1n * RATE_SCALE,       // 1%
    rateMaxUnits: 36n * RATE_SCALE,      // 36%
    rateMaxDecimals: 4,
    tenorOptions: Object.freeze([12, 24, 36, 48, 60]),
    pokokMin: 10000000n,                 // Rp10.000.000
    pokokMax: 10000000000n,              // Rp10.000.000.000
    roundingUnit: 1000n                  // angsuran dibulatkan ke atas ke Rp1.000
  });
  // Penyebut r bulanan: 100 (persen) x 10.000 (unit) x 12 (bulan)
  var MONTHLY_DEN = 100n * RATE_SCALE * 12n; // 12.000.000

  // ---------------------------------------------------------------------
  // Helper pembulatan eksak (num/den, den > 0)
  // ---------------------------------------------------------------------
  function assertBig(x, name) {
    if (typeof x !== 'bigint') throw new TypeError(name + ' harus BigInt');
  }

  /** floor(num/den) untuk BigInt, benar juga untuk bilangan negatif. */
  function floorDiv(num, den) {
    assertBig(num, 'num'); assertBig(den, 'den');
    if (den <= 0n) throw new RangeError('den harus > 0');
    var q = num / den;                   // BigInt: dipotong menuju nol
    if ((num % den !== 0n) && (num < 0n)) q -= 1n;
    return q;
  }

  /** ceil(num/den) untuk BigInt. */
  function ceilDiv(num, den) {
    return -floorDiv(-num, den);
  }

  /**
   * Bulatkan num/den ke bilangan bulat terdekat; tepat .5 dibulatkan
   * MENJAUHI NOL (perilaku ROUND(x,0) Excel).
   */
  function roundHalfAwayFromZero(num, den) {
    assertBig(num, 'num'); assertBig(den, 'den');
    if (den <= 0n) throw new RangeError('den harus > 0');
    var sign = num < 0n ? -1n : 1n;
    var abs = num < 0n ? -num : num;
    // floor((2*abs + den) / (2*den))
    return sign * ((2n * abs + den) / (2n * den));
  }

  /**
   * Bulatkan num/den KE ATAS (menjauhi nol untuk nilai positif) ke
   * kelipatan `unit` (default Rp1.000). Setara ROUNDUP(x,-3) Excel untuk x >= 0.
   * Nilai yang persis kelipatan unit tidak berubah.
   */
  function roundUpToUnit(num, den, unit) {
    if (unit === undefined) unit = LIMITS.roundingUnit;
    assertBig(unit, 'unit');
    if (num < 0n) throw new RangeError('roundUpToUnit hanya untuk nilai >= 0');
    return ceilDiv(num, den * unit) * unit;
  }

  // ---------------------------------------------------------------------
  // Parsing input teks
  // ---------------------------------------------------------------------
  /**
   * Parse rupiah bulat. Menerima "1500000" atau "1.500.000" (titik sebagai
   * pemisah ribuan dengan pengelompokan yang benar). Menolak koma, desimal,
   * tanda minus, dan pengelompokan tidak valid (mis. "1.5").
   * Mengembalikan BigInt atau null jika tidak valid.
   */
  function parseRupiah(text) {
    if (typeof text !== 'string') return null;
    var s = text.trim().replace(/^Rp\s*/i, '');
    if (s === '') return null;
    if (/^\d+$/.test(s)) return BigInt(s);
    if (/^\d{1,3}(\.\d{3})+$/.test(s)) return BigInt(s.replace(/\./g, ''));
    return null;
  }

  /**
   * Parse suku bunga persen per tahun, mis. "16,5" atau "16.5" atau "9,1234".
   * Maksimal 4 desimal. Mengembalikan rateUnits (BigInt, 1% = 10.000)
   * atau null jika format tidak valid. Batas nilai dicek di validateInput.
   */
  function parseRatePercent(text) {
    if (typeof text !== 'string') return null;
    var s = text.trim().replace(/%$/, '').trim();
    var m = /^(\d{1,3})(?:[.,](\d{1,4}))?$/.exec(s);
    if (!m) return null;
    var whole = BigInt(m[1]);
    var frac = (m[2] || '').padEnd(4, '0');
    return whole * RATE_SCALE + BigInt(frac);
  }

  // ---------------------------------------------------------------------
  // Validasi
  // ---------------------------------------------------------------------
  /**
   * raw: { harga, dp, pokok, bunga, tenor, provisi, administrasi, fidusia, premi }
   * semua berupa string (seperti diketik admin). tenor boleh string/number.
   * Hasil: { ok: true, value: {...BigInt/Number} } atau { ok: false, errors: {field: pesan} }
   */
  function validateInput(raw) {
    var errors = {};
    var v = {};

    function rupiah(field, label) {
      var x = parseRupiah(raw[field] == null ? '' : String(raw[field]));
      if (x === null) {
        errors[field] = label + ' wajib diisi dengan rupiah bulat (contoh: 150000000 atau 150.000.000).';
      }
      v[field] = x;
    }

    rupiah('harga', 'Harga kendaraan');
    rupiah('dp', 'Uang muka (DP)');
    rupiah('pokok', 'Pokok pembiayaan');
    rupiah('provisi', 'Biaya provisi');
    rupiah('administrasi', 'Biaya administrasi');
    rupiah('fidusia', 'Biaya Fidusia');
    rupiah('premi', 'Premi asuransi');

    var rate = parseRatePercent(raw.bunga == null ? '' : String(raw.bunga));
    if (rate === null) {
      errors.bunga = 'Suku bunga wajib diisi, maksimal 4 desimal (contoh: 14,75).';
    } else if (rate < LIMITS.rateMinUnits || rate > LIMITS.rateMaxUnits) {
      errors.bunga = 'Suku bunga efektif harus antara 1% dan 36% per tahun.';
    }
    v.rateUnits = rate;

    var tenorStr = raw.tenor == null ? '' : String(raw.tenor).trim();
    var tenor = /^\d+$/.test(tenorStr) ? Number(tenorStr) : NaN;
    if (LIMITS.tenorOptions.indexOf(tenor) === -1) {
      errors.tenor = 'Tenor harus 12, 24, 36, 48, atau 60 bulan.';
    }
    v.tenor = tenor;

    if (v.harga !== null && v.harga <= 0n && !errors.harga) {
      errors.harga = 'Harga kendaraan harus lebih dari 0.';
    }
    if (v.harga !== null && v.dp !== null && !errors.dp && v.dp >= v.harga) {
      errors.dp = 'Uang muka harus lebih kecil dari harga kendaraan.';
    }
    if (v.pokok !== null && !errors.pokok) {
      if (v.pokok < LIMITS.pokokMin || v.pokok > LIMITS.pokokMax) {
        errors.pokok = 'Pokok pembiayaan harus antara Rp10.000.000 dan Rp10.000.000.000.';
      } else if (v.harga !== null && v.dp !== null && !errors.harga && !errors.dp &&
                 v.pokok !== v.harga - v.dp) {
        errors.pokok = 'Pokok pembiayaan harus sama dengan harga kendaraan dikurangi uang muka (' +
          formatRupiah(v.harga - v.dp) + ').';
      }
    }

    if (Object.keys(errors).length) return { ok: false, errors: errors };
    return { ok: true, value: v };
  }

  // ---------------------------------------------------------------------
  // Inti perhitungan
  // ---------------------------------------------------------------------
  /**
   * PMT eksak sebagai pecahan {num, den}:
   *   PMT = P * r * (1+r)^n / ((1+r)^n - 1),  r = N / D
   *       = P * N * (D+N)^n / (D * ((D+N)^n - D^n))
   */
  function exactPmt(pokok, rateUnits, n) {
    assertBig(pokok, 'pokok'); assertBig(rateUnits, 'rateUnits');
    var N = rateUnits, D = MONTHLY_DEN, nn = BigInt(n);
    if (N <= 0n) throw new RangeError('rate harus > 0');
    var qn = (D + N) ** nn;
    var dn = D ** nn;
    return { num: pokok * N * qn, den: D * (qn - dn) };
  }

  /** Angsuran reguler: PMT dibulatkan ke atas ke Rp1.000. */
  function regularInstallment(pokok, rateUnits, n) {
    var p = exactPmt(pokok, rateUnits, n);
    return roundUpToUnit(p.num, p.den, LIMITS.roundingUnit);
  }

  /** Bunga satu periode atas sisa pokok, dibulatkan ke Rp1 (half away from zero). */
  function periodInterest(sisa, rateUnits) {
    return roundHalfAwayFromZero(sisa * rateUnits, MONTHLY_DEN);
  }

  /**
   * Bangun jadwal angsuran. Melempar ScheduleError jika pengaman terpicu.
   * Hasil: { angsuran, angsuranTerakhir, rows: [{ke, angsuran, pokok, bunga, sisa}] }
   */
  function ScheduleError(message) {
    this.name = 'ScheduleError';
    this.message = message;
  }
  ScheduleError.prototype = Object.create(Error.prototype);
  ScheduleError.prototype.constructor = ScheduleError;

  function buildSchedule(pokok, rateUnits, n) {
    var A = regularInstallment(pokok, rateUnits, n);
    var rows = [];
    var sisa = pokok;
    for (var k = 1; k < n; k++) {
      var bunga = periodInterest(sisa, rateUnits);
      var porsiPokok = A - bunga;
      sisa = sisa - porsiPokok;
      if (sisa <= 0n) {
        throw new ScheduleError('Pinjaman sudah lunas sebelum periode terakhir (periode ke-' + k +
          '). Kombinasi input ini tidak dapat dicetak.');
      }
      rows.push({ ke: k, angsuran: A, pokok: porsiPokok, bunga: bunga, sisa: sisa });
    }
    var bungaAkhir = periodInterest(sisa, rateUnits);
    var last = sisa + bungaAkhir;
    rows.push({ ke: n, angsuran: last, pokok: sisa, bunga: bungaAkhir, sisa: 0n });

    // Pengaman (poin 6 spesifikasi)
    if (last <= 0n) {
      throw new ScheduleError('Angsuran terakhir tidak positif. Kombinasi input ini tidak dapat dicetak.');
    }
    if (last > A + BigInt(n)) {
      throw new ScheduleError('Angsuran terakhir melebihi angsuran reguler lebih dari toleransi Rp' + n +
        '. Kombinasi input ini tidak dapat dicetak.');
    }
    return { angsuran: A, angsuranTerakhir: last, rows: rows };
  }

  /**
   * Hitung seluruh simulasi dari input yang sudah tervalidasi
   * (output validateInput().value).
   */
  function simulate(v) {
    var sched = buildSchedule(v.pokok, v.rateUnits, v.tenor);
    var totalBunga = 0n, totalAngsuran = 0n, totalPorsiPokok = 0n;
    sched.rows.forEach(function (r) {
      totalBunga += r.bunga;
      totalAngsuran += r.angsuran;
      totalPorsiPokok += r.pokok;
    });
    var totalBiaya = v.provisi + v.administrasi + v.fidusia + v.premi;
    var totalDP = v.dp + totalBiaya;
    var result = {
      input: v,
      angsuran: sched.angsuran,
      angsuranTerakhir: sched.angsuranTerakhir,
      rows: sched.rows,
      totalBiaya: totalBiaya,
      totalDP: totalDP,
      totalBunga: totalBunga,
      totalAngsuran: totalAngsuran,
      totalKeseluruhan: totalDP + totalAngsuran
    };
    // Invarian — kalau gagal berarti bug, jangan pernah cetak.
    var akhir = sched.rows[sched.rows.length - 1].sisa;
    if (totalPorsiPokok !== v.pokok || akhir !== 0n ||
        totalAngsuran !== v.pokok + totalBunga) {
      throw new Error('Invarian perhitungan gagal. Laporkan ke pemilik aplikasi.');
    }
    return result;
  }

  // ---------------------------------------------------------------------
  // Format tampilan (id-ID), tanpa Intl agar identik di semua lingkungan
  // ---------------------------------------------------------------------
  function groupThousands(digits) {
    return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }

  function formatRupiah(x) {
    assertBig(x, 'x');
    var neg = x < 0n;
    var s = groupThousands((neg ? -x : x).toString());
    return (neg ? '-Rp' : 'Rp') + s;
  }

  /** rateUnits -> "14,75%" (desimal nol di belakang dibuang). */
  function formatRate(units) {
    assertBig(units, 'units');
    var whole = units / RATE_SCALE;
    var frac = (units % RATE_SCALE).toString().padStart(4, '0').replace(/0+$/, '');
    return whole.toString() + (frac ? ',' + frac : '') + '%';
  }

  return {
    LIMITS: LIMITS,
    MONTHLY_DEN: MONTHLY_DEN,
    floorDiv: floorDiv,
    ceilDiv: ceilDiv,
    roundHalfAwayFromZero: roundHalfAwayFromZero,
    roundUpToUnit: roundUpToUnit,
    parseRupiah: parseRupiah,
    parseRatePercent: parseRatePercent,
    validateInput: validateInput,
    exactPmt: exactPmt,
    regularInstallment: regularInstallment,
    periodInterest: periodInterest,
    buildSchedule: buildSchedule,
    ScheduleError: ScheduleError,
    simulate: simulate,
    formatRupiah: formatRupiah,
    formatRate: formatRate
  };
});
