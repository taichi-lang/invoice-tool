/*
 * スタッフ募集の張り紙(/boshu)の画面制御。
 * 紙面の組み立ては boshu-core.js の純粋関数が行い、ここは入力の取得と紙面の描画だけを担当する。
 * 入力内容はこの端末から出ない。下書きは localStorage にだけ置く。
 */
'use strict';

(function () {

  var BS = window.Boshu;
  var STORAGE_KEY = 'boshu-draft-v1';

  var $ = function (id) { return document.getElementById(id); };

  /* 下書きの保存と読み戻しで同じ並びを使う */
  var KEYS = ['titlePreset', 'titleCustom', 'job', 'pay', 'hours', 'days', 'place', 'perks',
    'message', 'shop', 'contact', 'howTo'];

  var IDS = {
    titlePreset: 'bsTitlePreset', titleCustom: 'bsTitleCustom', job: 'bsJob', pay: 'bsPay',
    hours: 'bsHours', days: 'bsDays', place: 'bsPlace', perks: 'bsPerks', message: 'bsMessage',
    shop: 'bsShop', contact: 'bsContact', howTo: 'bsHowTo'
  };

  var els = {};
  KEYS.forEach(function (k) { els[k] = $(IDS[k]); });
  els.problems = $('bsProblems');
  els.sheet = $('bsSheet');
  els.btnPrint = $('bsPrint');
  els.btnClear = $('bsClear');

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

  function sheetNode(b) {
    var paper = el('div', 'paper bs-paper');

    /* 長い見出しは字を小さくして1行に収める(boshu.css の .bs-title-long) */
    paper.appendChild(el('p', Array.from(b.title).length > BS.LONG_TITLE ? 'bs-title bs-title-long' : 'bs-title', b.title));
    if (b.message) paper.appendChild(el('p', 'bs-message', b.message));

    if (b.rows.length) {
      var table = el('table', 'bs-table');
      b.rows.forEach(function (r) {
        var tr = el('tr', 'bs-row-' + r.key);
        tr.appendChild(el('th', null, r.label));
        tr.appendChild(el('td', null, r.value));
        table.appendChild(tr);
      });
      paper.appendChild(table);
    }

    var foot = el('div', 'bs-foot');
    if (b.howTo) foot.appendChild(el('p', 'bs-howto', b.howTo));
    if (b.shop) foot.appendChild(el('p', 'bs-shop', b.shop));
    if (b.contact) foot.appendChild(el('p', 'bs-contact', b.contact));
    paper.appendChild(foot);
    return paper;
  }

  function render() {
    var data = input();
    var built = BS.buildSheet(data);

    els.sheet.textContent = '';
    els.sheet.appendChild(sheetNode(built));

    var problems = BS.findProblems(data, built);
    els.problems.textContent = '';
    els.problems.hidden = problems.length === 0;
    problems.forEach(function (msg) { els.problems.appendChild(el('li', null, msg)); });

    /* 見出しを自分で書く欄は、「自分で書く」を選んだときだけ使える */
    els.titleCustom.disabled = els.titlePreset.value !== BS.CUSTOM;

    save();
  }

  /* ----------------------------------------------------------------- 下書き */

  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(input())); } catch (e) { /* 保存できなくても動き続ける */ }
  }

  function validPreset(v) { return v === BS.CUSTOM || BS.TITLES.indexOf(v) >= 0; }

  function load() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      var data = JSON.parse(raw);
      if (!data || typeof data !== 'object') return false;
      KEYS.forEach(function (k) { els[k].value = data[k] == null ? '' : String(data[k]); });
      if (!validPreset(els.titlePreset.value)) els.titlePreset.value = BS.TITLES[0];
      return true;
    } catch (e) { return false; }
  }

  function setDefaults() {
    KEYS.forEach(function (k) { els[k].value = ''; });
    els.titlePreset.value = BS.TITLES[0];
  }

  function clearAll() {
    if (!window.confirm('入力した内容をすべて消します。よろしいですか。')) return;
    try { localStorage.removeItem(STORAGE_KEY); } catch (e) { /* noop */ }
    setDefaults();
    render();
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
