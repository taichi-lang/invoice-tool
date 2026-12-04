/*
 * 開店祝いのお礼状(/oreijo)の画面制御。
 * 文面の組み立ては oreijo-core.js の純粋関数が行い、ここは入力の取得と紙面の描画だけを担当する。
 * 入力内容はこの端末から出ない。下書きは localStorage にだけ置く。
 */
'use strict';

(function () {

  var O = window.Oreijo;
  var STORAGE_KEY = 'oreijo-draft-v1';

  var $ = function (id) { return document.getElementById(id); };

  var els = {
    event: $('orEvent'),
    shopName: $('orShopName'),
    gift: $('orGift'),
    giftCustom: $('orGiftCustom'),
    returnGift: $('orReturnGift'),
    recipient: $('orRecipient'),
    letterDate: $('orLetterDate'),
    title: $('orTitle'),
    name: $('orName'),
    zip: $('orZip'),
    address: $('orAddress'),
    tel: $('orTel'),
    punctuation: $('orPunctuation'),
    kanji: $('orKanji'),
    customRow: $('orCustomRow'),
    problems: $('orProblems'),
    sheet: $('orSheet'),
    btnPrint: $('orPrint'),
    btnClear: $('orClear')
  };

  var FIELDS = [
    'event', 'shopName', 'gift', 'giftCustom', 'returnGift', 'recipient', 'letterDate',
    'title', 'name', 'zip', 'address', 'tel', 'punctuation', 'kanji'
  ];

  function today() {
    var d = new Date();
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  function defaults() {
    return {
      event: 'shop', gift: 'flower', returnGift: false, letterDate: today(),
      title: '店主', punctuation: false, kanji: true
    };
  }

  function value(key) {
    var el = els[key];
    return el.type === 'checkbox' ? el.checked : el.value;
  }

  function setValue(key, v) {
    var el = els[key];
    if (el.type === 'checkbox') el.checked = !!v;
    else el.value = v == null ? '' : String(v);
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function readInput() {
    var input = {};
    FIELDS.forEach(function (key) { input[key] = value(key); });
    return input;
  }

  function render() {
    var input = readInput();
    var letter = O.buildLetter(input);

    els.customRow.hidden = input.gift !== 'custom';

    var sheet = els.sheet;
    sheet.textContent = '';

    var text = el('div', 'or-text');
    letter.body.forEach(function (para) { text.appendChild(el('p', 'or-para', para)); });
    text.appendChild(el('p', 'or-closing', letter.closing));
    if (letter.date) text.appendChild(el('p', 'or-date', letter.date));

    var sign = el('div', 'or-sign');
    letter.address.forEach(function (line, i) {
      var head = i === 0 && letter.zip ? '〒' + letter.zip + '　' : '';
      sign.appendChild(el('p', 'or-addr', head + line));
    });
    if (letter.tel) sign.appendChild(el('p', 'or-contact', letter.tel));
    if (letter.shopName) sign.appendChild(el('p', 'or-shop', letter.shopName));
    if (letter.representative) sign.appendChild(el('p', 'or-name', letter.representative));
    text.appendChild(sign);

    if (letter.recipient) text.appendChild(el('p', 'or-recipient', letter.recipient));

    sheet.appendChild(text);

    var problems = O.findProblems(letter, input);
    if (!fit(text)) problems.push('文面がはがきに収まりません(店名・住所などを短くしてください)');
    els.problems.hidden = problems.length === 0;
    els.problems.textContent = problems.length ? 'まだ空の欄・読めない欄があります: ' + problems.join('・') : '';

    save();
  }

  /*
   * 縦書きの文面は左へ伸びる。はがきの幅に収まらなければ、文字を5%ずつ小さくする(下限 75%)。
   * それでも収まらなければ false を返し、警告に回す。はみ出した列は紙の外に出て刷られない。
   */
  function fit(text) {
    for (var scale = 1; scale >= 0.75 - 1e-9; scale -= 0.05) {
      text.style.setProperty('--or-scale', scale.toFixed(2));
      if (text.scrollWidth <= text.clientWidth + 1) return true;
    }
    return false;
  }

  /* ----------------------------------------------------------------- 下書き */

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(readInput()));
    } catch (e) { /* 保存できない設定でも、ツールとしては動き続ける */ }
  }

  function load() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      var data = JSON.parse(raw);
      FIELDS.forEach(function (key) {
        if (Object.prototype.hasOwnProperty.call(data, key)) setValue(key, data[key]);
      });
      return true;
    } catch (e) { return false; }
  }

  function applyDefaults() {
    var d = defaults();
    FIELDS.forEach(function (key) {
      setValue(key, Object.prototype.hasOwnProperty.call(d, key) ? d[key] : '');
    });
  }

  function clearAll() {
    if (!window.confirm('入力した内容をすべて消します。よろしいですか。')) return;
    try { localStorage.removeItem(STORAGE_KEY); } catch (e) { /* noop */ }
    applyDefaults();
    render();
  }

  /* ------------------------------------------------------------------- 起動 */

  if (!load()) applyDefaults();

  FIELDS.forEach(function (key) {
    els[key].addEventListener('input', render);
    els[key].addEventListener('change', render);
  });
  els.btnPrint.addEventListener('click', function () { window.print(); });
  els.btnClear.addEventListener('click', clearAll);

  render();

})();
