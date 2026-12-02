/*
 * 検収書(/kenshusho)の画面制御。
 * 紙面の組み立ては kenshusho-core.js の純粋関数が行い、ここは入力の取得と紙面の描画だけを担当する。
 * 入力内容はこの端末から出ない。下書きは localStorage にだけ置く。
 */
'use strict';

(function () {

  var KS = window.Kenshusho;
  var STORAGE_KEY = 'kenshusho-draft-v1';

  var $ = function (id) { return document.getElementById(id); };

  var els = {
    issueDate: $('ksIssueDate'),
    to: $('ksTo'),
    honorific: $('ksHonorific'),
    from: $('ksFrom'),
    fromAddress: $('ksFromAddress'),
    person: $('ksPerson'),
    subject: $('ksSubject'),
    deliveredDate: $('ksDeliveredDate'),
    inspectedDate: $('ksInspectedDate'),
    refNo: $('ksRefNo'),
    note: $('ksNote'),
    stamp: $('ksStamp'),
    rows: $('ksRows'),
    btnAdd: $('ksAdd'),
    problems: $('ksProblems'),
    sheet: $('ksSheet'),
    btnPrint: $('ksPrint'),
    btnClear: $('ksClear')
  };

  /* 上の欄(行ではないもの)。下書きの保存と読み戻しで同じ並びを使う */
  var TOP_KEYS = ['issueDate', 'to', 'honorific', 'from', 'fromAddress', 'person', 'subject',
    'deliveredDate', 'inspectedDate', 'refNo', 'note', 'stamp'];

  var ROW_FIELDS = [
    { key: 'name', label: '品名', placeholder: '例: 業務用ノートパソコン' },
    { key: 'qty', label: '数量(任意)', placeholder: '例: 3' },
    { key: 'unit', label: '単位(任意)', placeholder: '例: 台' },
    { key: 'result', label: '結果', options: [['', '空欄(手で書く)'], ['合格', '合格'], ['不合格', '不合格']] }
  ];

  function todayIso() {
    var d = new Date();
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  /* ------------------------------------------------------------- 入力欄 */

  function addRow(values) {
    if (els.rows.children.length >= KS.MAX_ROWS) return;
    values = values || {};
    var card = el('fieldset', 'ks-row');
    ROW_FIELDS.forEach(function (f) {
      var label = el('label', null, f.label);
      var input;
      if (f.options) {
        input = document.createElement('select');
        f.options.forEach(function (o) {
          var opt = el('option', null, o[1]);
          opt.value = o[0];
          input.appendChild(opt);
        });
      } else {
        input = document.createElement('input');
        input.type = 'text';
        input.placeholder = f.placeholder;
      }
      input.dataset.key = f.key;
      var v = values[f.key] == null ? '' : String(values[f.key]);
      if (f.options && KS.RESULTS.indexOf(v) < 0) v = '';
      input.value = v;
      input.addEventListener('input', render);
      input.addEventListener('change', render);
      label.appendChild(input);
      card.appendChild(label);
    });
    var remove = el('button', 'btn-sub ks-remove', 'この行を消す');
    remove.type = 'button';
    remove.addEventListener('click', function () {
      card.parentNode.removeChild(card);
      if (els.rows.children.length === 0) addRow({});
      render();
    });
    card.appendChild(remove);
    els.rows.appendChild(card);
  }

  function readRows() {
    var out = [];
    Array.prototype.forEach.call(els.rows.children, function (card) {
      var row = {};
      Array.prototype.forEach.call(card.querySelectorAll('[data-key]'), function (inp) {
        row[inp.dataset.key] = inp.value;
      });
      out.push(row);
    });
    return out;
  }

  function input() {
    var data = {};
    TOP_KEYS.forEach(function (k) { data[k] = els[k].value; });
    data.rows = readRows();
    return data;
  }

  /* ------------------------------------------------------------- 紙面 */

  function sheetNode(b) {
    var paper = el('div', 'paper ks-paper');

    var head = el('div', 'ks-head');
    head.appendChild(el('p', 'ks-title', '検収書'));
    head.appendChild(el('p', 'ks-date', '発行日 ' + (b.issueDateText || '　　年　　月　　日')));
    paper.appendChild(head);

    var parties = el('div', 'ks-parties');
    var left = el('div', 'ks-to');
    left.appendChild(el('p', 'ks-to-name', b.to ? b.to + '　' + b.honorific : ''));
    left.appendChild(el('p', 'ks-lead', '下記のとおり、検収いたしました。'));
    parties.appendChild(left);
    var right = el('div', 'ks-from');
    right.appendChild(el('p', 'ks-from-name', b.from));
    if (b.fromAddress) right.appendChild(el('p', 'ks-from-addr', b.fromAddress));
    if (b.person) right.appendChild(el('p', 'ks-from-addr', '担当 ' + b.person));
    parties.appendChild(right);
    paper.appendChild(parties);

    var box = el('table', 'ks-box');
    [
      ['検収日', b.inspectedDateText, 'ks-box-main'],
      ['納品日', b.deliveredDateText, null],
      ['件名', b.subject, null],
      ['納品書等の番号', b.refNo, null]
    ].forEach(function (line) {
      var tr = el('tr', line[2]);
      tr.appendChild(el('th', null, line[0]));
      tr.appendChild(el('td', null, line[1]));
      box.appendChild(tr);
    });
    paper.appendChild(box);

    var table = el('table', 'ks-table');
    var thead = el('thead');
    var hr = el('tr');
    ['No', '品名', '数量', '単位', '結果'].forEach(function (h) { hr.appendChild(el('th', null, h)); });
    thead.appendChild(hr);
    table.appendChild(thead);
    var tbody = el('tbody');
    for (var i = 0; i < KS.MAX_ROWS; i++) {
      var r = b.rows[i];
      var tr = el('tr');
      tr.appendChild(el('td', 'ks-no', String(i + 1)));
      tr.appendChild(el('td', 'ks-name', r ? r.name : ''));
      tr.appendChild(el('td', 'ks-qty', r ? r.qty : ''));
      tr.appendChild(el('td', 'ks-unit', r ? r.unit : ''));
      tr.appendChild(el('td', 'ks-result', r ? r.result : ''));
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    paper.appendChild(table);

    var note = el('div', 'ks-note');
    note.appendChild(el('p', 'ks-note-cap', '備考'));
    note.appendChild(el('p', 'ks-note-body', b.note));
    paper.appendChild(note);

    /* 検収印の枠は、検収した側が手で押す場所。中身はいつも空欄で出す */
    if (b.stamp === 'on') {
      var stamp = el('table', 'ks-stamp');
      var sr = el('tr');
      sr.appendChild(el('th', null, '検収印'));
      sr.appendChild(el('td', 'ks-stamp-box', ''));
      stamp.appendChild(sr);
      paper.appendChild(stamp);
    }

    return paper;
  }

  function render() {
    var data = input();
    var built = KS.buildSheet(data);

    els.sheet.textContent = '';
    els.sheet.appendChild(sheetNode(built));

    var problems = KS.findProblems(data, built);
    els.problems.textContent = '';
    els.problems.hidden = problems.length === 0;
    problems.forEach(function (msg) { els.problems.appendChild(el('li', null, msg)); });

    els.btnAdd.disabled = els.rows.children.length >= KS.MAX_ROWS;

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
      TOP_KEYS.forEach(function (k) { els[k].value = data[k] == null ? '' : String(data[k]); });
      if (KS.HONORIFICS.indexOf(els.honorific.value) < 0) els.honorific.value = KS.HONORIFICS[0];
      if (KS.STAMPS.indexOf(els.stamp.value) < 0) els.stamp.value = KS.STAMPS[0];
      var rows = Array.isArray(data.rows) ? data.rows.slice(0, KS.MAX_ROWS) : [];
      rows.forEach(function (r) { addRow(r); });
      if (rows.length === 0) addRow({});
      return true;
    } catch (e) { return false; }
  }

  function setDefaults() {
    TOP_KEYS.forEach(function (k) { els[k].value = ''; });
    els.issueDate.value = todayIso();
    els.honorific.value = KS.HONORIFICS[0];
    els.stamp.value = KS.STAMPS[0];
    els.rows.textContent = '';
    addRow({});
  }

  function clearAll() {
    if (!window.confirm('入力した内容をすべて消します。よろしいですか。')) return;
    try { localStorage.removeItem(STORAGE_KEY); } catch (e) { /* noop */ }
    setDefaults();
    render();
  }

  /* ------------------------------------------------------------------- 起動 */

  if (!load()) setDefaults();

  TOP_KEYS.forEach(function (k) {
    els[k].addEventListener('input', render);
    els[k].addEventListener('change', render);
  });
  els.btnAdd.addEventListener('click', function () { addRow({}); render(); });
  els.btnPrint.addEventListener('click', function () { window.print(); });
  els.btnClear.addEventListener('click', clearAll);

  render();

})();
