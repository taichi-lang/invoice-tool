/*
 * 金種表(/kinshu)の画面制御。
 * 計算と紙面の組み立ては kinshu-core.js の純粋関数が行い、ここは入力の取得と紙面の描画だけを担当する。
 * 入力内容はこの端末から出ない。下書きは localStorage にだけ置く。
 */
'use strict';

(function () {

  var KS = window.Kinshu;
  var STORAGE_KEY = 'kinshu-draft-v1';

  var $ = function (id) { return document.getElementById(id); };

  /* 下書きの保存と読み戻しで同じ並びを使う。入力欄の id は「ks」+ 先頭を大文字にした名前 */
  var KEYS = ['date', 'register', 'staff', 'shop'];
  KS.DENOMS.forEach(function (d) { KEYS.push(d.key); });
  KEYS.push('float', 'recorded', 'per');

  var els = {
    problems: $('ksProblems'),
    sheet: $('ksSheet'),
    total: $('ksTotal'),
    btnPrint: $('ksPrint'),
    btnClear: $('ksClear')
  };
  KEYS.forEach(function (k) { els[k] = $('ks' + k.charAt(0).toUpperCase() + k.slice(1)); });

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

  function money(n) { return n === null ? '' : KS.yen(n); }

  /* ------------------------------------------------------------- 紙面 */

  function cell(tag, className, text, unit) {
    var c = el(tag, className);
    c.appendChild(el('span', 'ks-num', text));
    if (unit) c.appendChild(el('span', 'ks-unit', unit));
    return c;
  }

  function tableNode(b) {
    var table = el('table', 'ks-table');
    var head = el('tr', 'ks-head');
    head.appendChild(el('th', null, '金種'));
    head.appendChild(el('th', null, '枚数'));
    head.appendChild(el('th', null, '金額'));
    table.appendChild(head);

    b.rows.forEach(function (r) {
      var tr = el('tr', 'ks-row ks-' + r.kind);
      tr.appendChild(el('th', 'ks-denom', r.label));
      tr.appendChild(cell('td', 'ks-count', r.count === null ? '' : String(r.count), '枚'));
      tr.appendChild(cell('td', 'ks-amount', money(r.amount), '円'));
      table.appendChild(tr);
    });

    var sum = el('tr', 'ks-sum');
    sum.appendChild(el('th', null, '合計'));
    sum.appendChild(el('td', 'ks-count', ''));
    sum.appendChild(cell('td', 'ks-amount ks-cash', money(b.cash), '円'));
    table.appendChild(sum);
    return table;
  }

  function checkNode(b) {
    var box = el('div', 'ks-check');
    box.appendChild(el('p', 'ks-check-title', '照合'));
    var list = el('table', 'ks-check-table');
    [
      ['数えた現金(合計)', money(b.cash), 'ks-c-cash'],
      ['釣り銭準備金', money(b.float), 'ks-c-float'],
      ['現金売上(上 − 準備金)', money(b.sales), 'ks-c-sales'],
      ['レジの記録(現金売上)', money(b.recorded), 'ks-c-recorded'],
      ['過不足(現金売上 − 記録)', money(b.diff), 'ks-c-diff']
    ].forEach(function (p) {
      var tr = el('tr', null);
      tr.appendChild(el('th', null, p[0]));
      tr.appendChild(cell('td', p[2], p[1], '円'));
      list.appendChild(tr);
    });
    box.appendChild(list);
    box.appendChild(el('p', 'ks-diffword', KS.diffWord(b.diff)));

    var stamps = el('div', 'ks-stamps');
    ['数えた人', '確認した人'].forEach(function (w) {
      var s = el('div', 'ks-stamp');
      s.appendChild(el('span', 'ks-stamp-label', w));
      s.appendChild(el('span', 'ks-stamp-box'));
      stamps.appendChild(s);
    });
    box.appendChild(stamps);
    return box;
  }

  function copyNode(b) {
    var copy = el('div', 'ks-copy');
    var top = el('div', 'ks-top');
    top.appendChild(el('p', 'ks-title', '金種表'));
    if (b.shop) top.appendChild(el('p', 'ks-shop', b.shop));
    copy.appendChild(top);

    var meta = el('div', 'ks-meta');
    [['日付', b.date, 'ks-date'], ['レジ', b.register, 'ks-register'], ['数えた人', b.staff, 'ks-staff']].forEach(function (p) {
      var m = el('p', 'ks-meta-item');
      m.appendChild(el('span', 'ks-meta-label', p[0]));
      m.appendChild(el('span', 'ks-meta-value ' + p[2], p[1]));
      meta.appendChild(m);
    });
    copy.appendChild(meta);

    var body = el('div', 'ks-body');
    body.appendChild(tableNode(b));
    body.appendChild(checkNode(b));
    copy.appendChild(body);
    return copy;
  }

  function sheetNode(b) {
    var paper = el('div', 'paper ks-paper' + (b.per === 2 ? ' ks-two' : ''));
    for (var i = 0; i < b.per; i++) {
      if (i > 0) paper.appendChild(el('div', 'ks-cut'));
      paper.appendChild(copyNode(b));
    }
    return paper;
  }

  function render() {
    var data = input();
    var built = KS.buildSheet(data);

    els.sheet.textContent = '';
    els.sheet.appendChild(sheetNode(built));

    els.total.textContent = built.cash === null
      ? '枚数が入っていません(手で書く白紙として刷れます)'
      : '数えた現金 ' + KS.yen(built.cash) + '円' + (built.diff === null ? '' : ' / ' + KS.diffWord(built.diff));

    var problems = KS.findProblems(data, built);
    els.problems.textContent = '';
    els.problems.hidden = problems.length === 0;
    problems.forEach(function (msg) { els.problems.appendChild(el('li', null, msg)); });

    save();
  }

  /* ----------------------------------------------------------------- 下書き */

  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(input())); } catch (e) { /* 保存できなくても動き続ける */ }
  }

  function load() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      var data = JSON.parse(raw);
      KEYS.forEach(function (k) { els[k].value = data[k] == null ? '' : String(data[k]); });
      if (els.per.value !== '1' && els.per.value !== '2') els.per.value = '1';
      return true;
    } catch (e) { return false; }
  }

  function setDefaults() {
    KEYS.forEach(function (k) { els[k].value = ''; });
    els.per.value = '1';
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
