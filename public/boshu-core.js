/*
 * スタッフ募集の張り紙(/boshu)の紙面を組み立てる純粋関数。画面にも DOM にも触らない。
 * boshu.js(画面)と tests/boshu.test.js の両方から使う。
 *
 * ここに置いた「判断」は次の4つだけ。
 *   1. 見出しは決まった言葉から選ぶか、自分で書く
 *   2. 空けた欄は紙に出さない(仕事の内容・給与・店の名前・連絡先は、空なら警告する)
 *   3. 性別や年齢を限るように読める言葉が入っていたら、警告だけ出す(書き換えない・止めない)
 *   4. 文字数の目安を超えたら警告だけ出す(切り詰めない)
 *
 * 給与が最低賃金を下回っていないか、労働条件の書き方が足りているかは判断しない。
 * 給与・時間・日数は書いたとおりに出す(計算しない)。
 *
 * ブラウザでは window.Boshu、node では module.exports から使う。
 */
(function (root) {
  'use strict';

  /** 見出しの決まった言葉。'custom' を選ぶと、自分で書いた見出しを出す。 */
  var TITLES = ['スタッフ募集', 'アルバイト募集', 'パート募集', 'アルバイト・パート募集'];
  var CUSTOM = 'custom';
  /** これより長い見出しは、紙の上で字を小さくする(1行に収めるため)。 */
  var LONG_TITLE = 8;

  /*
   * 文字数の目安。超えたら警告だけ出す。
   * 2026-12-06、A4 の PDF に出して測った(全欄を上限まで全角「国」で詰めた最悪の入力)。
   * 測った結果は boshu.css の冒頭に書く。
   */
  var LIMITS = {
    title: 12, job: 40, pay: 30, hours: 40, days: 30, place: 40, perks: 40,
    message: 60, shop: 20, contact: 40, howTo: 40
  };

  var LABELS = {
    title: '見出し', job: '仕事の内容', pay: '給与', hours: '働く時間', days: '働く日数',
    place: '働く場所', perks: '待遇', message: 'ひとこと', shop: '店や事務所の名前',
    contact: '連絡先', howTo: '応募のしかた'
  };

  /* 紙の表に出す順。[キー, 表の見出し] */
  var ROWS = [
    ['job', '仕事の内容'],
    ['pay', '給与'],
    ['hours', '働く時間'],
    ['days', '働く日数'],
    ['place', '働く場所'],
    ['perks', '待遇']
  ];

  /*
   * 性別や年齢を限るように読める言葉。見つけたら警告だけ出す。
   * 「女性が活躍中」のように限っていない書き方でも出るが、確かめてもらうための警告なので止めない。
   */
  var LIMITING_WORDS = [
    /男性/, /女性/, /男子/, /女子/, /\d+\s*(歳|才)\s*(まで|以下|未満|位まで|くらいまで)/,
    /[０-９]+\s*(歳|才)\s*(まで|以下|未満)/, /若い方/, /若者/, /ウェイトレス/, /ウエイトレス/
  ];

  function trimmed(v) { return String(v == null ? '' : v).trim(); }
  function chars(s) { return Array.from(s).length; }

  /**
   * 張り紙を組み立てる。
   *
   * input: { titlePreset, titleCustom, job, pay, hours, days, place, perks, message, shop, contact, howTo }
   */
  function buildSheet(input) {
    input = input || {};
    var title;
    if (input.titlePreset === CUSTOM) title = trimmed(input.titleCustom);
    else title = TITLES.indexOf(input.titlePreset) >= 0 ? input.titlePreset : TITLES[0];

    var rows = [];
    ROWS.forEach(function (r) {
      var v = trimmed(input[r[0]]);
      if (v) rows.push({ key: r[0], label: r[1], value: v });
    });

    var out = {
      title: title,
      rows: rows,
      message: trimmed(input.message),
      shop: trimmed(input.shop),
      contact: trimmed(input.contact),
      howTo: trimmed(input.howTo)
    };
    ROWS.forEach(function (r) { out[r[0]] = trimmed(input[r[0]]); });
    return out;
  }

  /** 性別や年齢を限るように読める言葉を、見つかった順に返す(重複なし)。 */
  function findLimitingWords(built) {
    var text = [built.title, built.job, built.pay, built.hours, built.days, built.place,
      built.perks, built.message, built.howTo].join('\n');
    var hits = [];
    LIMITING_WORDS.forEach(function (re) {
      var m = re.exec(text);
      if (m && hits.indexOf(m[0]) < 0) hits.push(m[0]);
    });
    return hits;
  }

  /** 印刷する前に知らせること。足りない欄・言葉の確認・文字数だけを言う。 */
  function findProblems(input, built) {
    built = built || buildSheet(input);
    var out = [];
    if (!built.title) out.push('見出しが入っていません。「自分で書く」を選んだときは、見出しを入れてください。');
    if (!built.job) out.push('仕事の内容が入っていません。');
    if (!built.pay) out.push('給与が入っていません。');
    if (!built.shop) out.push('店や事務所の名前が入っていません。');
    if (!built.contact) out.push('連絡先が入っていません。応募したい人が、どこに連絡すればよいか分かるようにしてください。');

    var words = findLimitingWords(built);
    if (words.length) {
      out.push('性別や年齢を限るように読める言葉(' + words.join('・') + ')が入っています。'
        + '募集で性別や年齢を限ることは、法律で原則として認められていません(例外があります)。'
        + '厚生労働省や労働局の案内でご確認ください。');
    }

    Object.keys(LIMITS).forEach(function (k) {
      if (chars(built[k]) > LIMITS[k]) {
        out.push(LABELS[k] + 'が' + chars(built[k]) + '字あります。' + LIMITS[k] + '字までにしてください。');
      }
    });
    return out;
  }

  var api = {
    TITLES: TITLES,
    CUSTOM: CUSTOM,
    LONG_TITLE: LONG_TITLE,
    LIMITS: LIMITS,
    ROWS: ROWS,
    buildSheet: buildSheet,
    findLimitingWords: findLimitingWords,
    findProblems: findProblems
  };

  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.Boshu = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
