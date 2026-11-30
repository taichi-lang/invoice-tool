/*
 * 予約カード(/yoyaku-card)の紙面を組み立てる純粋関数。画面にも DOM にも触らない。
 * yoyaku-card.js(画面)と tests/yoyaku-card.test.js の両方から使う。
 *
 * 紙面: 91×55mm(名刺と同じ大きさ)のカードを A4 縦に 2列×5段=10枚、すき間なしで並べる。
 *       紙の端からの余白は 上下11mm・左右14mm(/meishi・/point-card と同じ値)。10枚とも同じ中身。
 *
 * ここに置いた「判断」は次の5つだけ。
 *   1. 予約を書く行は 1・2・3 行。行ごとに「月・日・曜日」と「時・分」を手書きする枠を出す
 *   2. 「内容」の列(メニュー・担当などを手書き)は つける/つけない。「お名前」の欄も つける/つけない
 *   3. 日にちや時刻は紙に印字しない。カードを渡すときにお店の人が手で書き入れる前提
 *   4. 空けた欄は紙に出さない。カード名が空なら「次回のご予約」
 *   5. 文字数の上限を超えたら知らせるだけ(切り詰めない)
 *
 * 予約の受け付け・管理・取り消しの決まり(キャンセル料など)は扱わない。
 *
 * ブラウザでは window.YoyakuCard、node では module.exports から使う。
 */
(function (root) {
  'use strict';

  /** 1枚の紙に並べる枚数と寸法(mm)。/meishi と同じ。 */
  var LAYOUT = { cols: 2, rows: 5, cardW: 91, cardH: 55, marginTop: 11, marginLeft: 14 };
  var COUNT = LAYOUT.cols * LAYOUT.rows;

  var ROWS = [1, 2, 3];
  var ONOFF = ['on', 'off'];

  /*
   * 文字数の目安。超えたら警告だけ出す(切り詰めない)。
   * カード1枚の枠は固定なので、超えると文字が枠からはみ出して切れる(ページは増えない)。
   * 値は 2026-12-01、全角で詰めた最悪の入力を A4 の PDF に出して測って決めた(日報参照)。
   */
  var LIMITS = { title: 10, shop: 16, note: 30, info1: 30, info2: 30 };

  var FIELDS = ['title', 'shop', 'note', 'info1', 'info2'];
  var OPTIONS = ['rows', 'menu', 'name', 'guides'];

  var LABELS = {
    title: 'カード名', shop: '店名', note: 'ひとこと', info1: '下の1行目', info2: '下の2行目'
  };

  var DEFAULT_TITLE = '次回のご予約';

  /* 手書きの枠に印字する文字。数字は空けておき、渡すときに書き入れる */
  var DATE_TEXT = '　　月　　日（　　）';
  var TIME_TEXT = '　　：　　〜';

  function trimmed(v) { return String(v == null ? '' : v).trim(); }
  function chars(s) { return Array.from(s).length; }
  function pick(v, list, fallback) {
    for (var i = 0; i < list.length; i++) if (String(list[i]) === String(v)) return list[i];
    return fallback;
  }

  /**
   * カード1枚ぶんの中身を組み立てる。10枚とも同じなので1枚だけ返す。
   *
   * input: { title, shop, note, info1, info2, rows, menu, name, guides }
   */
  function buildCard(input) {
    input = input || {};
    var v = {};
    FIELDS.forEach(function (k) { v[k] = trimmed(input[k]); });

    var rows = pick(input.rows, ROWS, 2);
    var menu = pick(input.menu, ONOFF, 'on') === 'on';
    var lines = [];
    for (var i = 1; i <= rows; i++) lines.push({ no: i, date: DATE_TEXT, time: TIME_TEXT, menu: menu });

    return {
      title: v.title || DEFAULT_TITLE,
      shop: v.shop,
      note: v.note,
      info: [v.info1, v.info2].filter(Boolean),
      rows: rows,
      menu: menu,
      lines: lines,
      name: pick(input.name, ONOFF, 'on') === 'on',
      guides: pick(input.guides, ONOFF, 'on')
    };
  }

  /** 印刷する前に知らせること。「どの欄が足りないか・長すぎるか」だけを言う。 */
  function findProblems(input) {
    input = input || {};
    var out = [];
    if (!trimmed(input.shop)) out.push('店名が入っていません。どの店の予約か分かりません。');
    if (!trimmed(input.info1) && !trimmed(input.info2)) {
      out.push('電話番号などの連絡先が入っていません。予約を変えたいお客様が連絡できません。');
    }
    if (!trimmed(input.info1) && trimmed(input.info2)) out.push('下の2行目だけが入っています。1行目から入れてください。');
    FIELDS.forEach(function (k) {
      var s = trimmed(input[k]);
      if (chars(s) > LIMITS[k]) {
        out.push(LABELS[k] + 'が' + chars(s) + '字あります。' + LIMITS[k] + '字を超えるとカードの枠からはみ出します。');
      }
    });
    return out;
  }

  var api = {
    LAYOUT: LAYOUT,
    COUNT: COUNT,
    ROWS: ROWS,
    ONOFF: ONOFF,
    LIMITS: LIMITS,
    FIELDS: FIELDS,
    OPTIONS: OPTIONS,
    DEFAULT_TITLE: DEFAULT_TITLE,
    DATE_TEXT: DATE_TEXT,
    TIME_TEXT: TIME_TEXT,
    buildCard: buildCard,
    findProblems: findProblems
  };

  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.YoyakuCard = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
