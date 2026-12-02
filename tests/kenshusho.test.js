/*
 * 検収書(/kenshusho)のテスト。依存パッケージなしで動かす。
 *   実行: node tests/kenshusho.test.js
 *
 * 前半は kenshusho-core.js の判断(空行・10行の上限・結果の3値・日付の前後・検収印の枠・警告)を直接確かめる。
 * 後半は kenshusho.js を小さな偽の DOM で実際に動かし、紙面・下書きの保存と「入力をすべて消す」を確かめる。
 *
 * ⚠ 印刷の見た目は、このテストでは確かめていない。A4 の PDF に出して1ページに収まるかは別に測る。
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const SK = require('../public/shukkin-core.js');
const KS = require('../public/kenshusho-core.js');

const PUBLIC = path.join(__dirname, '..', 'public');
const html = fs.readFileSync(path.join(PUBLIC, 'kenshusho.html'), 'utf8');
const view = fs.readFileSync(path.join(PUBLIC, 'kenshusho.js'), 'utf8');
const core = fs.readFileSync(path.join(PUBLIC, 'kenshusho-core.js'), 'utf8');

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log('  ok  ' + name);
}

const ROW = { name: '業務用ノートパソコン', qty: '3', unit: '台', result: '合格' };
const base = (rows, extra) => Object.assign({
  issueDate: '2026-12-03', to: '株式会社○○', honorific: '御中', from: '山田デザイン事務所', fromAddress: '', person: '',
  subject: '事務所用パソコン一式', deliveredDate: '2026-12-01', inspectedDate: '2026-12-03', refNo: 'N-2026-0456',
  note: '', stamp: 'on', rows
}, extra || {});

console.log('kenshusho.test.js');

// ── 組み立て ────────────────────────────────────────────
test('品名・数量・単位・結果がすべて空の行は数えない。番号は詰めて振る', () => {
  const b = KS.buildSheet(base([ROW, { name: '', qty: '', unit: '', result: '' }, ROW]));
  assert.strictEqual(b.rows.length, 2);
  assert.deepStrictEqual(b.rows.map((r) => r.no), [1, 2]);
});

test('結果は「合格」「不合格」「空欄」の3つだけ。知らない値は空欄にする(合格とみなさない)', () => {
  const b = KS.buildSheet(base([
    { name: 'a', result: '合格' }, { name: 'b', result: '不合格' }, { name: 'c', result: '' },
    { name: 'd', result: 'OK' }, { name: 'e' }
  ]));
  assert.deepStrictEqual(b.rows.map((r) => r.result), ['合格', '不合格', '', '', '']);
  assert.deepStrictEqual(KS.RESULTS, ['', '合格', '不合格']);
});

test('結果だけ入れた行は1行として残り、品名が無いと警告する', () => {
  const p = KS.findProblems(base([{ name: '', qty: '', unit: '', result: '合格' }]));
  assert.ok(p.includes('1行目: 品名が入っていません。'));
});

test('数量と単位は任意。入れたときは書いたとおりに出す(読み替えない・計算しない)', () => {
  const b = KS.buildSheet(base([{ name: '初期設定作業', qty: ' 1式 ', unit: '' }, { name: '見本品', qty: '', unit: '' }]));
  assert.strictEqual(b.rows[0].qty, '1式');
  assert.strictEqual(b.rows[1].qty, '');
  assert.deepStrictEqual(KS.findProblems(base([{ name: '見本品', qty: '', unit: '' }])), []);
});

test('金額・合計・税を持たない(組み立てた結果にも、コードにも無い)', () => {
  const b = KS.buildSheet(base([ROW]));
  for (const k of Object.keys(b)) assert.ok(!/amount|total|tax|price/i.test(k), k);
  assert.ok(!/parseAmount|formatNumber/.test(core), '金額の読み取りを使っている');
});

test('日付は「2026年12月3日」の形。空・不正な日付は空欄のまま(今日にしない)', () => {
  const b = KS.buildSheet(base([ROW], { inspectedDate: '2026-13-40', deliveredDate: '' }));
  assert.strictEqual(b.issueDateText, '2026年12月3日');
  assert.strictEqual(b.inspectedDateText, '');
  assert.strictEqual(b.deliveredDateText, '');
  assert.strictEqual(KS.buildSheet(base([ROW])).deliveredDateText, SK.formatDateJa('2026-12-01'));
});

test('敬称は「御中」「様」だけ。それ以外は「御中」に戻す', () => {
  assert.strictEqual(KS.buildSheet(base([ROW], { honorific: '様' })).honorific, '様');
  assert.strictEqual(KS.buildSheet(base([ROW], { honorific: '殿<b>' })).honorific, '御中');
});

test('検収印の枠は「つけない」と明示したときだけ消える。知らない値は「つける」', () => {
  assert.strictEqual(KS.buildSheet(base([ROW])).stamp, 'on');
  assert.strictEqual(KS.buildSheet(base([ROW], { stamp: 'off' })).stamp, 'off');
  assert.strictEqual(KS.buildSheet(base([ROW], { stamp: 'x' })).stamp, 'on');
});

test('11行目以降は紙面に出さず、overflow に数を残す', () => {
  const b = KS.buildSheet(base(Array.from({ length: 12 }, () => ROW)));
  assert.strictEqual(b.rows.length, KS.MAX_ROWS);
  assert.strictEqual(b.overflow, 2);
  assert.ok(KS.findProblems(base(Array.from({ length: 11 }, () => ROW))).some((m) => m.includes('11行目以降は紙面に出ていません')));
});

// ── 警告 ────────────────────────────────────────────────
test('宛先・検収した側・検収日・明細が空なら、そう言う', () => {
  const p = KS.findProblems(base([], { to: '', from: '', inspectedDate: '' }));
  assert.ok(p.some((m) => m.startsWith('宛先')));
  assert.ok(p.some((m) => m.startsWith('検収した側')));
  assert.ok(p.some((m) => m.startsWith('検収日が入っていません')));
  assert.ok(p.some((m) => m.includes('明細が1行もありません')));
});

test('納品日は任意。空でも警告しない', () => {
  assert.deepStrictEqual(KS.findProblems(base([ROW], { deliveredDate: '' })), []);
});

test('検収日が納品日より前なら知らせる(同じ日は知らせない)', () => {
  assert.ok(KS.findProblems(base([ROW], { deliveredDate: '2026-12-04' })).includes('検収日が納品日より前になっています。'));
  assert.deepStrictEqual(KS.findProblems(base([ROW], { deliveredDate: '2026-12-03' })), []);
});

test('発行日が検収日より前なら知らせる(後の日は知らせない)', () => {
  assert.ok(KS.findProblems(base([ROW], { issueDate: '2026-12-02' })).includes('発行日が検収日より前になっています。'));
  assert.deepStrictEqual(KS.findProblems(base([ROW], { issueDate: '2026-12-10' })), []);
});

test('不合格の行があっても警告しない(結果を書くのは使う人)', () => {
  assert.deepStrictEqual(KS.findProblems(base([{ name: 'x', result: '不合格' }])), []);
});

test('欠けた欄・長すぎる文字を、場所つきで言う', () => {
  const rows = [
    { name: '', qty: '10', unit: '個' },
    { name: 'あ'.repeat(KS.LIMITS.name + 1), qty: '', unit: 'あ'.repeat(KS.LIMITS.unit + 1) },
    { name: 'x', qty: '1'.repeat(KS.LIMITS.qty + 1), unit: '' }
  ];
  const p = KS.findProblems(base(rows, {
    subject: 'あ'.repeat(KS.LIMITS.subject + 1), refNo: 'あ'.repeat(KS.LIMITS.refNo + 1),
    note: 'あ'.repeat(KS.LIMITS.note + 1)
  }));
  assert.ok(p.includes('1行目: 品名が入っていません。'));
  assert.ok(p.some((m) => m.startsWith('2行目: 品名が' + (KS.LIMITS.name + 1) + '字')));
  assert.ok(p.some((m) => m.startsWith('2行目: 単位が' + (KS.LIMITS.unit + 1) + '字')));
  assert.ok(p.some((m) => m.startsWith('3行目: 数量が' + (KS.LIMITS.qty + 1) + '字')));
  assert.ok(p.some((m) => m.startsWith('件名が' + (KS.LIMITS.subject + 1) + '字')));
  assert.ok(p.some((m) => m.startsWith('注文書・納品書の番号が')));
  assert.ok(p.some((m) => m.startsWith('備考が' + (KS.LIMITS.note + 1) + '字')));
});

test('そろった入力には警告を出さない', () => {
  assert.deepStrictEqual(KS.findProblems(base([ROW])), []);
});

// ── ページ ──────────────────────────────────────────────
test('「送信しない」の表示が、ヘッダーと本文の両方に在る', () => {
  const header = html.slice(html.indexOf('<header'), html.indexOf('</header>'));
  assert.ok(header.includes('入力内容は送信されません'));
  assert.ok(html.includes('サーバーへ送信・保存されることはありません'));
});

test('<title> と <h1> が同じで、title は32文字以内、前半に「検収書」', () => {
  const title = /<title>([^<]+)<\/title>/.exec(html)[1];
  const h1 = /<h1[^>]*>([^<]+)<\/h1>/.exec(html)[1];
  assert.strictEqual(title, h1);
  assert.ok([...title].length <= 32, 'title が ' + [...title].length + ' 文字');
  assert.ok(title.startsWith('検収書'));
});

test('説明文が約束した「検収日・品名・数量・合格・不合格・検収印」が本文に在る', () => {
  const body = html.slice(html.indexOf('<article'), html.indexOf('</article>'));
  for (const w of ['検収日', '品名', '数量', '合格', '不合格', '検収印']) assert.ok(body.includes(w), w);
});

test('書き方の例は、そのまま入れても警告が出ない', () => {
  const rows = [ROW, { name: '液晶モニター 24型', qty: '3', unit: '台', result: '不合格' }, { name: '初期設定作業', qty: '1', unit: '式', result: '合格' }];
  assert.deepStrictEqual(KS.findProblems(base(rows, { note: '2行目は画面に傷があったため交換をお願いします' })), []);
  for (const r of rows) assert.ok(html.includes(r.name), r.name);
});

test('判断しないことを、入力欄のそばと本文の両方に書いている', () => {
  assert.ok(html.includes('注文どおりかは、このツールでは判断しません'));
  assert.ok(html.includes('契約上の検収が済んだことになるか'));
  assert.ok(html.includes('この紙に収入印紙が要るか'));
  assert.ok(html.includes('個別の判断は専門家にご確認ください'));
});

test('入力欄に金額を入れる場所が無い', () => {
  const editor = html.slice(html.indexOf('<section class="editor'), html.indexOf('<!-- ============ プレビュー'));
  assert.ok(!/inputmode="numeric"|金額\(円\)/.test(editor));
  assert.ok(!/金額|単価/.test(view.replace(/\/\*[\s\S]*?\*\//g, '')));
});

test('shukkin-core.js → core → 画面 の順に読む', () => {
  const a = html.indexOf('<script src="/shukkin-core.js"></script>');
  const b = html.indexOf('<script src="/kenshusho-core.js"></script>');
  const c = html.indexOf('<script src="/kenshusho.js"></script>');
  assert.ok(a >= 0 && a < b && b < c);
});

test('受領書・母屋と相互にリンクしている', () => {
  for (const f of ['juryosho.html', 'kaigyo.html']) {
    assert.ok(fs.readFileSync(path.join(PUBLIC, f), 'utf8').includes('href="/kenshusho"'), f + ' から /kenshusho へのリンクが無い');
  }
  assert.ok(html.includes('href="/juryosho"') && html.includes('href="/kaigyo"'));
});

test('sitemap に載っている', () => {
  assert.ok(fs.readFileSync(path.join(PUBLIC, 'sitemap.xml'), 'utf8').includes('<loc>https://invoice-tool-kohl.vercel.app/kenshusho</loc>'));
});

// ── kenshusho.js を偽の DOM で動かす ──────────────────
function fakeEl(tag) {
  const node = {
    tagName: String(tag || 'div').toUpperCase(), value: '', type: '', placeholder: '', className: '',
    hidden: false, disabled: false, dataset: {}, attrs: {}, children: [], parentNode: null, listeners: {},
    _text: '',
    get textContent() { return this._text; },
    set textContent(v) { this._text = v; this.children.forEach((c) => { c.parentNode = null; }); this.children = []; },
    appendChild(c) { c.parentNode = this; this.children.push(c); return c; },
    removeChild(c) { this.children = this.children.filter((x) => x !== c); c.parentNode = null; return c; },
    setAttribute(k, v) { this.attrs[k] = v; },
    addEventListener(type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); },
    querySelectorAll(sel) {
      assert.strictEqual(sel, '[data-key]');
      const out = [];
      (function walk(n) {
        n.children.forEach((c) => {
          if ('key' in c.dataset) out.push(c);
          walk(c);
        });
      })(this);
      return out;
    }
  };
  return node;
}

function runView(storage) {
  const els = {};
  const document = {
    getElementById: (id) => (els[id] = els[id] || fakeEl()),
    createElement: (tag) => fakeEl(tag)
  };
  const localStorage = {
    getItem: (k) => (k in storage ? storage[k] : null),
    setItem: (k, v) => { storage[k] = String(v); },
    removeItem: (k) => { delete storage[k]; }
  };
  const window = { Shukkin: SK, Kenshusho: KS, confirm: () => true, print() {} };
  new Function('window', 'document', 'localStorage', view)(window, document, localStorage);
  const fire = (node, type) => (node.listeners[type] || []).forEach((f) => f());
  const field = (i, key) => els.ksRows.children[i].querySelectorAll('[data-key]').find((x) => x.dataset.key === key);
  const typeRow = (i, key, v) => { const inp = field(i, key); inp.value = v; fire(inp, 'input'); };
  const type = (id, v) => { els[id].value = v; fire(els[id], 'input'); };
  const click = (id) => fire(els[id], 'click');
  const find = (node, cls) => {
    if (node.className === cls) return node;
    for (const c of node.children) { const hit = find(c, cls); if (hit) return hit; }
    return null;
  };
  return { els, type, typeRow, click, find, field };
}

test('開いた直後は明細1行。発行日だけ入り、検収日・納品日は空、敬称は「御中」、検収印の枠は「つける」、結果は空欄', () => {
  const v = runView({});
  assert.strictEqual(v.els.ksRows.children.length, 1);
  assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(v.els.ksIssueDate.value));
  assert.strictEqual(v.els.ksInspectedDate.value, '');
  assert.strictEqual(v.els.ksDeliveredDate.value, '');
  assert.strictEqual(v.els.ksHonorific.value, '御中');
  assert.strictEqual(v.els.ksStamp.value, 'on');
  const res = v.field(0, 'result');
  assert.strictEqual(res.tagName, 'SELECT');
  assert.strictEqual(res.value, '');
  assert.deepStrictEqual(res.children.map((o) => o.value), ['', '合格', '不合格']);
});

test('紙面は常に10行の枠を引き、列は No・品名・数量・単位・結果の5つ(金額の列は無い)', () => {
  const v = runView({});
  v.typeRow(0, 'name', 'ZZ品名'); v.typeRow(0, 'qty', '3'); v.typeRow(0, 'unit', '台'); v.typeRow(0, 'result', '不合格');
  v.type('ksInspectedDate', '2026-12-03'); v.type('ksDeliveredDate', '2026-12-01'); v.type('ksSubject', 'ZZ件名'); v.type('ksRefNo', 'ZZ-1');
  const paper = v.els.ksSheet.children[0];
  const table = v.find(paper, 'ks-table');
  assert.deepStrictEqual(table.children[0].children[0].children.map((th) => th.textContent), ['No', '品名', '数量', '単位', '結果']);
  const tbody = table.children[1];
  assert.strictEqual(tbody.children.length, KS.MAX_ROWS);
  assert.deepStrictEqual(tbody.children[0].children.map((td) => td.textContent), ['1', 'ZZ品名', '3', '台', '不合格']);
  assert.strictEqual(tbody.children[1].children[4].textContent, '');
  const box = v.find(paper, 'ks-box');
  assert.deepStrictEqual(box.children.map((tr) => tr.children[0].textContent), ['検収日', '納品日', '件名', '納品書等の番号']);
  assert.deepStrictEqual(box.children.map((tr) => tr.children[1].textContent), ['2026年12月3日', '2026年12月1日', 'ZZ件名', 'ZZ-1']);
  assert.strictEqual(v.find(paper, 'ks-lead').textContent, '下記のとおり、検収いたしました。');
});

test('検収印の枠は既定で紙に出て、中は空欄。「つけない」にすると枠ごと消える', () => {
  const v = runView({});
  const stamp = v.find(v.els.ksSheet.children[0], 'ks-stamp');
  assert.ok(stamp, '検収印の枠が出ていない');
  assert.deepStrictEqual(stamp.children[0].children.map((c) => c.textContent), ['検収印', '']);
  v.type('ksStamp', 'off');
  assert.strictEqual(v.find(v.els.ksSheet.children[0], 'ks-stamp'), null);
});

test('宛名は「名前　敬称」。名前が空なら敬称だけを紙に出さない', () => {
  const v = runView({});
  assert.strictEqual(v.find(v.els.ksSheet.children[0], 'ks-to-name').textContent, '');
  v.type('ksTo', 'ZZ商事');
  assert.strictEqual(v.find(v.els.ksSheet.children[0], 'ks-to-name').textContent, 'ZZ商事　御中');
});

test('10行で「行を足す」ボタンが止まる', () => {
  const v = runView({});
  for (let i = 0; i < 15; i++) v.click('ksAdd');
  assert.strictEqual(v.els.ksRows.children.length, KS.MAX_ROWS);
  assert.strictEqual(v.els.ksAdd.disabled, true);
});

test('入力は kenshusho-draft-v1 に下書きされ、開き直すと戻る(結果・検収印の枠の選択も)', () => {
  const storage = {};
  const a = runView(storage);
  a.type('ksTo', 'ZZ宛先');
  a.type('ksStamp', 'off');
  a.typeRow(0, 'name', 'ZZ明細の品名');
  a.typeRow(0, 'result', '合格');
  assert.ok(storage['kenshusho-draft-v1'].includes('ZZ明細の品名'));
  const b = runView(storage);
  assert.strictEqual(b.els.ksTo.value, 'ZZ宛先');
  assert.strictEqual(b.els.ksStamp.value, 'off');
  assert.strictEqual(b.field(0, 'name').value, 'ZZ明細の品名');
  assert.strictEqual(b.field(0, 'result').value, '合格');
});

test('下書きに知らない結果の値があっても、空欄に戻して開く', () => {
  const storage = { 'kenshusho-draft-v1': JSON.stringify({ rows: [{ name: 'x', result: '<b>OK' }] }) };
  const v = runView(storage);
  assert.strictEqual(v.field(0, 'result').value, '');
});

test('「入力をすべて消す」はこのページの下書きだけを消し、他のページの下書きは残す', () => {
  const storage = { 'juryosho-draft-v1': '{"x":1}' };
  const v = runView(storage);
  v.type('ksTo', 'ZZ');
  v.click('ksClear');
  assert.strictEqual(v.els.ksTo.value, '');
  assert.ok(!String(storage['kenshusho-draft-v1'] || '').includes('ZZ'));
  assert.strictEqual(storage['juryosho-draft-v1'], '{"x":1}');
});

console.log('kenshusho.test.js: ' + passed + ' 件すべて通過');
