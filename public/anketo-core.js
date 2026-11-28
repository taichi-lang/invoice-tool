/*
 * お客様アンケート用紙(/anketo)の紙面を組み立てる純粋関数。画面にも DOM にも触らない。
 * anketo.js(画面)と tests/anketo.test.js の両方から使う。
 *
 * ここに置いた「判断」は次の4つだけ。
 *   1. 質問の文を入れた行だけを、入れた順で紙に出す(番号は紙に出た順に 1, 2, 3 … と振り直す)
 *   2. 答え方は4つ: 5段階 / はい・いいえ / 選択肢(「、」か「,」で区切る・5つまで)/ 自由に書く欄
 *   3. 選択肢が1つも無い「選択肢」の質問は、答えの欄を空けて出し、警告する(勝手に答えを足さない)
 *   4. お名前・連絡先を書いてもらう欄は作らない(個人情報を集める紙にしない)
 *
 * 集計はしない。答えを記録・送信する仕組みも持たない。紙を作るところまで。
 *
 * ブラウザでは window.Anketo、node では module.exports から使う。
 */
(function (root) {
  'use strict';

  /** 見出しの決まった言葉。'custom' を選ぶと、自分で書いた見出しを出す。 */
  var TITLES = ['お客様アンケート', 'アンケートのお願い', 'ご意見をお聞かせください'];
  var CUSTOM = 'custom';

  /** 答え方。 */
  var KINDS = ['five', 'yesno', 'choice', 'free'];
  var FIVE = ['とても満足', '満足', 'ふつう', '不満', 'とても不満'];
  var YESNO = ['はい', 'いいえ'];

  /** 質問の数と、選択肢の数の上限。 */
  var QUESTIONS = 6;
  var MAX_CHOICES = 5;

  /*
   * 文字数の目安。超えたら警告だけ出す(切り詰めない)。
   * 2026-11-29、A4 の PDF に出して測った(全角で詰めた最悪の入力):
   *   見出し14字・あいさつ60字・6問とも質問30字・答え方は自由に書く欄(いちばん背が高い)
   *   ・お礼40字・店の名前20字・連絡先40字 → A4 1枚に収まる(tests と日報に実測値)
   */
  var LIMITS = { title: 14, greeting: 60, question: 30, choice: 10, thanks: 40, shop: 20, contact: 40 };

  function trimmed(v) { return String(v == null ? '' : v).trim(); }
  function chars(s) { return Array.from(s).length; }

  /** 「駅前の看板、SNS,知人の紹介」→ ['駅前の看板', 'SNS', '知人の紹介']。空の項目は捨てる。 */
  function splitChoices(v) {
    return trimmed(v).split(/[、,，､]/).map(trimmed).filter(function (s) { return s !== ''; });
  }

  function kindOf(v) { return KINDS.indexOf(v) >= 0 ? v : 'five'; }

  /** n 問目(1始まり)の入力を読む。 */
  function readQuestion(input, n) {
    var kind = kindOf(input['kind' + n]);
    var choices = splitChoices(input['choices' + n]);
    return { n: n, text: trimmed(input['q' + n]), kind: kind, choicesRaw: trimmed(input['choices' + n]), choices: choices };
  }

  /** 紙に出す答えの欄。'free' は行の数だけを返す。 */
  function answersOf(q) {
    if (q.kind === 'five') return FIVE.slice();
    if (q.kind === 'yesno') return YESNO.slice();
    if (q.kind === 'choice') return q.choices.slice(0, MAX_CHOICES);
    return [];
  }

  /**
   * アンケート用紙を組み立てる。
   *
   * input: { titlePreset, titleCustom, greeting, q1, kind1, choices1, …(6問目まで), thanks, shop, contact }
   */
  function buildSheet(input) {
    input = input || {};
    var title;
    if (input.titlePreset === CUSTOM) title = trimmed(input.titleCustom);
    else title = TITLES.indexOf(input.titlePreset) >= 0 ? input.titlePreset : TITLES[0];

    var questions = [];
    for (var n = 1; n <= QUESTIONS; n++) {
      var q = readQuestion(input, n);
      if (!q.text) continue;
      questions.push({ no: questions.length + 1, from: n, text: q.text, kind: q.kind, answers: answersOf(q) });
    }

    return {
      title: title,
      greeting: trimmed(input.greeting),
      questions: questions,
      thanks: trimmed(input.thanks),
      shop: trimmed(input.shop),
      contact: trimmed(input.contact)
    };
  }

  /** 印刷する前に知らせること。「どの欄が足りないか」だけを言う。 */
  function findProblems(input, built) {
    input = input || {};
    built = built || buildSheet(input);
    var out = [];
    if (!built.title) out.push('見出しが入っていません。「自分で書く」を選んだときは、見出しを入れてください。');
    if (chars(built.title) > LIMITS.title) {
      out.push('見出しが' + chars(built.title) + '字あります。' + LIMITS.title + '字までにしてください。');
    }
    if (built.questions.length === 0) out.push('質問が1つも入っていません。');

    for (var n = 1; n <= QUESTIONS; n++) {
      var q = readQuestion(input, n);
      if (!q.text) {
        if (q.kind === 'choice' && q.choicesRaw) out.push(n + '問目は選択肢だけが入っています。質問の文の無い問いは紙に出ません。');
        continue;
      }
      if (chars(q.text) > LIMITS.question) {
        out.push(n + '問目の質問が' + chars(q.text) + '字あります。' + LIMITS.question + '字までにしてください。');
      }
      if (q.kind !== 'choice') continue;
      if (q.choices.length === 0) {
        out.push(n + '問目は「選択肢から選ぶ」ですが、選択肢が入っていません。「、」で区切って入れてください。');
      }
      if (q.choices.length > MAX_CHOICES) {
        out.push(n + '問目の選択肢が' + q.choices.length + 'つあります。紙には先頭の' + MAX_CHOICES + 'つだけ出ます。');
      }
      q.choices.forEach(function (c) {
        if (chars(c) > LIMITS.choice) {
          out.push(n + '問目の選択肢「' + c + '」が' + chars(c) + '字あります。' + LIMITS.choice + '字までにしてください。');
        }
      });
    }

    if (!built.shop) out.push('店や事務所の名前が入っていません。');

    ['greeting', 'thanks', 'shop', 'contact'].forEach(function (k) {
      var label = { greeting: 'あいさつ', thanks: 'お礼のひとこと', shop: '店や事務所の名前', contact: '連絡先' }[k];
      if (chars(built[k]) > LIMITS[k]) {
        out.push(label + 'が' + chars(built[k]) + '字あります。' + LIMITS[k] + '字までにしてください。');
      }
    });
    return out;
  }

  var api = {
    TITLES: TITLES,
    CUSTOM: CUSTOM,
    KINDS: KINDS,
    FIVE: FIVE,
    YESNO: YESNO,
    QUESTIONS: QUESTIONS,
    MAX_CHOICES: MAX_CHOICES,
    LIMITS: LIMITS,
    splitChoices: splitChoices,
    buildSheet: buildSheet,
    findProblems: findProblems
  };

  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.Anketo = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
