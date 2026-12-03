/*
 * 工事のお知らせ(/koji)の紙面を組み立てる純粋関数。画面にも DOM にも触らない。
 * koji.js(画面)と tests/koji.test.js の両方から使う。
 *
 * ここに置いた「判断」は次の5つだけ。
 *   1. 曜日は、入れた日付から暦のとおりに出す(祝日かどうかは見ない)
 *   2. 工事の日数は、最初の日と最後の日を両方数える(12/7〜12/20 は14日間)。休む日は引かない
 *   3. 最後の日が空、または最初の日と同じなら「1日だけの工事」として出す
 *   4. 作業の時刻は「8時30分から17時まで」の形にする(0分は書かない)
 *   5. 前後と抜けだけを知らせる(最後の日が最初の日より前 / 終わる時刻が始める時刻と同じか前 /
 *      連絡先が1つも無い)。届出や許可が要るか、何日前に配るべきかは判断しない
 *
 * 見出しは決まった言葉から選ぶか、自分で書く。あいさつの文は決まった文を出す。
 *
 * ブラウザでは window.Koji、node では module.exports から使う。
 */
(function (root) {
  'use strict';

  /** 見出しの決まった言葉。'custom' を選ぶと、自分で書いた見出しを出す。 */
  var TITLES = ['工事のお知らせ', '内装工事のお知らせ', '改装工事のお知らせ', '解体工事のお知らせ'];
  var CUSTOM = 'custom';
  var DEFAULT_TO = '近隣の皆様へ';

  var WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];
  var DAY_MS = 24 * 60 * 60 * 1000;

  /*
   * 文字数の目安。超えたら警告だけ出す(切り詰めない)。
   * 2026-12-04、A4 の PDF に出して測った(全欄を上限まで全角「国」で詰めた最悪の入力、全欄あり):
   *   A4 1枚に収まり、最下行の文字(工事会社の連絡先)は紙の下端から約36mm上。
   *   場所40字は2行、内容80字は3行に折り返す。これより長い入力は測っていない
   */
  var LIMITS = {
    title: 16, to: 20, name: 30, place: 40, offDays: 30, detail: 80,
    owner: 20, ownerContact: 40, builder: 20, builderContact: 40
  };

  var LABELS = {
    title: '見出し', to: '宛名', name: '工事の名前', place: '工事の場所', offDays: '作業をしない日',
    detail: '工事の内容', owner: '発注した側の名前', ownerContact: '発注した側の連絡先',
    builder: '工事をする会社の名前', builderContact: '工事をする会社の連絡先'
  };

  function trimmed(v) { return String(v == null ? '' : v).trim(); }
  function chars(s) { return Array.from(s).length; }

  /** 「2026-12-07」を UTC の日付として読む。暦に無い日付・読めない形は null。 */
  function parseIso(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed(iso));
    if (!m) return null;
    var y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
    var t = Date.UTC(y, mo - 1, d);
    var back = new Date(t);
    if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d) return null;
    return t;
  }

  /** 「2026年12月7日(月)」。空・不正なら空文字(勝手に今日にしない)。 */
  function formatDateWd(iso) {
    var t = parseIso(iso);
    if (t === null) return '';
    var d = new Date(t);
    return d.getUTCFullYear() + '年' + (d.getUTCMonth() + 1) + '月' + d.getUTCDate() + '日(' + WEEKDAYS[d.getUTCDay()] + ')';
  }

  /** 「08:30」を 0時からの分にする。読めない形・範囲外は null。 */
  function parseTime(v) {
    var m = /^(\d{1,2}):(\d{2})$/.exec(trimmed(v));
    if (!m) return null;
    var h = Number(m[1]), mi = Number(m[2]);
    if (h > 23 || mi > 59) return null;
    return h * 60 + mi;
  }

  /** 「8時30分」「17時」。空・不正なら空文字。 */
  function formatTime(v) {
    var t = parseTime(v);
    if (t === null) return '';
    var h = Math.floor(t / 60), mi = t % 60;
    return h + '時' + (mi ? mi + '分' : '');
  }

  /**
   * 工事のお知らせを組み立てる。
   *
   * input: { titlePreset, titleCustom, to, issueDate, name, place, startDate, endDate,
   *          startTime, endTime, offDays, detail, owner, ownerContact, builder, builderContact }
   */
  function buildSheet(input) {
    input = input || {};
    var title;
    if (input.titlePreset === CUSTOM) title = trimmed(input.titleCustom);
    else title = TITLES.indexOf(input.titlePreset) >= 0 ? input.titlePreset : TITLES[0];

    var start = parseIso(input.startDate);
    var end = parseIso(input.endDate);
    var single = start !== null && (end === null || end === start);
    var days = null;
    if (start !== null && end !== null && end >= start) days = Math.round((end - start) / DAY_MS) + 1;
    else if (single) days = 1;

    var st = formatTime(input.startTime), et = formatTime(input.endTime);
    var hoursText = '';
    if (st && et) hoursText = st + 'から' + et + 'まで';
    else if (st) hoursText = st + 'から';
    else if (et) hoursText = et + 'まで';

    return {
      title: title,
      to: trimmed(input.to),
      issueText: formatDateWd(input.issueDate).replace(/\(.\)$/, ''),
      name: trimmed(input.name),
      place: trimmed(input.place),
      startText: formatDateWd(input.startDate),
      endText: single ? '' : formatDateWd(input.endDate),
      single: single,
      days: days,
      hoursText: hoursText,
      offDays: trimmed(input.offDays),
      detail: trimmed(input.detail),
      owner: trimmed(input.owner),
      ownerContact: trimmed(input.ownerContact),
      builder: trimmed(input.builder),
      builderContact: trimmed(input.builderContact)
    };
  }

  /** 印刷する前に知らせること。「どの欄が足りないか」と前後の食い違いだけを言う。 */
  function findProblems(input, built) {
    input = input || {};
    built = built || buildSheet(input);
    var out = [];
    if (!built.title) out.push('見出しが入っていません。「自分で書く」を選んだときは、見出しを入れてください。');
    if (!built.place) out.push('工事の場所が入っていません。');
    if (!built.startText) out.push('工事の最初の日が入っていません。');
    if (!built.owner && !built.builder) out.push('発注した側か、工事をする会社の名前が入っていません。');
    if (!built.ownerContact && !built.builderContact) {
      out.push('連絡先が1つも入っていません。音や車のことで困った人が連絡できるよう、どちらかに入れてください。');
    }

    var start = parseIso(input.startDate);
    var end = parseIso(input.endDate);
    if (start !== null && end !== null && end < start) out.push('工事の最後の日が、最初の日より前になっています。');

    var st = parseTime(input.startTime), et = parseTime(input.endTime);
    if (st !== null && et !== null && et <= st) out.push('作業を終える時刻が、始める時刻と同じか、それより前になっています。');

    var issue = parseIso(input.issueDate);
    if (issue !== null && start !== null && issue > start) out.push('お知らせの日付が、工事の最初の日より後になっています。');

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
    DEFAULT_TO: DEFAULT_TO,
    LIMITS: LIMITS,
    parseIso: parseIso,
    parseTime: parseTime,
    formatDateWd: formatDateWd,
    formatTime: formatTime,
    buildSheet: buildSheet,
    findProblems: findProblems
  };

  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.Koji = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
