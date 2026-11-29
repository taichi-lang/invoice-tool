/*
 * 金種表(/kinshu)の紙面を組み立てる純粋関数。画面にも DOM にも触らない。
 * kinshu.js(画面)と tests/kinshu.test.js の両方から使う。
 *
 * ここに置いた「判断」は次の4つだけ。
 *   1. 金種は 1万円札〜1円玉の10種。枚数を入れた金種だけ「枚数 × 額面」を出す(空けた欄は空けたまま)
 *   2. 枚数が1つも入っていなければ、手で書く白紙の金種表として出す(合計も照合も空欄)
 *   3. 照合はかけ算と引き算だけ: 現金売上 = 数えた現金 − 釣り銭準備金 / 過不足 = 現金売上 − レジの記録
 *   4. 0 以上の整数でない枚数・金額は計算に入れず、警告する(勝手に直さない)
 *
 * 過不足の原因や、帳簿にどう付けるかの判断はしない。入力を送信・記録する仕組みも持たない。
 *
 * ブラウザでは window.Kinshu、node では module.exports から使う。
 */
(function (root) {
  'use strict';

  /** 金種。key は入力欄の名前に使う。 */
  var DENOMS = [
    { key: 'y10000', face: 10000, label: '1万円札', kind: 'bill' },
    { key: 'y5000', face: 5000, label: '5千円札', kind: 'bill' },
    { key: 'y2000', face: 2000, label: '2千円札', kind: 'bill' },
    { key: 'y1000', face: 1000, label: '千円札', kind: 'bill' },
    { key: 'y500', face: 500, label: '500円玉', kind: 'coin' },
    { key: 'y100', face: 100, label: '100円玉', kind: 'coin' },
    { key: 'y50', face: 50, label: '50円玉', kind: 'coin' },
    { key: 'y10', face: 10, label: '10円玉', kind: 'coin' },
    { key: 'y5', face: 5, label: '5円玉', kind: 'coin' },
    { key: 'y1', face: 1, label: '1円玉', kind: 'coin' }
  ];

  /** 1枚の紙に何回分を刷るか。2 は A4 を上下に分ける。 */
  var PER = [1, 2];

  /** 枚数と金額の上限(超えたら警告して計算に入れない)。 */
  var MAX_COUNT = 99999;
  var MAX_YEN = 999999999;

  /** 文字数の目安。超えたら警告だけ出す(切り詰めない)。 */
  var LIMITS = { date: 16, register: 12, staff: 12, shop: 20 };

  function trimmed(v) { return String(v == null ? '' : v).trim(); }
  function chars(s) { return Array.from(s).length; }

  /** 全角数字・カンマ・「円」「枚」を許して読む。空なら null、読めなければ NaN。 */
  function readInt(v) {
    var s = trimmed(v)
      .replace(/[０-９]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); })
      .replace(/[,，、\s]/g, '')
      .replace(/[円枚]$/, '');
    if (s === '') return null;
    if (!/^\d+$/.test(s)) return NaN;
    return Number(s);
  }

  function valid(n, max) { return n !== null && !isNaN(n) && n <= max; }

  /** 12345 → '12,345'。負の数は '−1,200'(全角マイナスではなく U+2212)。 */
  function yen(n) {
    var sign = n < 0 ? '−' : '';
    return sign + String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  /**
   * 金種表を組み立てる。
   *
   * input: { date, register, staff, shop, y10000 … y1, float, recorded, per }
   */
  function buildSheet(input) {
    input = input || {};
    var anyCount = false;
    var total = 0;

    var rows = DENOMS.map(function (d) {
      var c = readInt(input[d.key]);
      var ok = valid(c, MAX_COUNT);
      if (ok) { anyCount = true; total += c * d.face; }
      return { key: d.key, face: d.face, label: d.label, kind: d.kind, count: ok ? c : null, amount: ok ? c * d.face : null };
    });

    var floatYen = readInt(input.float);
    var recorded = readInt(input.recorded);
    floatYen = valid(floatYen, MAX_YEN) ? floatYen : null;
    recorded = valid(recorded, MAX_YEN) ? recorded : null;

    var cash = anyCount ? total : null;
    var sales = cash !== null && floatYen !== null ? cash - floatYen : null;
    var diff = sales !== null && recorded !== null ? sales - recorded : null;

    var per = Number(input.per) === 2 ? 2 : 1;

    return {
      blank: !anyCount,
      date: trimmed(input.date),
      register: trimmed(input.register),
      staff: trimmed(input.staff),
      shop: trimmed(input.shop),
      rows: rows,
      cash: cash,
      float: floatYen,
      sales: sales,
      recorded: recorded,
      diff: diff,
      per: per
    };
  }

  /** 過不足の言い方。0 なら「過不足なし」、プラスは「多い」、マイナスは「足りない」。 */
  function diffWord(diff) {
    if (diff === null) return '';
    if (diff === 0) return '過不足なし';
    return diff > 0 ? '現金が' + yen(diff) + '円 多い' : '現金が' + yen(-diff) + '円 足りない';
  }

  /** 印刷する前に知らせること。「どの欄がおかしいか」だけを言う。 */
  function findProblems(input, built) {
    input = input || {};
    built = built || buildSheet(input);
    var out = [];

    DENOMS.forEach(function (d) {
      var c = readInt(input[d.key]);
      if (c === null) return;
      if (isNaN(c)) out.push(d.label + 'の枚数「' + trimmed(input[d.key]) + '」は数として読めません。0以上の整数で入れてください。計算には入れていません。');
      else if (c > MAX_COUNT) out.push(d.label + 'の枚数が大きすぎます(' + MAX_COUNT + '枚まで)。計算には入れていません。');
    });

    [['float', '釣り銭準備金'], ['recorded', 'レジ(売上の記録)の現金売上']].forEach(function (p) {
      var n = readInt(input[p[0]]);
      if (n === null) return;
      if (isNaN(n)) out.push(p[1] + '「' + trimmed(input[p[0]]) + '」は金額として読めません。0以上の整数(円)で入れてください。');
      else if (n > MAX_YEN) out.push(p[1] + 'が大きすぎます。計算には入れていません。');
    });

    if (built.blank && (built.float !== null || built.recorded !== null)) {
      out.push('枚数が1つも入っていないので、合計と過不足は計算していません(手で書く白紙として出ます)。');
    }

    [['date', '日付'], ['register', 'レジの名前'], ['staff', '数えた人'], ['shop', '店や事務所の名前']].forEach(function (p) {
      if (chars(built[p[0]]) > LIMITS[p[0]]) {
        out.push(p[1] + 'が' + chars(built[p[0]]) + '字あります。' + LIMITS[p[0]] + '字までにしてください。');
      }
    });
    return out;
  }

  var api = {
    DENOMS: DENOMS,
    PER: PER,
    MAX_COUNT: MAX_COUNT,
    MAX_YEN: MAX_YEN,
    LIMITS: LIMITS,
    readInt: readInt,
    yen: yen,
    diffWord: diffWord,
    buildSheet: buildSheet,
    findProblems: findProblems
  };

  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.Kinshu = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
