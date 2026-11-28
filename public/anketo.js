/*
 * お客様アンケート用紙(/anketo)の画面制御。
 * 紙面の組み立ては anketo-core.js の純粋関数が行い、ここは入力の取得と紙面の描画だけを担当する。
 * 入力内容はこの端末から出ない。下書きは localStorage にだけ置く。
 */
'use strict';

(function () {

  var AK = window.Anketo;
  var STORAGE_KEY = 'anketo-draft-v1';

  var $ = function (id) { return document.getElementById(id); };

  /* 下書きの保存と読み戻しで同じ並びを使う。入力欄の id は「ak」+ 先頭を大文字にした名前 */
  var KEYS = ['titlePreset', 'titleCustom', 'greeting'];
  for (var n = 1; n <= AK.QUESTIONS; n++) KEYS.push('q' + n, 'kind' + n, 'choices' + n);
  KEYS.push('thanks', 'shop', 'contact');

  var els = {
    problems: $('akProblems'),
    sheet: $('akSheet'),
    btnPrint: $('akPrint'),
    btnClear: $('akClear')
  };
  KEYS.forEach(function (k) { els[k] = $('ak' + k.charAt(0).toUpperCase() + k.slice(1)); });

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

  function questionNode(q) {
    var box = el('div', 'ak-q');
    var head = el('p', 'ak-qtext');
    head.appendChild(el('span', 'ak-qno', 'Q' + q.no + '.'));
    head.appendChild(el('span', 'ak-qbody', q.text));
    box.appendChild(head);

    if (q.kind === 'free') {
      var lines = el('div', 'ak-free');
      for (var i = 0; i < 3; i++) lines.appendChild(el('span', 'ak-line'));
      box.appendChild(lines);
    } else {
      var opts = el('p', 'ak-opts');
      q.answers.forEach(function (a) {
        var opt = el('span', 'ak-opt');
        opt.appendChild(el('span', 'ak-box'));
        opt.appendChild(el('span', 'ak-label', a));
        opts.appendChild(opt);
      });
      box.appendChild(opts);
    }
    return box;
  }

  function sheetNode(b) {
    var paper = el('div', 'paper ak-paper');
    paper.appendChild(el('p', 'ak-title', b.title));
    if (b.greeting) paper.appendChild(el('p', 'ak-greeting', b.greeting));

    if (b.questions.length > 0) {
      var list = el('div', 'ak-list');
      b.questions.forEach(function (q) { list.appendChild(questionNode(q)); });
      paper.appendChild(list);
    }

    if (b.thanks) paper.appendChild(el('p', 'ak-thanks', b.thanks));

    var sign = el('div', 'ak-sign');
    sign.appendChild(el('p', 'ak-shop', b.shop));
    if (b.contact) sign.appendChild(el('p', 'ak-contact', b.contact));
    paper.appendChild(sign);
    return paper;
  }

  function render() {
    var data = input();
    var built = AK.buildSheet(data);

    els.sheet.textContent = '';
    els.sheet.appendChild(sheetNode(built));

    var problems = AK.findProblems(data, built);
    els.problems.textContent = '';
    els.problems.hidden = problems.length === 0;
    problems.forEach(function (msg) { els.problems.appendChild(el('li', null, msg)); });

    /* 見出しを自分で書く欄は「自分で書く」のときだけ、選択肢の欄は「選択肢から選ぶ」のときだけ使える */
    els.titleCustom.disabled = els.titlePreset.value !== AK.CUSTOM;
    for (var n = 1; n <= AK.QUESTIONS; n++) els['choices' + n].disabled = els['kind' + n].value !== 'choice';

    save();
  }

  /* ----------------------------------------------------------------- 下書き */

  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(input())); } catch (e) { /* 保存できなくても動き続ける */ }
  }

  function validPreset(v) { return v === AK.CUSTOM || AK.TITLES.indexOf(v) >= 0; }

  function load() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      var data = JSON.parse(raw);
      KEYS.forEach(function (k) { els[k].value = data[k] == null ? '' : String(data[k]); });
      if (!validPreset(els.titlePreset.value)) els.titlePreset.value = AK.TITLES[0];
      for (var n = 1; n <= AK.QUESTIONS; n++) {
        if (AK.KINDS.indexOf(els['kind' + n].value) < 0) els['kind' + n].value = 'five';
      }
      return true;
    } catch (e) { return false; }
  }

  function setDefaults() {
    KEYS.forEach(function (k) { els[k].value = ''; });
    els.titlePreset.value = AK.TITLES[0];
    for (var n = 1; n <= AK.QUESTIONS; n++) els['kind' + n].value = 'five';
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
