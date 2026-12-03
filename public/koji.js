/*
 * 工事のお知らせ(/koji)の画面制御。
 * 紙面の組み立ては koji-core.js の純粋関数が行い、ここは入力の取得と紙面の描画だけを担当する。
 * 入力内容はこの端末から出ない。下書きは localStorage にだけ置く。
 */
'use strict';

(function () {

  var KJ = window.Koji;
  var STORAGE_KEY = 'koji-draft-v1';

  var $ = function (id) { return document.getElementById(id); };

  /* 下書きの保存と読み戻しで同じ並びを使う */
  var KEYS = ['titlePreset', 'titleCustom', 'to', 'issueDate', 'name', 'place', 'startDate', 'endDate',
    'startTime', 'endTime', 'offDays', 'detail', 'owner', 'ownerContact', 'builder', 'builderContact'];

  var IDS = {
    titlePreset: 'kjTitlePreset', titleCustom: 'kjTitleCustom', to: 'kjTo', issueDate: 'kjIssueDate',
    name: 'kjName', place: 'kjPlace', startDate: 'kjStartDate', endDate: 'kjEndDate',
    startTime: 'kjStartTime', endTime: 'kjEndTime', offDays: 'kjOffDays', detail: 'kjDetail',
    owner: 'kjOwner', ownerContact: 'kjOwnerContact', builder: 'kjBuilder', builderContact: 'kjBuilderContact'
  };

  var els = {};
  KEYS.forEach(function (k) { els[k] = $(IDS[k]); });
  els.problems = $('kjProblems');
  els.sheet = $('kjSheet');
  els.btnPrint = $('kjPrint');
  els.btnClear = $('kjClear');

  var BLANK_DATE = '　　　年　　月　　日(　)';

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

  function row(table, label, value, cls) {
    var tr = el('tr', cls || null);
    tr.appendChild(el('th', null, label));
    tr.appendChild(el('td', null, value));
    table.appendChild(tr);
  }

  function sheetNode(b) {
    var paper = el('div', 'paper kj-paper');

    if (b.issueText) paper.appendChild(el('p', 'kj-issue', b.issueText));
    if (b.to) paper.appendChild(el('p', 'kj-to', b.to));
    paper.appendChild(el('p', 'kj-title', b.title));

    paper.appendChild(el('p', 'kj-lead',
      'このたび、下記のとおり工事を行います。工事のあいだは、音や車の出入りなどでご迷惑をおかけいたしますが、'
      + 'ご理解とご協力をお願い申し上げます。'));

    paper.appendChild(el('p', 'kj-ki', '記'));

    var table = el('table', 'kj-table');
    if (b.name) row(table, '工事の名前', b.name, 'kj-row-name');
    row(table, '工事の場所', b.place, 'kj-row-place');

    var period;
    if (b.single) period = b.startText;
    else period = (b.startText || BLANK_DATE) + 'から\n' + (b.endText || BLANK_DATE) + 'まで'
      + (b.days !== null ? '(' + b.days + '日間)' : '');
    row(table, b.single ? '工事の日' : '工事の期間', period, 'kj-row-period');

    if (b.hoursText) row(table, '作業の時間', b.hoursText, 'kj-row-hours');
    if (b.offDays) row(table, '作業をしない日', b.offDays, 'kj-row-off');
    if (b.detail) row(table, '工事の内容', b.detail, 'kj-row-detail');
    paper.appendChild(table);

    var sign = el('div', 'kj-sign');
    [['発注', b.owner, b.ownerContact, 'kj-owner'], ['施工', b.builder, b.builderContact, 'kj-builder']]
      .forEach(function (p) {
        if (!p[1] && !p[2]) return;
        var box = el('div', p[3]);
        box.appendChild(el('p', 'kj-sign-cap', p[0]));
        if (p[1]) box.appendChild(el('p', 'kj-sign-name', p[1]));
        if (p[2]) box.appendChild(el('p', 'kj-sign-contact', p[2]));
        sign.appendChild(box);
      });
    paper.appendChild(sign);

    paper.appendChild(el('p', 'kj-end', '以上'));
    return paper;
  }

  function render() {
    var data = input();
    var built = KJ.buildSheet(data);

    els.sheet.textContent = '';
    els.sheet.appendChild(sheetNode(built));

    var problems = KJ.findProblems(data, built);
    els.problems.textContent = '';
    els.problems.hidden = problems.length === 0;
    problems.forEach(function (msg) { els.problems.appendChild(el('li', null, msg)); });

    /* 見出しを自分で書く欄は、「自分で書く」を選んだときだけ使える */
    els.titleCustom.disabled = els.titlePreset.value !== KJ.CUSTOM;

    save();
  }

  /* ----------------------------------------------------------------- 下書き */

  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(input())); } catch (e) { /* 保存できなくても動き続ける */ }
  }

  function validPreset(v) { return v === KJ.CUSTOM || KJ.TITLES.indexOf(v) >= 0; }

  function load() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      var data = JSON.parse(raw);
      if (!data || typeof data !== 'object') return false;
      KEYS.forEach(function (k) { els[k].value = data[k] == null ? '' : String(data[k]); });
      if (!validPreset(els.titlePreset.value)) els.titlePreset.value = KJ.TITLES[0];
      return true;
    } catch (e) { return false; }
  }

  function setDefaults() {
    KEYS.forEach(function (k) { els[k].value = ''; });
    els.titlePreset.value = KJ.TITLES[0];
    els.to.value = KJ.DEFAULT_TO;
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
