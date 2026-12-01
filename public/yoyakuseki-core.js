/*
 * 予約席の札(/yoyakuseki)の紙面を組み立てる純粋関数。画面にも DOM にも触らない。
 * yoyakuseki.js(画面)と tests/yoyakuseki.test.js の両方から使う。
 *
 * 紙面: A4 縦を上下2つに分け、1枚の紙から札を2枚とる(210×148.5mm ずつ)。
 *       札1枚は真ん中(上から74.25mm)で山折りにしてテーブルに立てる。
 *       上の半分は上下を逆さに刷るので、折って立てると両側から正しい向きで読める。
 *
 * ここに置いた「判断」は次の5つだけ。
 *   1. 見出しが空なら「予約席」。英語の添え字(RESERVED)は つける/つけない
 *   2. お名前・時間は、入れればその文字を刷る。空なら「手書きの欄」が つける のときだけ下線と「様」/「　：　〜」を刷る
 *   3. 裏の面(折って向こう側になる面)は 表と同じ/白紙
 *   4. 2枚とも同じ中身。空けた欄は紙に出さない
 *   5. 文字数の上限を超えたら知らせるだけ(切り詰めない)
 *
 * 予約の受け付け・管理・席の割り当ては扱わない。
 *
 * ブラウザでは window.Yoyakuseki、node では module.exports から使う。
 */
(function (root) {
  'use strict';

  /** 1枚の紙の割り付け(mm)。札は A4 の上半分と下半分。面は札の半分 */
  var LAYOUT = { paperW: 210, paperH: 297, count: 2, cardH: 148.5, faceH: 74.25 };

  var ONOFF = ['on', 'off'];
  var BACKS = ['same', 'blank'];

  /*
   * 文字数の目安。超えたら警告だけ出す(切り詰めない)。
   * 値は 2026-12-02、全角で詰めた最悪の入力を A4 の PDF に出して測って決めた(日報参照)。
   */
  var LIMITS = { title: 6, name: 10, time: 10, shop: 16, note: 24 };

  var FIELDS = ['title', 'name', 'time', 'shop', 'note'];
  var OPTIONS = ['english', 'blank', 'back', 'guides'];

  var LABELS = { title: '見出し', name: 'お名前', time: '時間', shop: '店名', note: 'ひとこと' };

  var DEFAULT_TITLE = '予約席';
  var ENGLISH = 'RESERVED';
  var TIME_BLANK = '　　：　　〜';

  function trimmed(v) { return String(v == null ? '' : v).trim(); }
  function chars(s) { return Array.from(s).length; }
  function pick(v, list, fallback) {
    for (var i = 0; i < list.length; i++) if (String(list[i]) === String(v)) return list[i];
    return fallback;
  }

  /**
   * 札1枚ぶんの中身を組み立てる。2枚とも同じなので1枚だけ返す。
   *
   * input: { title, name, time, shop, note, english, blank, back, guides }
   * name / time は { text } (入れた文字を刷る)か { line: true } (手書きの欄)か null(出さない)
   */
  function buildCard(input) {
    input = input || {};
    var v = {};
    FIELDS.forEach(function (k) { v[k] = trimmed(input[k]); });
    var blank = pick(input.blank, ONOFF, 'on') === 'on';

    function slot(text) {
      if (text) return { text: text };
      return blank ? { line: true } : null;
    }

    return {
      title: v.title || DEFAULT_TITLE,
      english: pick(input.english, ONOFF, 'on') === 'on' ? ENGLISH : '',
      name: slot(v.name),
      time: v.time ? { text: v.time } : (blank ? { text: TIME_BLANK, line: true } : null),
      shop: v.shop,
      note: v.note,
      back: pick(input.back, BACKS, 'same'),
      guides: pick(input.guides, ONOFF, 'on')
    };
  }

  /** 印刷する前に知らせること。長すぎる欄だけを言う。 */
  function findProblems(input) {
    input = input || {};
    var out = [];
    FIELDS.forEach(function (k) {
      var s = trimmed(input[k]);
      if (chars(s) > LIMITS[k]) {
        out.push(LABELS[k] + 'が' + chars(s) + '字あります。' + LIMITS[k] + '字を超えると札の面からはみ出します。');
      }
    });
    return out;
  }

  var api = {
    LAYOUT: LAYOUT,
    ONOFF: ONOFF,
    BACKS: BACKS,
    LIMITS: LIMITS,
    FIELDS: FIELDS,
    OPTIONS: OPTIONS,
    DEFAULT_TITLE: DEFAULT_TITLE,
    ENGLISH: ENGLISH,
    TIME_BLANK: TIME_BLANK,
    buildCard: buildCard,
    findProblems: findProblems
  };

  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.Yoyakuseki = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
