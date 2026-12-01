/*
 * 予約席の札(/yoyakuseki)のテスト。依存パッケージなしで動かす。
 *   実行: node tests/yoyakuseki.test.js
 *
 * 前半は yoyakuseki-core.js の判断(見出し・お名前と時間の欄・裏の面・警告)を直接確かめる。
 * 後半は yoyakuseki.js を小さな偽の DOM で実際に動かし、2枚の紙面・下書き・「入力をすべて消す」を確かめる。
 *
 * ⚠ 印刷の見た目は、このテストでは確かめていない。A4 の PDF に出して1ページに収まるか・
 *   面から文字がはみ出さないかは別に測る。
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const YS = require('../public/yoyakuseki-core.js');

const PUBLIC = path.join(__dirname, '..', 'public');
const html = fs.readFileSync(path.join(PUBLIC, 'yoyakuseki.html'), 'utf8');
const css = fs.readFileSync(path.join(PUBLIC, 'yoyakuseki.css'), 'utf8');
const view = fs.readFileSync(path.join(PUBLIC, 'yoyakuseki.js'), 'utf8');
const core = fs.readFileSync(path.join(PUBLIC, 'yoyakuseki-core.js'), 'utf8');

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log('  ok  ' + name);
}

function base(extra) {
  const o = { english: 'on', blank: 'on', back: 'same', guides: 'on' };
  for (const k of YS.FIELDS) o[k] = '';
  return Object.assign(o, extra || {});
}

console.log('yoyakuseki.test.js');

// ── 紙の寸法 ────────────────────────────────────────────
test('A4 を上下2つに分けて札2枚。札は真ん中で折るので面は半分', () => {
  const L = YS.LAYOUT;
  assert.strictEqual(L.cardH * L.count, L.paperH);
  assert.strictEqual(L.faceH * 2, L.cardH);
  assert.strictEqual(L.paperW, 210);
});

test('CSS の寸法が LAYOUT と同じ値。上の面は逆さ。名前付きの余白0ページだけを持つ', () => {
  const L = YS.LAYOUT;
  assert.ok(css.includes('grid-template-rows: repeat(2, ' + L.cardH + 'mm);'));
  assert.ok(css.includes('grid-template-rows: repeat(2, ' + L.faceH + 'mm);'));
  assert.ok(css.includes('.ys-flip { transform: rotate(180deg); }'));
  assert.ok(/@page yoyakuseki\s*\{[^}]*size: 210mm 297mm;[^}]*margin: 0;/.test(css));
  assert.ok(/page: yoyakuseki;/.test(css));
  assert.ok(!/@page\s*\{/.test(css), '名前の無い @page を持つと、他のページの紙面まで変わる');
});

// ── 見出し ──────────────────────────────────────────────
test('見出しが空なら「予約席」。英語の添え字は既定でつけ、つけないにすると消える', () => {
  assert.strictEqual(YS.buildCard({}).title, '予約席');
  assert.strictEqual(YS.buildCard(base({ title: ' 貸切 ' })).title, '貸切');
  assert.strictEqual(YS.buildCard({}).english, 'RESERVED');
  assert.strictEqual(YS.buildCard(base({ english: 'off' })).english, '');
  assert.strictEqual(YS.buildCard(base({ english: 'zzz' })).english, 'RESERVED');
});

// ── お名前と時間 ────────────────────────────────────────
test('お名前と時間は入れればその文字。空なら既定で手書きの欄(時間は「　：　〜」で数字を刷らない)', () => {
  const a = YS.buildCard(base({ name: ' 山田 ', time: '18:30〜' }));
  assert.deepStrictEqual(a.name, { text: '山田' });
  assert.deepStrictEqual(a.time, { text: '18:30〜' });
  const b = YS.buildCard(base());
  assert.deepStrictEqual(b.name, { line: true });
  assert.strictEqual(b.time.text, '　　：　　〜');
  assert.ok(!/\d/.test(b.time.text));
});

test('「何も刷らない」にすると空けた欄は出ない。入れた欄だけ残る', () => {
  const c = YS.buildCard(base({ blank: 'off' }));
  assert.strictEqual(c.name, null);
  assert.strictEqual(c.time, null);
  const d = YS.buildCard(base({ blank: 'off', time: '19:00〜' }));
  assert.strictEqual(d.name, null);
  assert.deepStrictEqual(d.time, { text: '19:00〜' });
});

// ── 裏の面・線 ──────────────────────────────────────────
test('裏の面は既定で表と同じ。白紙も選べる。知らない値は表と同じ。切り取り線は既定でつける', () => {
  assert.strictEqual(YS.buildCard({}).back, 'same');
  assert.strictEqual(YS.buildCard(base({ back: 'blank' })).back, 'blank');
  assert.strictEqual(YS.buildCard(base({ back: 'x' })).back, 'same');
  assert.strictEqual(YS.buildCard({}).guides, 'on');
  assert.strictEqual(YS.buildCard(base({ guides: 'off' })).guides, 'off');
});

// ── 警告 ────────────────────────────────────────────────
test('文字数の上限を超えたら知らせる(切り詰めはしない)。全部の欄で。上限ちょうどなら何も言わない', () => {
  const extra = {};
  for (const k of YS.FIELDS) extra[k] = 'あ'.repeat(YS.LIMITS[k] + 1);
  const p = YS.findProblems(base(extra));
  for (const head of ['見出しが', 'お名前が', '時間が', '店名が', 'ひとことが']) {
    assert.ok(p.some((m) => m.startsWith(head)), head + ' の警告が無い\n' + p.join('\n'));
  }
  assert.strictEqual(YS.buildCard(base(extra)).shop, 'あ'.repeat(YS.LIMITS.shop + 1));
  const atLimit = {};
  for (const k of YS.FIELDS) atLimit[k] = 'あ'.repeat(YS.LIMITS[k]);
  assert.deepStrictEqual(YS.findProblems(base(atLimit)), []);
  assert.deepStrictEqual(YS.findProblems({}), []);
});

// ── ページ ──────────────────────────────────────────────
test('「入力内容は送信されません」がページにあり、外へ通信するコードが無い', () => {
  assert.ok(html.includes('入力内容は送信されません'));
  for (const src of [view, core]) assert.ok(!/fetch\(|XMLHttpRequest|sendBeacon|WebSocket|navigator\.share/.test(src));
  assert.ok(!/<script[^>]*src="https?:/.test(html), '外部のスクリプトを読んでいる');
  assert.ok(!/<script>(?!\s*<\/script>)/.test(html), 'インラインのスクリプトがある(CSP で止まる)');
});

test('タイトルは前半に「予約席の札」があり32字以内。h1 と同じ。canonical は自分のURL', () => {
  const title = /<title>([^<]*)<\/title>/.exec(html)[1];
  const h1 = /<h1[^>]*>([^<]*)<\/h1>/.exec(html)[1];
  assert.ok(title.startsWith('予約席の札'));
  assert.ok(Array.from(title).length <= 32, title);
  assert.strictEqual(h1, title);
  assert.ok(html.includes('<link rel="canonical" href="https://invoice-tool-kohl.vercel.app/yoyakuseki">'));
});

test('扱わないこと(予約の管理・席の割り当て)と、試し刷りをページに書いている', () => {
  assert.ok(html.includes('予約の受け付け・管理・席の割り当てはしません'));
  assert.ok(html.includes('折り目の位置が合うかも確かめていない'));
  assert.ok(html.includes('試し刷り'));
});

test('母屋 /kaigyo と /yoyaku-card から予約席の札へ、札から母屋と /yoyaku-card へリンクがある(双方向)', () => {
  const hub = fs.readFileSync(path.join(PUBLIC, 'kaigyo.html'), 'utf8');
  const yc = fs.readFileSync(path.join(PUBLIC, 'yoyaku-card.html'), 'utf8');
  assert.ok(hub.includes('href="/yoyakuseki"'));
  assert.ok(yc.includes('href="/yoyakuseki"'));
  assert.ok(html.includes('href="/kaigyo"'));
  assert.ok(html.includes('href="/yoyaku-card"'));
});

test('母屋では予約カードのあと、「登録もお金も要りません」の前に置く。番号つきの工程は増やさない', () => {
  const hub = fs.readFileSync(path.join(PUBLIC, 'kaigyo.html'), 'utf8');
  const i = hub.indexOf('href="/yoyakuseki"');
  assert.ok(hub.indexOf('href="/yoyaku-card"') < i && i < hub.indexOf('<h2>登録もお金も要りません</h2>'));
  assert.ok(!hub.includes('<h2>7.'));
});

test('サイトマップに1回だけ載っている', () => {
  const map = fs.readFileSync(path.join(PUBLIC, 'sitemap.xml'), 'utf8');
  assert.strictEqual(map.split('<loc>https://invoice-tool-kohl.vercel.app/yoyakuseki</loc>').length - 1, 1);
});

// ── yoyakuseki.js を偽の DOM で動かす ──────────────────────
function fakeEl(tag) {
  return {
    tagName: String(tag || 'div').toUpperCase(), value: '', className: '',
    hidden: false, disabled: false, style: {}, children: [], parentNode: null, listeners: {},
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
  const window = { Yoyakuseki: YS, confirm: () => true, print() {} };
  new Function('window', 'document', 'localStorage', view)(window, document, localStorage);
  const fire = (node, type) => (node.listeners[type] || []).forEach((f) => f());
  const type = (id, v) => { els[id].value = v; fire(els[id], 'input'); };
  const click = (id) => fire(els[id], 'click');
  const findAll = (node, cls, out) => {
    out = out || [];
    if (node.className === cls) out.push(node);
    for (const c of node.children) findAll(c, cls, out);
    return out;
  };
  const paper = () => els.ysSheet.children[0];
  const cards = () => findAll(paper(), 'ys-card');
  const texts = (cls) => findAll(cards()[0], cls).map((n) => n.textContent);
  const text = (cls) => { const t = texts(cls); return t.length ? t[0] : null; };
  return { els, type, click, paper, cards, findAll, text, texts };
}

test('画面が読む入力欄の id は、すべてページに在る(名前の食い違いで欄が死なない)', () => {
  const v = runView({});
  const ids = Object.keys(v.els);
  assert.strictEqual(ids.length, YS.FIELDS.length + YS.OPTIONS.length + 4);
  for (const id of ids) assert.ok(html.includes('id="' + id + '"'), id + ' がページに無い');
});

test('開いた直後は札2枚・各2面。上の面は逆さ。見出し「予約席」・RESERVED・手書きの欄。中身を勝手に入れない', () => {
  const v = runView({});
  assert.strictEqual(v.cards().length, 2);
  assert.strictEqual(v.paper().className, 'ys-paper ys-guides');
  const card = v.cards()[0];
  assert.deepStrictEqual(card.children.map((f) => f.className), ['ys-face ys-flip', 'ys-face']);
  assert.deepStrictEqual(v.texts('ys-title'), ['予約席', '予約席']);
  assert.deepStrictEqual(v.texts('ys-en'), ['RESERVED', 'RESERVED']);
  assert.strictEqual(v.findAll(card, 'ys-line').length, 2);
  assert.deepStrictEqual(v.texts('ys-time'), ['　　：　　〜', '　　：　　〜']);
  assert.strictEqual(v.text('ys-shop'), null);
  assert.strictEqual(v.text('ys-note'), null);
  assert.strictEqual(v.els.ysProblems.hidden, true);
});

test('入れた中身が2枚・両面に同じく出る。裏を白紙にすると上の面は空になる', () => {
  const v = runView({});
  v.type('ysName', 'ZZ山田'); v.type('ysTime', '18:30〜'); v.type('ysShop', 'ZZ食堂'); v.type('ysNote', 'ZZひとこと');
  v.type('ysEnglish', 'off');
  assert.deepStrictEqual(v.texts('ys-name-text'), ['ZZ山田', 'ZZ山田']);
  assert.deepStrictEqual(v.texts('ys-time'), ['18:30〜', '18:30〜']);
  assert.strictEqual(v.findAll(v.cards()[0], 'ys-line').length, 0);
  assert.strictEqual(v.text('ys-en'), null);
  const shops = v.findAll(v.paper(), 'ys-shop').map((n) => n.textContent);
  assert.deepStrictEqual(shops, Array(4).fill('ZZ食堂'));
  v.type('ysBack', 'blank');
  const card = v.cards()[0];
  assert.strictEqual(card.children[0].children.length, 0);
  assert.ok(card.children[1].children.length > 0);
});

test('空けた欄を「何も刷らない」にすると、お名前と時間の行が出ない。切り取り線を外すと印が外れる', () => {
  const v = runView({});
  v.type('ysBlank', 'off'); v.type('ysGuides', 'off');
  assert.strictEqual(v.findAll(v.cards()[0], 'ys-row').length, 0);
  assert.strictEqual(v.paper().className, 'ys-paper');
});

test('上限を超えた欄は警告が出る', () => {
  const v = runView({});
  v.type('ysTitle', 'あ'.repeat(7));
  assert.strictEqual(v.els.ysProblems.hidden, false);
});

test('入力は yoyakuseki-draft-v1 に下書きされ、開き直すと戻る(選択肢も)', () => {
  const storage = {};
  const a = runView(storage);
  a.type('ysShop', 'ZZ下書き'); a.type('ysBack', 'blank'); a.type('ysBlank', 'off');
  assert.ok(storage['yoyakuseki-draft-v1'].includes('ZZ下書き'));
  const b = runView(storage);
  assert.strictEqual(b.els.ysShop.value, 'ZZ下書き');
  assert.strictEqual(b.els.ysBack.value, 'blank');
  assert.strictEqual(b.els.ysBlank.value, 'off');
});

test('壊れた下書き・知らない選択肢の値でも落ちずに既定で開く', () => {
  assert.strictEqual(runView({ 'yoyakuseki-draft-v1': '{こわれた' }).els.ysBack.value, 'same');
  const v = runView({ 'yoyakuseki-draft-v1': '{"back":"9","english":"zzz","guides":"x"}' });
  assert.strictEqual(v.els.ysBack.value, 'same');
  assert.strictEqual(v.els.ysEnglish.value, 'on');
  assert.strictEqual(v.els.ysGuides.value, 'on');
  assert.strictEqual(v.els.ysBlank.value, 'on');
});

test('「入力をすべて消す」はこのページの下書きだけを消し、他のページの下書きは残す', () => {
  const storage = { 'yoyaku-card-draft-v1': '{"x":1}' };
  const v = runView(storage);
  v.type('ysShop', 'ZZ'); v.type('ysBack', 'blank');
  v.click('ysClear');
  assert.strictEqual(v.els.ysShop.value, '');
  assert.strictEqual(v.els.ysBack.value, 'same');
  assert.ok(!('yoyakuseki-draft-v1' in storage), '消したあとに下書きのキーが残っている');
  assert.strictEqual(storage['yoyaku-card-draft-v1'], '{"x":1}');
  assert.ok(html.includes('>入力をすべて消す<'));
});

console.log('yoyakuseki.test.js: ' + passed + ' 件すべて通過');
