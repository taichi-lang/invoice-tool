/*
 * 金種表(/kinshu)のテスト。依存パッケージなしで動かす。
 *   実行: node tests/kinshu.test.js
 *
 * 前半は kinshu-core.js の判断(枚数の読み方・合計・照合・警告)を直接確かめる。
 * 後半は kinshu.js を小さな偽の DOM で実際に動かし、紙面・下書きの保存・「入力をすべて消す」を確かめる。
 *
 * ⚠ 印刷の見た目は、このテストでは確かめていない。A4 の PDF に出して1ページに収まるかは別に測る。
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const KS = require('../public/kinshu-core.js');

const PUBLIC = path.join(__dirname, '..', 'public');
const html = fs.readFileSync(path.join(PUBLIC, 'kinshu.html'), 'utf8');
const view = fs.readFileSync(path.join(PUBLIC, 'kinshu.js'), 'utf8');
const core = fs.readFileSync(path.join(PUBLIC, 'kinshu-core.js'), 'utf8');

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log('  ok  ' + name);
}

/* ページの記入例と同じ数(合計 114,320円・準備金 30,000円・記録 84,320円) */
const EXAMPLE = { y10000: '5', y5000: '3', y1000: '28', y500: '22', y100: '81', y50: '20', y10: '98', y5: '20', y1: '140' };

console.log('kinshu.test.js');

// ── 読み方と計算 ────────────────────────────────────────
test('金種は 1万円札〜1円玉の10種で、額の大きい順', () => {
  assert.deepStrictEqual(KS.DENOMS.map((d) => d.face), [10000, 5000, 2000, 1000, 500, 100, 50, 10, 5, 1]);
});

test('枚数は全角数字・カンマ・「枚」「円」つきでも読む。空は null、読めないものは NaN', () => {
  assert.strictEqual(KS.readInt('１２'), 12);
  assert.strictEqual(KS.readInt(' 1,200円 '), 1200);
  assert.strictEqual(KS.readInt('5枚'), 5);
  assert.strictEqual(KS.readInt(''), null);
  assert.ok(Number.isNaN(KS.readInt('-3')));
  assert.ok(Number.isNaN(KS.readInt('2.5')));
  assert.ok(Number.isNaN(KS.readInt('abc')));
});

test('記入例: 金種ごとの金額と合計 114,320円・現金売上 84,320円・過不足なし', () => {
  const b = KS.buildSheet(Object.assign({ float: '30000', recorded: '84,320' }, EXAMPLE));
  assert.strictEqual(b.blank, false);
  assert.strictEqual(b.rows[0].amount, 50000);
  assert.strictEqual(b.rows[2].count, null);
  assert.strictEqual(b.rows[2].amount, null);
  assert.strictEqual(b.cash, 114320);
  assert.strictEqual(b.sales, 84320);
  assert.strictEqual(b.diff, 0);
  assert.strictEqual(KS.diffWord(b.diff), '過不足なし');
  assert.ok(html.includes('114,320円') && html.includes('84,320円'), 'ページの記入例と計算が食い違う');
});

test('過不足: 多いときはプラス、足りないときはマイナスで言い分ける', () => {
  const over = KS.buildSheet(Object.assign({ float: '30000', recorded: '84000' }, EXAMPLE));
  assert.strictEqual(over.diff, 320);
  assert.strictEqual(KS.diffWord(over.diff), '現金が320円 多い');
  const short = KS.buildSheet(Object.assign({ float: '30000', recorded: '85,500' }, EXAMPLE));
  assert.strictEqual(short.diff, -1180);
  assert.strictEqual(KS.diffWord(short.diff), '現金が1,180円 足りない');
  assert.strictEqual(KS.yen(-1180), '−1,180');
});

test('枚数が1つも無ければ白紙: 合計・現金売上・過不足は空(準備金だけは出す)', () => {
  const b = KS.buildSheet({ float: '30000', recorded: '1000' });
  assert.strictEqual(b.blank, true);
  assert.strictEqual(b.cash, null);
  assert.strictEqual(b.float, 30000);
  assert.strictEqual(b.sales, null);
  assert.strictEqual(b.diff, null);
  assert.strictEqual(KS.diffWord(null), '');
});

test('準備金かレジの記録が空なら、その先の計算は空のまま(0 とみなさない)', () => {
  const noFloat = KS.buildSheet(Object.assign({ recorded: '84320' }, EXAMPLE));
  assert.strictEqual(noFloat.cash, 114320);
  assert.strictEqual(noFloat.sales, null);
  assert.strictEqual(noFloat.diff, null);
  const noRec = KS.buildSheet(Object.assign({ float: '30000' }, EXAMPLE));
  assert.strictEqual(noRec.sales, 84320);
  assert.strictEqual(noRec.diff, null);
});

test('「0枚」は入れた数として扱い、合計 0円になる', () => {
  const b = KS.buildSheet({ y100: '0' });
  assert.strictEqual(b.blank, false);
  assert.strictEqual(b.cash, 0);
  assert.strictEqual(b.rows[5].count, 0);
});

test('読めない枚数・大きすぎる枚数は計算に入れない', () => {
  const b = KS.buildSheet({ y1000: 'abc', y100: String(KS.MAX_COUNT + 1), y10: '3' });
  assert.strictEqual(b.cash, 30);
  assert.strictEqual(b.rows[3].count, null);
  assert.strictEqual(b.rows[5].count, null);
});

test('1枚に刷る数は 1 か 2。知らない値は 1', () => {
  assert.strictEqual(KS.buildSheet({ per: '2' }).per, 2);
  assert.strictEqual(KS.buildSheet({ per: '3' }).per, 1);
  assert.strictEqual(KS.buildSheet({}).per, 1);
});

// ── 警告 ────────────────────────────────────────────────
test('ふつうの入力・まったくの空では警告が出ない', () => {
  assert.deepStrictEqual(KS.findProblems(Object.assign({ float: '30000', recorded: '84320', date: '12月1日' }, EXAMPLE)), []);
  assert.deepStrictEqual(KS.findProblems({}), []);
});

test('読めない枚数・金額、大きすぎる枚数、枚数なしで照合だけ入れたとき、文字数超えを知らせる', () => {
  const p = KS.findProblems({
    y1000: '1.5', y100: String(KS.MAX_COUNT + 1), float: '三万', recorded: '-1',
    shop: '国'.repeat(KS.LIMITS.shop + 1), date: '国'.repeat(KS.LIMITS.date + 1)
  });
  for (const w of ['千円札の枚数「1.5」', '100円玉の枚数が大きすぎます', '釣り銭準備金「三万」', 'レジ(売上の記録)の現金売上「-1」', '店や事務所の名前が21字', '日付が17字']) {
    assert.ok(p.some((m) => m.includes(w)), w + ' が出ていない: ' + p.join(' / '));
  }
  const q = KS.findProblems({ float: '30000' });
  assert.ok(q.some((m) => m.includes('枚数が1つも入っていない')));
});

// ── ページ ──────────────────────────────────────────────
test('「入力内容は送信されません」がページにあり、外へ通信するコードが無い', () => {
  assert.ok(html.includes('入力内容は送信されません'));
  for (const src of [view, core]) assert.ok(!/fetch\(|XMLHttpRequest|sendBeacon|WebSocket|navigator\.share/.test(src));
  assert.ok(!/<script[^>]*src="https?:/.test(html), '外部のスクリプトを読んでいる');
  assert.ok(!/<script>(?!\s*<\/script>)/.test(html), 'インラインのスクリプトがある(CSP で止まる)');
});

test('タイトルは前半に「金種表」があり32字以内。canonical は自分のURL', () => {
  const title = /<title>([^<]*)<\/title>/.exec(html)[1];
  assert.ok(title.startsWith('金種表'));
  assert.ok(Array.from(title).length <= 32, title);
  assert.ok(html.includes('<link rel="canonical" href="https://invoice-tool-kohl.vercel.app/kinshu">'));
});

test('帳簿・税務の判断はしないと明記している', () => {
  assert.ok(html.includes('税務の判断はしません'));
});

test('母屋 /kaigyo・/nyukin・/shukkin から金種表へ、金種表から母屋・/nyukin・/shukkin へリンクがある(双方向)', () => {
  for (const f of ['kaigyo.html', 'nyukin.html', 'shukkin.html']) {
    assert.ok(fs.readFileSync(path.join(PUBLIC, f), 'utf8').includes('href="/kinshu"'), f + ' から無い');
  }
  for (const href of ['/kaigyo', '/nyukin', '/shukkin']) assert.ok(html.includes('href="' + href + '"'), href + ' へ無い');
});

test('サイトマップに1回だけ載っている', () => {
  const map = fs.readFileSync(path.join(PUBLIC, 'sitemap.xml'), 'utf8');
  assert.strictEqual(map.split('<loc>https://invoice-tool-kohl.vercel.app/kinshu</loc>').length - 1, 1);
});

// ── kinshu.js を偽の DOM で動かす ───────────────────────
function fakeEl(tag) {
  return {
    tagName: String(tag || 'div').toUpperCase(), value: '', className: '',
    hidden: false, disabled: false, children: [], parentNode: null, listeners: {},
    _text: '',
    get textContent() { return this._text; },
    set textContent(v) { this._text = v; this.children.forEach((c) => { c.parentNode = null; }); this.children = []; },
    appendChild(c) { c.parentNode = this; this.children.push(c); return c; },
    addEventListener(type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); }
  };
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
  const window = { Kinshu: KS, confirm: () => true, print() {} };
  new Function('window', 'document', 'localStorage', view)(window, document, localStorage);
  const fire = (node, type) => (node.listeners[type] || []).forEach((f) => f());
  const type = (id, v) => { els[id].value = v; fire(els[id], 'input'); };
  const click = (id) => fire(els[id], 'click');
  const findAll = (node, cls, out) => {
    out = out || [];
    if (String(node.className).split(' ').includes(cls)) out.push(node);
    for (const c of node.children) findAll(c, cls, out);
    return out;
  };
  const paper = () => els.ksSheet.children[0];
  const numOf = (n) => { const s = findAll(n, 'ks-num'); return s.length ? s[0].textContent : n.textContent; };
  const texts = (cls) => findAll(paper(), cls).map(numOf);
  const count = (cls) => findAll(paper(), cls).length;
  return { els, type, click, paper, texts, count };
}

test('画面が読む入力欄の id は、すべてページに在る(名前の食い違いで欄が死なない)', () => {
  const v = runView({});
  const ids = Object.keys(v.els);
  assert.strictEqual(ids.length, 4 + KS.DENOMS.length + 3 + 5);
  for (const id of ids) assert.ok(html.includes('id="' + id + '"'), id + ' がページに無い');
});

test('開いた直後は白紙の金種表: 10種の行があり、枚数・金額・合計は空。警告なし', () => {
  const v = runView({});
  assert.strictEqual(v.els.ksPer.value, '1');
  assert.strictEqual(v.count('ks-copy'), 1);
  assert.strictEqual(v.count('ks-row'), 10);
  assert.deepStrictEqual(v.texts('ks-denom'), KS.DENOMS.map((d) => d.label));
  assert.ok(v.texts('ks-amount').every((t) => t === ''));
  assert.strictEqual(v.els.ksProblems.hidden, true);
  assert.ok(v.els.ksTotal.textContent.includes('白紙'));
});

test('枚数を入れると金額と合計が紙に出て、照合を入れると過不足の言葉が出る', () => {
  const v = runView({});
  v.type('ksY10000', '2'); v.type('ksY100', '15'); v.type('ksY1', '7');
  assert.deepStrictEqual(v.texts('ks-cash'), ['21,507']);
  assert.strictEqual(v.texts('ks-amount')[0], '20,000');
  v.type('ksFloat', '20000'); v.type('ksRecorded', '1500');
  assert.deepStrictEqual(v.texts('ks-c-sales'), ['1,507']);
  assert.deepStrictEqual(v.texts('ks-c-diff'), ['7']);
  assert.deepStrictEqual(v.texts('ks-diffword'), ['現金が7円 多い']);
  assert.ok(v.els.ksTotal.textContent.includes('21,507円'));
});

test('「2回分」にすると、同じ金種表が切り取り線をはさんで2つ出る', () => {
  const v = runView({});
  v.type('ksY500', '4'); v.type('ksPer', '2');
  assert.strictEqual(v.count('ks-copy'), 2);
  assert.strictEqual(v.count('ks-cut'), 1);
  assert.deepStrictEqual(v.texts('ks-cash'), ['2,000', '2,000']);
});

test('入力は kinshu-draft-v1 に下書きされ、開き直すと戻る', () => {
  const storage = {};
  const a = runView(storage);
  a.type('ksShop', 'ZZ下書きの店'); a.type('ksY50', '9'); a.type('ksPer', '2');
  assert.ok(storage['kinshu-draft-v1'].includes('ZZ下書きの店'));
  const b = runView(storage);
  assert.strictEqual(b.els.ksShop.value, 'ZZ下書きの店');
  assert.strictEqual(b.els.ksY50.value, '9');
  assert.strictEqual(b.els.ksPer.value, '2');
});

test('壊れた下書き・知らない刷る数でも落ちずに開く', () => {
  assert.strictEqual(runView({ 'kinshu-draft-v1': '{こわれた' }).els.ksPer.value, '1');
  assert.strictEqual(runView({ 'kinshu-draft-v1': '{"per":"9"}' }).els.ksPer.value, '1');
});

test('「入力をすべて消す」はこのページの下書きだけを消し、他のページの下書きは残す', () => {
  const storage = { 'anketo-draft-v1': '{"x":1}' };
  const v = runView(storage);
  v.type('ksShop', 'ZZ'); v.type('ksY1', '3'); v.type('ksPer', '2');
  v.click('ksClear');
  assert.strictEqual(v.els.ksShop.value, '');
  assert.strictEqual(v.els.ksY1.value, '');
  assert.strictEqual(v.els.ksPer.value, '1');
  assert.ok(!('kinshu-draft-v1' in storage), '消したあとに下書きのキーが残っている');
  assert.strictEqual(storage['anketo-draft-v1'], '{"x":1}');
});

console.log('kinshu.test.js: ' + passed + ' 件すべて通過');
