/*
 * 検収書(/kenshusho)の紙面を組み立てる純粋関数。画面にも DOM にも触らない。
 * kenshusho.js(画面)と tests/kenshusho.test.js の両方から使う。
 *
 * 日付の読み取りは出金伝票(shukkin-core.js)と同じ規則を使う。
 * ブラウザでは shukkin-core.js を先に読み込み(window.Shukkin)、node では require する。
 *
 * ここに置いた「判断」は次の5つだけ。
 *   1. 明細の1行は「品名」が入って初めて1行になる(数量・単位・結果だけの行は警告する)
 *   2. 数量と単位は任意。書いたとおりに出す。「一式」「3箱」のような書き方を読み替えない
 *   3. 結果の欄は「合格」「不合格」「空欄」の3つだけ。空欄は空欄のまま出す(合格とみなさない)
 *   4. 金額の欄を持たない。この紙は「中身を確かめた」まで。お金の話は請求書・領収書の仕事
 *   5. 日付は前後だけを知らせる(検収日が納品日より前/発行日が検収日より前)。
 *      届いた物が本当に注文どおりか、検収が契約上いつ済んだことになるかは判断しない
 *
 * 検収印の枠は、つける/つけないを選べる。枠の中は常に空欄で出す(印影を刷らない)。
 *
 * ブラウザでは window.Kenshusho、node では module.exports から使う。
 */
(function (root) {
  'use strict';

  var SK = (typeof module === 'object' && module.exports)
    ? require('./shukkin-core.js')
    : root.Shukkin;

  /** A4 1枚に並べる明細の行数。紙面は常にこの行数の枠を引く。 */
  var MAX_ROWS = 10;

  var HONORIFICS = ['御中', '様'];

  /** 検収印の枠。'on' = つける(既定) / 'off' = つけない */
  var STAMPS = ['on', 'off'];

  /** 行ごとの結果。'' = 空欄(既定・手書き用) / '合格' / '不合格' */
  var RESULTS = ['', '合格', '不合格'];

  /*
   * 文字数の目安。超えたら警告だけ出す(切り詰めない)。
   * 2026-12-03、A4 の PDF に出して測った(幅 794px・print 媒体・全角「国」で詰めた最悪の入力・明細10行・
   * 結果「不合格」・備考160字・検収印の枠あり):
   *   品名32字・数量6字・単位4字・件名40字・番号40字・備考160字 → A4 1ページ、明細は全行1段、紙面からのはみ出し0。
   *   最初は品名40字・数量8字で測り、明細が2段になって2ページに割れたため、この値に下げた。
   *   これより長い入力は測っていない
   */
  var LIMITS = { name: 32, qty: 6, unit: 4, subject: 40, refNo: 40, note: 160 };

  function trimmed(v) { return String(v == null ? '' : v).trim(); }
  function chars(s) { return Array.from(s).length; }

  function isBlankRow(row) {
    row = row || {};
    return trimmed(row.name) === '' && trimmed(row.qty) === '' && trimmed(row.unit) === '' && trimmed(row.result) === '';
  }

  function normalizeResult(v) {
    var s = trimmed(v);
    return RESULTS.indexOf(s) >= 0 ? s : '';
  }

  /** ISO の日付として読めたときだけ、その文字列を返す(比べるため)。 */
  function validIso(v) {
    var s = trimmed(v);
    return SK.formatDateJa(s) === '' ? '' : s;
  }

  /**
   * 検収書を組み立てる。
   *
   * input: { issueDate, to, honorific, from, fromAddress, person, subject,
   *          deliveredDate, inspectedDate, refNo, note, stamp,
   *          rows: [{ name, qty, unit, result }] }
   */
  function buildSheet(input) {
    input = input || {};
    var src = Array.isArray(input.rows) ? input.rows.filter(function (r) { return !isBlankRow(r); }) : [];
    var overflow = Math.max(0, src.length - MAX_ROWS);

    var rows = src.slice(0, MAX_ROWS).map(function (row, i) {
      return {
        no: i + 1,
        name: trimmed(row.name),
        qty: trimmed(row.qty),
        unit: trimmed(row.unit),
        result: normalizeResult(row.result)
      };
    });

    var honorific = HONORIFICS.indexOf(input.honorific) >= 0 ? input.honorific : HONORIFICS[0];

    return {
      issueDateText: SK.formatDateJa(input.issueDate),
      deliveredDateText: SK.formatDateJa(input.deliveredDate),
      inspectedDateText: SK.formatDateJa(input.inspectedDate),
      to: trimmed(input.to),
      honorific: honorific,
      from: trimmed(input.from),
      fromAddress: trimmed(input.fromAddress),
      person: trimmed(input.person),
      subject: trimmed(input.subject),
      refNo: trimmed(input.refNo),
      note: trimmed(input.note),
      stamp: input.stamp === 'off' ? 'off' : 'on',
      rows: rows,
      overflow: overflow
    };
  }

  /** 印刷する前に知らせること。「どの欄が足りないか」だけを言う。 */
  function findProblems(input, built) {
    input = input || {};
    built = built || buildSheet(input);
    var out = [];
    if (!built.to) out.push('宛先(納品してくれた相手)の名前が入っていません。');
    if (!built.from) out.push('検収した側(あなた)の名前が入っていません。');
    if (!built.inspectedDateText) out.push('検収日が入っていません。中身を確かめ終えた日を入れてください。');

    var issue = validIso(input.issueDate);
    var delivered = validIso(input.deliveredDate);
    var inspected = validIso(input.inspectedDate);
    if (delivered && inspected && inspected < delivered) out.push('検収日が納品日より前になっています。');
    if (issue && inspected && issue < inspected) out.push('発行日が検収日より前になっています。');

    ['subject', 'refNo'].forEach(function (k) {
      var label = { subject: '件名', refNo: '注文書・納品書の番号' }[k];
      if (chars(built[k]) > LIMITS[k]) {
        out.push(label + 'が' + chars(built[k]) + '字あります。' + LIMITS[k] + '字までにしてください。');
      }
    });

    if (built.rows.length === 0) {
      out.push('明細が1行もありません。確かめた物の品名を入れてください。');
    }
    built.rows.forEach(function (row) {
      var head = row.no + '行目: ';
      if (!row.name) out.push(head + '品名が入っていません。');
      if (chars(row.name) > LIMITS.name) {
        out.push(head + '品名が' + chars(row.name) + '字あります。' + LIMITS.name + '字を超えると行が2段になり、紙からはみ出すことがあります。');
      }
      if (chars(row.qty) > LIMITS.qty) out.push(head + '数量が' + chars(row.qty) + '字あります。' + LIMITS.qty + '字までにしてください。');
      if (chars(row.unit) > LIMITS.unit) out.push(head + '単位が' + chars(row.unit) + '字あります。' + LIMITS.unit + '字までにしてください。');
    });
    if (chars(built.note) > LIMITS.note) {
      out.push('備考が' + chars(built.note) + '字あります。' + LIMITS.note + '字を超えると紙からはみ出すことがあります。');
    }
    if (built.overflow > 0) {
      out.push('1枚に書けるのは' + MAX_ROWS + '行までです。' + (MAX_ROWS + 1) + '行目以降は紙面に出ていません。2枚目は別に作ってください。');
    }
    return out;
  }

  var api = {
    MAX_ROWS: MAX_ROWS,
    HONORIFICS: HONORIFICS,
    STAMPS: STAMPS,
    RESULTS: RESULTS,
    LIMITS: LIMITS,
    isBlankRow: isBlankRow,
    buildSheet: buildSheet,
    findProblems: findProblems
  };

  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.Kenshusho = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
