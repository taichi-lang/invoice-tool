/*
 * お客様アンケート用紙(/anketo)のテスト。依存パッケージなしで動かす。
 *   実行: node tests/anketo.test.js
 *
 * 前半は anketo-core.js の判断(質問の詰め方・答え方・選択肢・警告)を直接確かめる。
 * 後半は anketo.js を小さな偽の DOM で実際に動かし、紙面・下書きの保存・「入力をすべて消す」を確かめる。
 *
 * ⚠ 印刷の見た目は、このテストでは確かめていない。A4 の PDF に出して1ページに収まるかは別に測る。
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const AK = require('../public/anketo-core.js');

const PUBLIC = path.join(__dirname, '..', 'public');
const html = fs.readFileSync(path.join(PUBLIC, 'anketo.html'), 'utf8');
const view = fs.readFileSync(path.join(PUBLIC, 'anketo.js'), 'utf8');
const core = fs.readFileSync(path.join(PUBLIC, 'anketo-core.js'), 'utf8');

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log('  ok  ' + name);
}

function base(extra) {
  const o = { titlePreset: 'お客様アンケート', titleCustom: '', greeting: '', thanks: '', shop: 'カフェ山田', contact: '' };
  for (let n = 1; n <= AK.QUESTIONS; n++) { o['q' + n] = ''; o['kind' + n] = 'five'; o['choices' + n] = ''; }
  o.q1 = 'ご来店のきっかけは'; o.kind1 = 'choice'; o.choices1 = '看板、チラシ、SNS';
  o.q2 = '満足度は'; o.kind2 = 'five';
  return Object.assign(o, extra || {});
}

console.log('anketo.test.js');

// ── 組み立て ────────────────────────────────────────────
test('選択肢は「、」「,」「，」で区切り、空の項目と前後の空白は捨てる', () => {
  assert.deepStrictEqual(AK.splitChoices('看板、 チラシ ,SNS，、知人'), ['看板', 'チラシ', 'SNS', '知人']);
  assert.deepStrictEqual(AK.splitChoices(''), []);
  assert.deepStrictEqual(AK.splitChoices(' 、 , '), []);
});

test('質問の文を入れた問いだけが出て、番号は紙に出た順に振り直す(空いた問いは詰める)', () => {
  const b = AK.buildSheet(base({ q1: '', q2: 'A', q4: 'B', q6: 'C' }));
  assert.deepStrictEqual(b.questions.map((q) => [q.no, q.from, q.text]), [[1, 2, 'A'], [2, 4, 'B'], [3, 6, 'C']]);
});

test('答え方ごとの欄: 5段階は5つ、はい・いいえは2つ、選択肢は入れたとおり、自由に書く欄は選ぶ欄なし', () => {
  const b = AK.buildSheet(base({ q3: 'X', kind3: 'yesno', q4: 'Y', kind4: 'free', choices4: '無視される' }));
  assert.deepStrictEqual(b.questions[0].answers, ['看板', 'チラシ', 'SNS']);
  assert.deepStrictEqual(b.questions[1].answers, ['とても満足', '満足', 'ふつう', '不満', 'とても不満']);
  assert.deepStrictEqual(b.questions[2].answers, ['はい', 'いいえ']);
  assert.strictEqual(b.questions[3].kind, 'free');
  assert.deepStrictEqual(b.questions[3].answers, []);
});

test('選択肢が6つ以上なら、紙には先頭の5つだけ。知らない答え方は5段階に戻す', () => {
  const b = AK.buildSheet(base({ choices1: 'a,b,c,d,e,f,g', kind2: 'zzz' }));
  assert.deepStrictEqual(b.questions[0].answers, ['a', 'b', 'c', 'd', 'e']);
  assert.strictEqual(b.questions[1].kind, 'five');
});

test('見出しは決まった3つから。「自分で書く」なら書いた見出し、知らない値は「お客様アンケート」', () => {
  assert.strictEqual(AK.buildSheet(base({ titlePreset: 'アンケートのお願い' })).title, 'アンケートのお願い');
  assert.strictEqual(AK.buildSheet(base({ titlePreset: 'custom', titleCustom: ' 自作 ' })).title, '自作');
  assert.strictEqual(AK.buildSheet(base({ titlePreset: 'zzz' })).title, 'お客様アンケート');
});

test('お名前・連絡先を書いてもらう欄は作らない(紙面の部品にも入力欄にも無い)', () => {
  const b = AK.buildSheet(base());
  assert.deepStrictEqual(Object.keys(b).sort(), ['contact', 'greeting', 'questions', 'shop', 'thanks', 'title']);
  assert.ok(!/id="ak(Name|Tel|Phone|Address|Mail|Email|Age)/i.test(html), '名前・連絡先を書いてもらう入力欄がある');
  assert.ok(html.includes('お客様のお名前や連絡先を書いてもらう欄は、このツールでは作りません'));
});

// ── 警告 ────────────────────────────────────────────────
test('ふつうの入力では警告が出ない', () => {
  assert.deepStrictEqual(AK.findProblems(base()), []);
});

test('質問なし・店の名前なし・見出しが空・選択肢の無い「選択肢」・選択肢だけの問いを知らせる', () => {
  const p1 = AK.findProblems(base({ q1: '', q2: '', shop: '', titlePreset: 'custom', titleCustom: '' }));
  assert.ok(p1.some((m) => m.includes('質問が1つも')));
  assert.ok(p1.some((m) => m.includes('店や事務所の名前')));
  assert.ok(p1.some((m) => m.includes('見出しが入っていません')));
  assert.ok(p1.some((m) => m.includes('1問目は選択肢だけ')));
  const p2 = AK.findProblems(base({ choices1: '' }));
  assert.ok(p2.some((m) => m.includes('1問目は「選択肢から選ぶ」ですが')));
});

test('文字数・選択肢の数の上限を超えたら知らせる(切り詰めはしない)', () => {
  const long = (n) => '国'.repeat(n);
  const p = AK.findProblems(base({
    titlePreset: 'custom', titleCustom: long(AK.LIMITS.title + 1),
    q2: long(AK.LIMITS.question + 1),
    choices1: ['a', 'b', 'c', 'd', 'e', long(AK.LIMITS.choice + 1)].join('、'),
    greeting: long(AK.LIMITS.greeting + 1), thanks: long(AK.LIMITS.thanks + 1),
    shop: long(AK.LIMITS.shop + 1), contact: long(AK.LIMITS.contact + 1)
  }));
  for (const w of ['見出しが15字', '2問目の質問が31字', '選択肢が6つ', '字あります。10字まで', 'あいさつが61字', 'お礼のひとことが41字', '店や事務所の名前が21字', '連絡先が41字']) {
    assert.ok(p.some((m) => m.includes(w)), w + ' が出ていない: ' + p.join(' / '));
  }
  assert.strictEqual(AK.buildSheet(base({ q2: long(40) })).questions[1].text.length, 40);
});

// ── ページ ──────────────────────────────────────────────
test('「入力内容は送信されません」がページにあり、外へ通信するコードが無い', () => {
  assert.ok(html.includes('入力内容は送信されません'));
  for (const src of [view, core]) assert.ok(!/fetch\(|XMLHttpRequest|sendBeacon|WebSocket|navigator\.share/.test(src));
  assert.ok(!/<script[^>]*src="https?:/.test(html), '外部のスクリプトを読んでいる');
  assert.ok(!/<script>(?!\s*<\/script>)/.test(html), 'インラインのスクリプトがある(CSP で止まる)');
});

test('タイトルは前半に「お客様アンケート」があり32字以内。canonical は自分のURL', () => {
  const title = /<title>([^<]*)<\/title>/.exec(html)[1];
  assert.ok(title.startsWith('お客様アンケート'));
  assert.ok(Array.from(title).length <= 32, title);
  assert.ok(html.includes('<link rel="canonical" href="https://invoice-tool-kohl.vercel.app/anketo">'));
});

test('母屋 /kaigyo と /coupon からアンケートへ、アンケートから母屋と /coupon へリンクがある(双方向)', () => {
  const hub = fs.readFileSync(path.join(PUBLIC, 'kaigyo.html'), 'utf8');
  const cp = fs.readFileSync(path.join(PUBLIC, 'coupon.html'), 'utf8');
  assert.ok(hub.includes('href="/anketo"'));
  assert.ok(cp.includes('href="/anketo"'));
  assert.ok(html.includes('href="/kaigyo"'));
  assert.ok(html.includes('href="/coupon"'));
});

test('サイトマップに1回だけ載っている', () => {
  const map = fs.readFileSync(path.join(PUBLIC, 'sitemap.xml'), 'utf8');
  assert.strictEqual(map.split('<loc>https://invoice-tool-kohl.vercel.app/anketo</loc>').length - 1, 1);
});

// ── anketo.js を偽の DOM で動かす ───────────────────────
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
  const window = { Anketo: AK, confirm: () => true, print() {} };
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
  const paper = () => els.akSheet.children[0];
  const texts = (cls) => findAll(paper(), cls).map((n) => n.textContent);
  const text = (cls) => { const t = texts(cls); return t.length ? t[0] : null; };
  const count = (cls) => findAll(paper(), cls).length;
  return { els, type, click, paper, text, texts, count };
}

test('画面が読む入力欄の id は、すべてページに在る(名前の食い違いで欄が死なない)', () => {
  const v = runView({});
  const ids = Object.keys(v.els);
  assert.strictEqual(ids.length, 3 + AK.QUESTIONS * 3 + 3 + 4);
  for (const id of ids) assert.ok(html.includes('id="' + id + '"'), id + ' がページに無い');
});

test('開いた直後は見出し「お客様アンケート」・答え方は5段階。質問は空で、勝手に入れない', () => {
  const v = runView({});
  assert.strictEqual(v.els.akTitlePreset.value, 'お客様アンケート');
  assert.strictEqual(v.els.akKind1.value, 'five');
  assert.strictEqual(v.els.akQ1.value, '');
  assert.strictEqual(v.text('ak-title'), 'お客様アンケート');
  assert.strictEqual(v.count('ak-q'), 0);
  assert.strictEqual(v.els.akProblems.hidden, false);
});

test('質問を入れると Q1. Q2. の番号つきで出て、5段階は□が5つ、自由に書く欄は線が3本', () => {
  const v = runView({});
  v.type('akQ1', 'ZZ満足度'); v.type('akQ3', 'ZZご意見'); v.type('akKind3', 'free');
  v.type('akShop', 'ZZカフェ');
  assert.deepStrictEqual(v.texts('ak-qno'), ['Q1.', 'Q2.']);
  assert.deepStrictEqual(v.texts('ak-qbody'), ['ZZ満足度', 'ZZご意見']);
  assert.strictEqual(v.count('ak-box'), 5);
  assert.deepStrictEqual(v.texts('ak-label'), AK.FIVE);
  assert.strictEqual(v.count('ak-line'), 3);
  assert.strictEqual(v.text('ak-shop'), 'ZZカフェ');
  assert.strictEqual(v.els.akProblems.hidden, true);
});

test('選択肢の欄は「選択肢から選ぶ」のときだけ使え、入れた選択肢が□つきで出る', () => {
  const v = runView({});
  assert.strictEqual(v.els.akChoices1.disabled, true);
  v.type('akQ1', 'ZZきっかけ'); v.type('akKind1', 'choice'); v.type('akChoices1', '看板、SNS');
  assert.strictEqual(v.els.akChoices1.disabled, false);
  assert.deepStrictEqual(v.texts('ak-label'), ['看板', 'SNS']);
  assert.strictEqual(v.count('ak-box'), 2);
});

test('あいさつ・お礼・連絡先は入れたときだけ出る。見出しを自分で書く欄は「自分で書く」のときだけ使える', () => {
  const v = runView({});
  assert.strictEqual(v.text('ak-greeting'), null);
  assert.strictEqual(v.text('ak-thanks'), null);
  assert.strictEqual(v.text('ak-contact'), null);
  v.type('akGreeting', 'ZZあいさつ'); v.type('akThanks', 'ZZお礼'); v.type('akContact', 'ZZ連絡先');
  assert.strictEqual(v.text('ak-greeting'), 'ZZあいさつ');
  assert.strictEqual(v.text('ak-thanks'), 'ZZお礼');
  assert.strictEqual(v.text('ak-contact'), 'ZZ連絡先');
  assert.strictEqual(v.els.akTitleCustom.disabled, true);
  v.type('akTitlePreset', 'custom'); v.type('akTitleCustom', 'ZZ見出し');
  assert.strictEqual(v.els.akTitleCustom.disabled, false);
  assert.strictEqual(v.text('ak-title'), 'ZZ見出し');
});

test('入力は anketo-draft-v1 に下書きされ、開き直すと戻る(見出し・答え方・6問目も)', () => {
  const storage = {};
  const a = runView(storage);
  a.type('akTitlePreset', 'アンケートのお願い'); a.type('akQ6', 'ZZ6問目'); a.type('akKind6', 'yesno'); a.type('akShop', 'ZZ下書きの店');
  assert.ok(storage['anketo-draft-v1'].includes('ZZ下書きの店'));
  const b = runView(storage);
  assert.strictEqual(b.els.akTitlePreset.value, 'アンケートのお願い');
  assert.strictEqual(b.els.akQ6.value, 'ZZ6問目');
  assert.strictEqual(b.els.akKind6.value, 'yesno');
  assert.strictEqual(b.els.akShop.value, 'ZZ下書きの店');
});

test('壊れた下書き・知らない見出しや答え方の値でも落ちずに開く', () => {
  assert.strictEqual(runView({ 'anketo-draft-v1': '{こわれた' }).els.akTitlePreset.value, AK.TITLES[0]);
  const v = runView({ 'anketo-draft-v1': '{"titlePreset":"zzz","kind1":"zzz"}' });
  assert.strictEqual(v.els.akTitlePreset.value, AK.TITLES[0]);
  assert.strictEqual(v.els.akKind1.value, 'five');
});

test('「入力をすべて消す」はこのページの下書きだけを消し、他のページの下書きは残す', () => {
  const storage = { 'coupon-draft-v1': '{"x":1}', 'point-card-draft-v1': '{"y":1}' };
  const v = runView(storage);
  v.type('akShop', 'ZZ'); v.type('akQ1', 'ZZ質問'); v.type('akKind1', 'free');
  v.click('akClear');
  assert.strictEqual(v.els.akShop.value, '');
  assert.strictEqual(v.els.akQ1.value, '');
  assert.strictEqual(v.els.akKind1.value, 'five');
  assert.ok(!('anketo-draft-v1' in storage), '消したあとに下書きのキーが残っている');
  assert.strictEqual(storage['coupon-draft-v1'], '{"x":1}');
  assert.strictEqual(storage['point-card-draft-v1'], '{"y":1}');
});

console.log('anketo.test.js: ' + passed + ' 件すべて通過');
