/*
 * 予約席の札(/yoyakuseki)の画面制御。
 * 札1枚の中身は yoyakuseki-core.js の純粋関数が組み立て、ここは入力の取得と、A4 に2枚並べる描画だけを担当する。
 * 入力内容はこの端末から出ない。下書きは localStorage にだけ置く。
 */
'use strict';

(function () {

  var YS = window.Yoyakuseki;
  var STORAGE_KEY = 'yoyakuseki-draft-v1';

  var $ = function (id) { return document.getElementById(id); };

  /* 下書きの保存と読み戻しで同じ並びを使う。入力欄の id は「ys」+ 先頭を大文字にした名前 */
  var KEYS = YS.FIELDS.concat(YS.OPTIONS);
  var DEFAULTS = { english: 'on', blank: 'on', back: 'same', guides: 'on' };

  var els = {
    problems: $('ysProblems'),
    sheet: $('ysSheet'),
    btnPrint: $('ysPrint'),
    btnClear: $('ysClear')
  };
  KEYS.forEach(function (k) { els[k] = $('ys' + k.charAt(0).toUpperCase() + k.slice(1)); });

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function input() {
    var data = {};
    KEYS.forEach(function (k) { data[k] = els[k].value; });
    return data;
  }

  /* ------------------------------------------------------------- 紙面 */

  /* 札の片面。flip=true は上下逆さ(折って向こう側から読む面) */
  function faceNode(c, flip, empty) {
    var face = el('div', 'ys-face' + (flip ? ' ys-flip' : ''));
    if (empty) return face;

    face.appendChild(el('p', 'ys-title', c.title));
    if (c.english) face.appendChild(el('p', 'ys-en', c.english));

    if (c.name || c.time) {
      var row = el('div', 'ys-row');
      if (c.name) {
        var name = el('p', 'ys-name');
        if (c.name.text) name.appendChild(el('span', 'ys-name-text', c.name.text));
        else name.appendChild(el('span', 'ys-line'));
        name.appendChild(el('span', 'ys-sama', '様'));
        row.appendChild(name);
      }
      if (c.time) row.appendChild(el('p', 'ys-time', c.time.text));
      face.appendChild(row);
    }

    if (c.shop || c.note) {
      var bottom = el('div', 'ys-bottom');
      if (c.note) bottom.appendChild(el('p', 'ys-note', c.note));
      if (c.shop) bottom.appendChild(el('p', 'ys-shop', c.shop));
      face.appendChild(bottom);
    }
    return face;
  }

  function cardNode(c) {
    var card = el('div', 'ys-card');
    card.appendChild(faceNode(c, true, c.back === 'blank'));
    card.appendChild(faceNode(c, false, false));
    return card;
  }

  function sheetNode(c) {
    var paper = el('div', 'ys-paper' + (c.guides === 'on' ? ' ys-guides' : ''));
    for (var i = 0; i < YS.LAYOUT.count; i++) paper.appendChild(cardNode(c));
    return paper;
  }

  function render() {
    var data = input();
    var card = YS.buildCard(data);

    els.sheet.textContent = '';
    els.sheet.appendChild(sheetNode(card));

    var problems = YS.findProblems(data);
    els.problems.textContent = '';
    els.problems.hidden = problems.length === 0;
    problems.forEach(function (msg) { els.problems.appendChild(el('li', null, msg)); });

    save();
  }

  /* ----------------------------------------------------------------- 下書き */

  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(input())); } catch (e) { /* 保存できなくても動き続ける */ }
  }

  function setDefaults() {
    KEYS.forEach(function (k) { els[k].value = k in DEFAULTS ? DEFAULTS[k] : ''; });
  }

  /* 選択肢の値が知らないものなら既定に戻す(古い下書き・壊れた下書きで画面と紙面が食い違わない) */
  function fixOptions() {
    ['english', 'blank', 'guides'].forEach(function (k) {
      if (YS.ONOFF.indexOf(els[k].value) < 0) els[k].value = DEFAULTS[k];
    });
    if (YS.BACKS.indexOf(els.back.value) < 0) els.back.value = DEFAULTS.back;
  }

  function load() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      var data = JSON.parse(raw);
      KEYS.forEach(function (k) { els[k].value = data[k] == null ? (DEFAULTS[k] || '') : String(data[k]); });
      fixOptions();
      return true;
    } catch (e) { return false; }
  }

  function clearAll() {
    if (!window.confirm('入力した内容をすべて消します。よろしいですか。')) return;
    setDefaults();
    render();
    /* render が空の下書きを書き直すので、消すのはそのあと。キーごと残さない */
    try { localStorage.removeItem(STORAGE_KEY); } catch (e) { /* noop */ }
  }

  /* ------------------------------------------------------------------- 起動 */

  if (!load()) setDefaults();

  KEYS.forEach(function (k) {
    els[k].addEventListener('input', render);
    els[k].addEventListener('change', render);
  });
  els.btnPrint.addEventListener('click', function () { window.print(); });
  els.btnClear.addEventListener('click', clearAll);

  render();

})();
