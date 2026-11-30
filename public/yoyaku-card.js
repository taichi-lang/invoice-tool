/*
 * 予約カード(/yoyaku-card)の画面制御。
 * カード1枚の中身は yoyaku-card-core.js の純粋関数が組み立て、ここは入力の取得と、A4 に10枚並べる描画だけを担当する。
 * 入力内容はこの端末から出ない。下書きは localStorage にだけ置く。
 */
'use strict';

(function () {

  var YC = window.YoyakuCard;
  var STORAGE_KEY = 'yoyaku-card-draft-v1';

  var $ = function (id) { return document.getElementById(id); };

  /* 下書きの保存と読み戻しで同じ並びを使う。入力欄の id は「yc」+ 先頭を大文字にした名前 */
  var KEYS = YC.FIELDS.concat(YC.OPTIONS);
  var DEFAULTS = { rows: '2', menu: 'on', name: 'on', guides: 'on' };

  var els = {
    problems: $('ycProblems'),
    sheet: $('ycSheet'),
    btnPrint: $('ycPrint'),
    btnClear: $('ycClear')
  };
  KEYS.forEach(function (k) { els[k] = $('yc' + k.charAt(0).toUpperCase() + k.slice(1)); });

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

  function cardNode(c) {
    var card = el('div', 'yc-card');

    var head = el('div', 'yc-head');
    head.appendChild(el('p', 'yc-title', c.title));
    if (c.shop) head.appendChild(el('p', 'yc-shop', c.shop));
    card.appendChild(head);

    if (c.name) {
      var name = el('p', 'yc-name');
      name.appendChild(el('span', 'yc-line'));
      name.appendChild(el('span', 'yc-sama', '様'));
      card.appendChild(name);
    }

    var table = el('div', c.menu ? 'yc-table yc-with-menu' : 'yc-table');
    table.appendChild(el('span', 'yc-th', '日にち'));
    table.appendChild(el('span', 'yc-th', '時間'));
    if (c.menu) table.appendChild(el('span', 'yc-th', '内容'));
    c.lines.forEach(function (line) {
      table.appendChild(el('span', 'yc-td yc-date', line.date));
      table.appendChild(el('span', 'yc-td yc-time', line.time));
      if (line.menu) table.appendChild(el('span', 'yc-td yc-menu'));
    });
    card.appendChild(table);

    if (c.note || c.info.length) {
      var bottom = el('div', 'yc-bottom');
      if (c.note) bottom.appendChild(el('p', 'yc-note', c.note));
      c.info.forEach(function (line) { bottom.appendChild(el('p', 'yc-info', line)); });
      card.appendChild(bottom);
    }

    return card;
  }

  function sheetNode(c) {
    var paper = el('div', 'yc-paper' + (c.guides === 'on' ? ' yc-guides' : ''));
    for (var i = 0; i < YC.COUNT; i++) paper.appendChild(cardNode(c));
    return paper;
  }

  function render() {
    var data = input();
    var card = YC.buildCard(data);

    els.sheet.textContent = '';
    els.sheet.appendChild(sheetNode(card));

    var problems = YC.findProblems(data);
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
    if (YC.ROWS.map(String).indexOf(els.rows.value) < 0) els.rows.value = DEFAULTS.rows;
    ['menu', 'name', 'guides'].forEach(function (k) {
      if (YC.ONOFF.indexOf(els[k].value) < 0) els[k].value = DEFAULTS[k];
    });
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
