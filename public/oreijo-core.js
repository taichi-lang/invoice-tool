/*
 * 開店祝いのお礼状(/oreijo)の文面の組み立て。画面にも DOM にも触らない純粋関数だけを置く。
 *
 * 和暦・漢数字・時候の挨拶・郵便番号は、開業挨拶状(aisatsujo-core.js)と同じ規則で書く。
 * 同じ月に挨拶状とお礼状を出す人が、2枚で違う季語や数字の書き方を刷らないよう、関数ごと借りる。
 *
 * ブラウザでは window.Oreijo(先に aisatsujo-core.js を読み込む)、node では module.exports から使う。
 */
(function (root) {
  'use strict';

  var AS = (typeof module === 'object' && module.exports)
    ? require('./aisatsujo-core.js')
    : root.Aisatsujo;

  var HYPHENS = /[-‐‑‒–—―−－ｰ]/g;

  /*
   * いただいたもの。本文の「〇〇を賜り」の〇〇に入る。
   * お金は「お祝い」とだけ書き、金額や「お金」という語は紙面に出さない(お礼状でよく使われる言い方に合わせる)。
   */
  var GIFTS = {
    flower: 'お祝いのお花',
    gift: 'お祝いの品',
    money: '過分なお祝い'
  };

  /* 開店(お店)と開業(事務所・教室など)で、本文の語を切り替える。 */
  var EVENTS = { shop: '開店', office: '開業' };

  function str(s) { return String(s == null ? '' : s).trim(); }

  function toHalfDigits(s) {
    return String(s == null ? '' : s).replace(/[０-９]/g, function (c) {
      return String.fromCharCode(c.charCodeAt(0) - 0xFEE0);
    });
  }

  function giftText(i) {
    if (i.gift === 'custom') return str(i.giftCustom);
    return GIFTS[i.gift] || GIFTS.flower;
  }

  /**
   * 文面を組み立てる。
   * 句読点は開業挨拶状と同じく、既定で打たない(区切りは字間の空白)。punctuation: true で「、」「。」を入れる。
   */
  function buildLetter(input) {
    var i = input || {};
    var punct = i.punctuation === true;
    var num = i.kanji !== false ? AS.toVerticalNumerals : function (s) { return toHalfDigits(s).replace(HYPHENS, 'ー'); };

    var event = EVENTS[i.event] || EVENTS.shop;
    var shopName = str(i.shopName);
    var gift = giftText(i);
    var season = AS.seasonFor(i.letterDate);

    var join = function (clauses) {
      var cs = clauses.filter(function (c) { return c; });
      return punct ? cs.join('、') + '。' : cs.join('　');
    };

    var body = [];

    body.push(join([
      '拝啓　' + (season || '〇〇') + 'の候',
      'ますますご清祥のこととお慶び申し上げます'
    ]));
    body.push(join([
      'さて　このたびの' + (shopName || '〇〇') + 'の' + event + 'に際しましては',
      (gift || '〇〇') + 'を賜り',
      '誠にありがとうございました'
    ]));
    body.push(join([
      'おかげさまで　無事に' + event + 'の日を迎えることができました',
      '温かいお心遣いに　心より御礼申し上げます'
    ]));
    body.push(join([
      '今後は皆様のご期待に添えるよう',
      '誠心誠意努めてまいる所存でございます'
    ]));
    body.push(join([
      'なにとぞ変わらぬご指導ご鞭撻を賜りますよう',
      'よろしくお願い申し上げます'
    ]));
    if (i.returnGift === true) {
      body.push(join([
        'なお　ささやかではございますが　記念の品をお送りいたしました',
        'ご笑納いただければ幸いです'
      ]));
    }
    body.push(join(['まずは略儀ながら書中をもちましてお礼申し上げます']));

    var zip = AS.formatZip(i.zip);
    var addressLines = String(i.address == null ? '' : i.address).split('\n')
      .map(function (l) { return l.trim(); })
      .filter(function (l) { return l !== ''; })
      .map(num);
    var tel = str(i.tel);
    var recipient = str(i.recipient);

    return {
      event: event,
      body: body,
      closing: '敬具',
      date: AS.formatLetterMonth(i.letterDate),
      shopName: shopName,
      representative: [str(i.title), str(i.name)].filter(function (s) { return s; }).join('　'),
      zip: zip,
      zipRaw: str(i.zip),
      address: addressLines,
      tel: tel ? '電話　' + num(tel) : '',
      recipient: recipient ? recipient + '　様' : '',
      gift: gift,
      season: season
    };
  }

  /** 紙に出す前に知らせるべき空欄と誤り。 */
  function findProblems(letter, input) {
    var i = input || {};
    var out = [];
    if (!letter.shopName) out.push('屋号・店名');
    if (!letter.gift) out.push('いただいたもの');
    if (!letter.date) out.push(str(i.letterDate) ? '差出日(令和の日付として読めません)' : '差出日');
    if (!letter.representative) out.push('差出人の氏名');
    if (!letter.address.length) out.push('住所');
    if (letter.zipRaw && !letter.zip) out.push('郵便番号(7桁で読めません)');
    if (/様\s*$/.test(str(i.recipient))) out.push('宛名(「様」は自動でつきます。二重になります)');
    return out;
  }

  var api = {
    GIFTS: GIFTS,
    EVENTS: EVENTS,
    buildLetter: buildLetter,
    findProblems: findProblems
  };

  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Oreijo = api;
})(this);
