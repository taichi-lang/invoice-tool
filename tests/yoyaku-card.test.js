/*
 * 予約カード(/yoyaku-card)のテスト。依存パッケージなしで動かす。
 *   実行: node tests/yoyaku-card.test.js
 *
 * 前半は yoyaku-card-core.js の判断(行の数・欄のつける/つけない・警告)を直接確かめる。
 * 後半は yoyaku-card.js を小さな偽の DOM で実際に動かし、10枚の紙面・下書きの保存・「入力をすべて消す」を確かめる。
 *
 * ⚠ 印刷の見た目は、このテストでは確かめていない。A4 の PDF に出して1ページに収まるか・
 *   カードの枠から文字や表がはみ出さないかは別に測る。
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const YC = require('../public/yoyaku-card-core.js');

const PUBLIC = path.join(__dirname, '..', 'public');
const html = fs.readFileSync(path.join(PUBLIC, 'yoyaku-card.html'), 'utf8');
const css = fs.readFileSync(path.join(PUBLIC, 'yoyaku-card.css'), 'utf8');
const view = fs.readFileSync(path.join(PUBLIC, 'yoyaku-card.js'), 'utf8');
const core = fs.readFileSync(path.join(PUBLIC, 'yoyaku-card-core.js'), 'utf8');

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log('  ok  ' + name);
}

function base(extra) {
  const o = { rows: '2', menu: 'on', name: 'on', guides: 'on' };
  for (const k of YC.FIELDS) o[k] = '';
  o.shop = 'ヘアサロン こもれび';
  o.info1 = 'TEL 03-1234-5678';
  return Object.assign(o, extra || {});
}

console.log('yoyaku-card.test.js');

// ── 紙の寸法 ────────────────────────────────────────────
test('91×55mm を 2列×5段=10枚。余白は上下11mm・左右14mmで、A4(210×297)にちょうど収まる', () => {
  const L = YC.LAYOUT;
  assert.strictEqual(YC.COUNT, 10);
  assert.strictEqual(L.marginLeft * 2 + L.cardW * L.cols, 210);
  assert.strictEqual(L.marginTop * 2 + L.cardH * L.rows, 297);
});

test('CSS の寸法が LAYOUT と同じ値。名前付きの余白0ページだけを持つ', () => {
  const L = YC.LAYOUT;
  assert.ok(css.includes('padding: ' + L.marginTop + 'mm ' + L.marginLeft + 'mm;'));
  assert.ok(css.includes('grid-template-columns: repeat(' + L.cols + ', ' + L.cardW + 'mm);'));
  assert.ok(css.includes('grid-template-rows: repeat(' + L.rows + ', ' + L.cardH + 'mm);'));
  assert.ok(/@page yoyakucard\s*\{[^}]*size: 210mm 297mm;[^}]*margin: 0;/.test(css));
  assert.ok(/page: yoyakucard;/.test(css));
  assert.ok(!/@page\s*\{/.test(css), '名前の無い @page を持つと、他のページの紙面まで変わる');
});

test('予約の表の列の幅の合計が、カードの内側の幅(79mm)に収まる', () => {
  const cols = [...css.matchAll(/grid-template-columns: ((?:[\d.]+mm ?)+);/g)].map((m) => m[1]);
  assert.ok(cols.length >= 2);
  for (const c of cols) {
    const w = c.trim().split(' ').reduce((s, x) => s + parseFloat(x), 0);
    assert.ok(w <= 79, c + ' = ' + w + 'mm');
  }
});

// ── 予約を書く行 ────────────────────────────────────────
test('行は 1/2/3 だけ。知らない値は2行。日にちと時刻は手書きの枠だけで数字を印字しない', () => {
  for (const n of [1, 2, 3]) assert.strictEqual(YC.buildCard(base({ rows: String(n) })).lines.length, n);
  assert.strictEqual(YC.buildCard(base({ rows: '5' })).rows, 2);
  assert.strictEqual(YC.buildCard({}).rows, 2);
  const c = YC.buildCard(base({ rows: '3' }));
  assert.deepStrictEqual(c.lines.map((l) => l.no), [1, 2, 3]);
  for (const l of c.lines) {
    assert.strictEqual(l.date, '　　月　　日（　　）');
    assert.strictEqual(l.time, '　　：　　〜');
    assert.ok(!/\d/.test(l.date + l.time));
  }
});

test('「内容」の列は既定でつける。つけないにすると行から外れる', () => {
  assert.strictEqual(YC.buildCard({}).menu, true);
  const c = YC.buildCard(base({ menu: 'off' }));
  assert.strictEqual(c.menu, false);
  assert.ok(c.lines.every((l) => l.menu === false));
});

// ── 欄 ──────────────────────────────────────────────────
test('カード名が空なら「次回のご予約」。入れればその名前', () => {
  assert.strictEqual(YC.buildCard(base()).title, '次回のご予約');
  assert.strictEqual(YC.buildCard(base({ title: ' ご予約カード ' })).title, 'ご予約カード');
});

test('お名前の欄と切り取り線は既定でつける', () => {
  const c = YC.buildCard({});
  assert.strictEqual(c.name, true);
  assert.strictEqual(c.guides, 'on');
  const d = YC.buildCard(base({ name: 'off', guides: 'off' }));
  assert.strictEqual(d.name, false);
  assert.strictEqual(d.guides, 'off');
});

test('下の2行とひとことは入れたものだけ並ぶ', () => {
  assert.deepStrictEqual(YC.buildCard(base({ info1: '' })).info, []);
  assert.deepStrictEqual(YC.buildCard(base({ info2: '定休日 火曜' })).info, ['TEL 03-1234-5678', '定休日 火曜']);
  assert.strictEqual(YC.buildCard(base()).note, '');
  assert.strictEqual(YC.buildCard(base({ note: ' 前日までにお電話を ' })).note, '前日までにお電話を');
});

// ── 警告 ────────────────────────────────────────────────
test('店名が無い・連絡先が無い・下の2行目だけ、を知らせる。足りていれば何も言わない', () => {
  const p = YC.findProblems(base({ shop: '', info1: '' }));
  assert.ok(p.some((m) => m.startsWith('店名が入っていません')));
  assert.ok(p.some((m) => m.startsWith('電話番号などの連絡先が入っていません')));
  const q = YC.findProblems(base({ info1: '', info2: 'TEL' }));
  assert.ok(q.some((m) => m.startsWith('下の2行目だけ')));
  assert.ok(!q.some((m) => m.startsWith('電話番号など')));
  assert.deepStrictEqual(YC.findProblems(base()), []);
});

test('文字数の上限を超えたら知らせる(切り詰めはしない)。全部の欄で', () => {
  const extra = {};
  for (const k of YC.FIELDS) extra[k] = 'あ'.repeat(YC.LIMITS[k] + 1);
  const p = YC.findProblems(base(extra));
  for (const head of ['カード名が', '店名が', 'ひとことが', '下の1行目が', '下の2行目が']) {
    assert.ok(p.some((m) => m.startsWith(head)), head + ' の警告が無い\n' + p.join('\n'));
  }
  assert.strictEqual(YC.buildCard(base(extra)).shop, 'あ'.repeat(YC.LIMITS.shop + 1));
  const atLimit = {};
  for (const k of YC.FIELDS) atLimit[k] = 'あ'.repeat(YC.LIMITS[k]);
  assert.deepStrictEqual(YC.findProblems(base(atLimit)), []);
});

// ── ページ ──────────────────────────────────────────────
test('「入力内容は送信されません」がページにあり、外へ通信するコードが無い', () => {
  assert.ok(html.includes('入力内容は送信されません'));
  for (const src of [view, core]) assert.ok(!/fetch\(|XMLHttpRequest|sendBeacon|WebSocket|navigator\.share/.test(src));
  assert.ok(!/<script[^>]*src="https?:/.test(html), '外部のスクリプトを読んでいる');
  assert.ok(!/<script>(?!\s*<\/script>)/.test(html), 'インラインのスクリプトがある(CSP で止まる)');
});

test('タイトルは前半に「予約カード」があり32字以内。h1 と同じ。canonical は自分のURL', () => {
  const title = /<title>([^<]*)<\/title>/.exec(html)[1];
  const h1 = /<h1[^>]*>([^<]*)<\/h1>/.exec(html)[1];
  assert.ok(title.startsWith('予約カード'));
  assert.ok(title.includes('次回予約'));
  assert.ok(Array.from(title).length <= 32, title);
  assert.strictEqual(h1, title);
  assert.ok(html.includes('<link rel="canonical" href="https://invoice-tool-kohl.vercel.app/yoyaku-card">'));
});

test('扱わないこと(予約の管理・取り消しの決まり)と、試し刷りをページに書いている', () => {
  assert.ok(html.includes('予約の受け付け・管理・空き状況の確認はしません'));
  assert.ok(html.includes('キャンセル料など取り消しの決まりが妥当かも判断しません'));
  assert.ok(html.includes('お使いの用紙やプリンタに合うかを確かめていません'));
  assert.ok(html.includes('試し刷り'));
});

test('母屋 /kaigyo と /point-card から予約カードへ、予約カードから母屋と /point-card へリンクがある(双方向)', () => {
  const hub = fs.readFileSync(path.join(PUBLIC, 'kaigyo.html'), 'utf8');
  const pc = fs.readFileSync(path.join(PUBLIC, 'point-card.html'), 'utf8');
  assert.ok(hub.includes('href="/yoyaku-card"'));
  assert.ok(pc.includes('href="/yoyaku-card"'));
  assert.ok(html.includes('href="/kaigyo"'));
  assert.ok(html.includes('href="/point-card"'));
});

test('母屋ではアンケート用紙のあと、「登録もお金も要りません」の前に置く。番号つきの工程は増やさない', () => {
  const hub = fs.readFileSync(path.join(PUBLIC, 'kaigyo.html'), 'utf8');
  const i = hub.indexOf('href="/yoyaku-card"');
  assert.ok(hub.indexOf('href="/anketo"') < i && i < hub.indexOf('<h2>登録もお金も要りません</h2>'));
  assert.ok(!hub.includes('<h2>7.'));
});

test('サイトマップに1回だけ載っている', () => {
  const map = fs.readFileSync(path.join(PUBLIC, 'sitemap.xml'), 'utf8');
  assert.strictEqual(map.split('<loc>https://invoice-tool-kohl.vercel.app/yoyaku-card</loc>').length - 1, 1);
});

// ── yoyaku-card.js を偽の DOM で動かす ──────────────────────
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
  const window = { YoyakuCard: YC, confirm: () => true, print() {} };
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
  const paper = () => els.ycSheet.children[0];
  const cards = () => findAll(paper(), 'yc-card');
  const texts = (cls) => findAll(cards()[0], cls).map((n) => n.textContent);
  const text = (cls) => { const t = texts(cls); return t.length ? t[0] : null; };
  return { els, type, click, paper, cards, findAll, text, texts };
}

test('画面が読む入力欄の id は、すべてページに在る(名前の食い違いで欄が死なない)', () => {
  const v = runView({});
  const ids = Object.keys(v.els);
  assert.strictEqual(ids.length, YC.FIELDS.length + YC.OPTIONS.length + 4);
  for (const id of ids) assert.ok(html.includes('id="' + id + '"'), id + ' がページに無い');
});

test('開いた直後は2行・内容の列・お名前の欄・切り取り線つきのカードが10枚。中身を勝手に入れない', () => {
  const v = runView({});
  const card = v.cards()[0];
  assert.strictEqual(v.cards().length, 10);
  assert.strictEqual(v.paper().className, 'yc-paper yc-guides');
  assert.strictEqual(v.els.ycRows.value, '2');
  assert.strictEqual(v.text('yc-title'), '次回のご予約');
  assert.strictEqual(v.text('yc-shop'), null);
  assert.strictEqual(v.text('yc-note'), null);
  assert.strictEqual(v.findAll(card, 'yc-table yc-with-menu').length, 1);
  assert.strictEqual(v.findAll(card, 'yc-td yc-date').length, 2);
  assert.strictEqual(v.findAll(card, 'yc-td yc-menu').length, 2);
  assert.deepStrictEqual(v.texts('yc-th'), ['日にち', '時間', '内容']);
  assert.strictEqual(v.findAll(card, 'yc-name').length, 1);
  assert.strictEqual(v.els.ycProblems.hidden, false);
});

test('入れた中身が10枚すべてに同じく出る。行の数と内容の列を変えると表が変わる', () => {
  const v = runView({});
  v.type('ycShop', 'ZZ美容室'); v.type('ycNote', 'ZZひとこと'); v.type('ycInfo1', 'ZZ TEL');
  v.type('ycRows', '3'); v.type('ycMenu', 'off'); v.type('ycName', 'off');
  const card = v.cards()[0];
  assert.strictEqual(v.text('yc-note'), 'ZZひとこと');
  assert.deepStrictEqual(v.texts('yc-info'), ['ZZ TEL']);
  assert.strictEqual(v.findAll(card, 'yc-table').length, 1);
  assert.strictEqual(v.findAll(card, 'yc-td yc-date').length, 3);
  assert.strictEqual(v.findAll(card, 'yc-td yc-menu').length, 0);
  assert.deepStrictEqual(v.texts('yc-th'), ['日にち', '時間']);
  assert.strictEqual(v.findAll(card, 'yc-name').length, 0);
  const shops = v.findAll(v.paper(), 'yc-shop').map((n) => n.textContent);
  assert.deepStrictEqual(shops, Array(10).fill('ZZ美容室'));
  assert.strictEqual(v.els.ycProblems.hidden, true);
});

test('切り取り線を「つけない」にすると、紙面から線の印が外れる', () => {
  const v = runView({});
  v.type('ycGuides', 'off');
  assert.strictEqual(v.paper().className, 'yc-paper');
});

test('入力は yoyaku-card-draft-v1 に下書きされ、開き直すと戻る(選択肢も)', () => {
  const storage = {};
  const a = runView(storage);
  a.type('ycShop', 'ZZ下書き'); a.type('ycRows', '1'); a.type('ycMenu', 'off');
  assert.ok(storage['yoyaku-card-draft-v1'].includes('ZZ下書き'));
  const b = runView(storage);
  assert.strictEqual(b.els.ycShop.value, 'ZZ下書き');
  assert.strictEqual(b.els.ycRows.value, '1');
  assert.strictEqual(b.els.ycMenu.value, 'off');
});

test('壊れた下書き・知らない選択肢の値でも落ちずに既定で開く', () => {
  assert.strictEqual(runView({ 'yoyaku-card-draft-v1': '{こわれた' }).els.ycRows.value, '2');
  const v = runView({ 'yoyaku-card-draft-v1': '{"rows":"9","menu":"zzz","guides":"x"}' });
  assert.strictEqual(v.els.ycRows.value, '2');
  assert.strictEqual(v.els.ycMenu.value, 'on');
  assert.strictEqual(v.els.ycGuides.value, 'on');
  assert.strictEqual(v.els.ycName.value, 'on');
});

test('「入力をすべて消す」はこのページの下書きだけを消し、他のページの下書きは残す', () => {
  const storage = { 'point-card-draft-v1': '{"x":1}', 'meishi-draft-v1': '{"y":1}' };
  const v = runView(storage);
  v.type('ycShop', 'ZZ'); v.type('ycRows', '3');
  v.click('ycClear');
  assert.strictEqual(v.els.ycShop.value, '');
  assert.strictEqual(v.els.ycRows.value, '2');
  assert.ok(!('yoyaku-card-draft-v1' in storage), '消したあとに下書きのキーが残っている');
  assert.strictEqual(storage['point-card-draft-v1'], '{"x":1}');
  assert.strictEqual(storage['meishi-draft-v1'], '{"y":1}');
  assert.ok(html.includes('>入力をすべて消す<'));
});

console.log('yoyaku-card.test.js: ' + passed + ' 件すべて通過');
