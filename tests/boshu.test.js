/*
 * スタッフ募集の張り紙(/boshu)のテスト。依存パッケージなしで動かす。
 *   実行: node tests/boshu.test.js
 *
 * 前半は boshu-core.js の判断(見出し・空けた欄・性別年齢の言葉・文字数)を直接確かめる。
 * 後半は boshu.js を小さな偽の DOM で実際に動かし、紙面・下書きの保存・「入力をすべて消す」を確かめる。
 *
 * ⚠ 印刷の見た目は、このテストでは確かめていない。A4 の PDF に出して1ページに収まるかは別に測る。
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const BS = require('../public/boshu-core.js');

const PUBLIC = path.join(__dirname, '..', 'public');
const html = fs.readFileSync(path.join(PUBLIC, 'boshu.html'), 'utf8');
const view = fs.readFileSync(path.join(PUBLIC, 'boshu.js'), 'utf8');

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log('  ok  ' + name);
}

/* 本文の「書き方の例」と同じ入力 */
const base = (extra) => Object.assign({
  titlePreset: 'アルバイト募集', titleCustom: '', message: '一緒にお店をつくってくれる方を探しています',
  job: 'カフェのホール(注文・配膳・レジ)', pay: '時給1,200円', hours: '10時〜18時のうち、1日4時間から',
  days: '週2日から(土日に入れる方)', place: '', perks: '交通費支給(月1万円まで)・まかないあり',
  shop: 'カフェ山田', contact: '電話 03-0000-0000(担当 山田)', howTo: 'お電話のうえ、履歴書をお持ちください'
}, extra || {});

console.log('boshu.test.js');

// ── 組み立て ────────────────────────────────────────────
test('見出しは決まった言葉から選ぶ。知らない値は「スタッフ募集」、自分で書くときはその文字', () => {
  assert.strictEqual(BS.buildSheet(base()).title, 'アルバイト募集');
  assert.strictEqual(BS.buildSheet(base({ titlePreset: 'zzz' })).title, 'スタッフ募集');
  assert.strictEqual(BS.buildSheet(base({ titlePreset: 'custom', titleCustom: ' ホール募集 ' })).title, 'ホール募集');
  assert.strictEqual(BS.buildSheet(base({ titlePreset: 'custom', titleCustom: '' })).title, '');
});

test('表の行は決まった順で、空けた欄は出さない(働く場所が空なら5行)', () => {
  const b = BS.buildSheet(base());
  assert.deepStrictEqual(b.rows.map((r) => r.key), ['job', 'pay', 'hours', 'days', 'perks']);
  assert.deepStrictEqual(BS.buildSheet(base({ place: 'この店' })).rows.map((r) => r.key),
    ['job', 'pay', 'hours', 'days', 'place', 'perks']);
  assert.deepStrictEqual(BS.buildSheet({}).rows, []);
});

test('給与・時間は書いたとおりに出す(計算・書き換えをしない)', () => {
  const b = BS.buildSheet(base({ pay: '  時給1,200円〜(研修中1,100円)  ' }));
  assert.strictEqual(b.rows.find((r) => r.key === 'pay').value, '時給1,200円〜(研修中1,100円)');
  assert.strictEqual(b.hours, '10時〜18時のうち、1日4時間から');
});

test('書き方の例は、そのまま入れても警告が出ない', () => {
  assert.deepStrictEqual(BS.findProblems(base()), []);
});

test('仕事の内容・給与・店の名前・連絡先が空なら、それぞれ警告する', () => {
  const p = BS.findProblems({});
  for (const w of ['仕事の内容が入っていません', '給与が入っていません', '店や事務所の名前が入っていません', '連絡先が入っていません']) {
    assert.ok(p.some((m) => m.startsWith(w)), w);
  }
  assert.ok(BS.findProblems(base({ titlePreset: 'custom' })).some((m) => m.startsWith('見出しが入っていません')));
});

test('性別や年齢を限るように読める言葉は、見つけた言葉を添えて警告する', () => {
  const cases = [
    [{ titlePreset: 'custom', titleCustom: '女性スタッフ募集' }, '女性'],
    [{ message: '男性歓迎' }, '男性'],
    [{ days: '20歳まで' }, '20歳まで'],
    [{ days: '３０才以下' }, '３０才以下'],
    [{ job: 'ウェイトレス' }, 'ウェイトレス'],
    [{ perks: '若い方が活躍中' }, '若い方']
  ];
  for (const [extra, word] of cases) {
    const p = BS.findProblems(base(extra));
    const hit = p.find((m) => m.startsWith('性別や年齢を限るように読める言葉'));
    assert.ok(hit, word);
    assert.ok(hit.includes('(' + word) || hit.includes('・' + word), hit);
  }
});

test('同じ言葉が何度出ても1回だけ。年齢でない数字(週2日・時給1,200円)では出ない', () => {
  assert.deepStrictEqual(BS.findLimitingWords(BS.buildSheet(base({ job: '女性', message: '女性' }))), ['女性']);
  assert.deepStrictEqual(BS.findLimitingWords(BS.buildSheet(base())), []);
  assert.deepStrictEqual(BS.findLimitingWords(BS.buildSheet(base({ hours: '18時まで' }))), []);
});

test('店の名前・連絡先は言葉の確認に含めない(屋号に「女子」が入っていても出ない)', () => {
  assert.deepStrictEqual(BS.findLimitingWords(BS.buildSheet(base({ shop: '女子大前カフェ' }))), []);
});

test('文字数の目安を超えた欄ごとに警告し、切り詰めない。ちょうどなら出ない', () => {
  const over = { titlePreset: 'custom' }, exact = { titlePreset: 'custom' };
  const map = { title: 'titleCustom' };
  for (const k of Object.keys(BS.LIMITS)) {
    over[map[k] || k] = '国'.repeat(BS.LIMITS[k] + 1);
    exact[map[k] || k] = '国'.repeat(BS.LIMITS[k]);
  }
  const p = BS.findProblems(base(over));
  assert.strictEqual(p.filter((m) => m.includes('字あります。')).length, Object.keys(BS.LIMITS).length);
  assert.strictEqual([...BS.buildSheet(base(over)).job].length, BS.LIMITS.job + 1);
  assert.deepStrictEqual(BS.findProblems(base(exact)), []);
});

// ── ページ ──────────────────────────────────────────────
test('「送信しない」の表示が、ヘッダーと本文の両方に在る', () => {
  const header = html.slice(html.indexOf('<header'), html.indexOf('</header>'));
  assert.ok(header.includes('入力内容は送信されません'));
  assert.ok(html.includes('サーバーへ送信・保存されることはありません'));
});

test('<title> と <h1> が同じで、title は32文字以内、前半に「アルバイト・スタッフ募集」', () => {
  const title = /<title>([^<]+)<\/title>/.exec(html)[1];
  const h1 = /<h1[^>]*>([^<]+)<\/h1>/.exec(html)[1];
  assert.strictEqual(title, h1);
  assert.ok([...title].length <= 32, 'title が ' + [...title].length + ' 文字');
  assert.ok(title.startsWith('アルバイト・スタッフ募集の張り紙'));
});

test('説明文が約束した「仕事の内容・給与・働く時間・連絡先・A4」が本文に在る', () => {
  const body = html.slice(html.indexOf('<article'), html.indexOf('</article>'));
  for (const w of ['仕事の内容', '給与', '働く時間', '連絡先', 'アルバイト']) assert.ok(body.includes(w), w);
  assert.ok(html.includes('A4'));
});

test('書き方の例の各値が、本文の表にそのまま在る', () => {
  const b = BS.buildSheet(base());
  for (const w of [b.title, b.message, b.job, b.pay, b.hours, b.days, b.perks, b.shop, b.contact, b.howTo]) assert.ok(html.includes(w), w);
});

test('選べる見出しは、core の決まった4つ+「自分で書く」と同じ並び', () => {
  const sel = html.slice(html.indexOf('<select id="bsTitlePreset">'), html.indexOf('</select>'));
  const values = [...sel.matchAll(/<option value="([^"]+)">/g)].map((m) => m[1]);
  assert.deepStrictEqual(values, BS.TITLES.concat([BS.CUSTOM]));
});

test('判断しないこと(最低賃金・労働条件・契約や保険)を、入力欄のそばと本文の両方に書いている', () => {
  assert.ok(html.includes('最低賃金を下回っていないかは、このツールでは判断しません'));
  assert.ok(html.includes('募集のときに示すべき労働条件がそろっているか'));
  assert.ok(html.includes('個別の判断は労働局やハローワーク、社会保険労務士にご確認ください'));
  assert.ok(html.includes('法律で原則として認められていません(例外があります)'));
});

test('core → 画面 の順に読む。ほかのページの core は読まない', () => {
  const a = html.indexOf('<script src="/boshu-core.js"></script>');
  const b = html.indexOf('<script src="/boshu.js"></script>');
  assert.ok(a >= 0 && a < b);
  assert.strictEqual((html.match(/<script /g) || []).length, 2);
});

test('営業時間の張り紙・母屋と相互にリンクしている', () => {
  for (const f of ['eigyo-jikan.html', 'kaigyo.html']) {
    assert.ok(fs.readFileSync(path.join(PUBLIC, f), 'utf8').includes('href="/boshu"'), f + ' から /boshu へのリンクが無い');
  }
  assert.ok(html.includes('href="/eigyo-jikan"') && html.includes('href="/kaigyo"'));
});

test('母屋は「6工程」の数を変えていない(募集の張り紙は番号なしの見出しに置く)', () => {
  const hub = fs.readFileSync(path.join(PUBLIC, 'kaigyo.html'), 'utf8');
  assert.ok(!/<h2>7\./.test(hub));
  assert.ok(hub.includes('<h2>人を雇うとき、店に募集の紙を貼る</h2>'));
});

test('sitemap に /boshu が1回だけ在る', () => {
  const sm = fs.readFileSync(path.join(PUBLIC, 'sitemap.xml'), 'utf8');
  assert.strictEqual(sm.split('<loc>https://invoice-tool-kohl.vercel.app/boshu</loc>').length - 1, 1);
});

// ── boshu.js を偽の DOM で動かす ───────────────────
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
  const window = { Boshu: BS, confirm: () => true, print() {} };
  new Function('window', 'document', 'localStorage', view)(window, document, localStorage);
  const fire = (node, type) => (node.listeners[type] || []).forEach((f) => f());
  const type = (id, v) => { els[id].value = v; fire(els[id], 'input'); };
  const click = (id) => fire(els[id], 'click');
  const find = (node, cls) => {
    if (node.className === cls) return node;
    for (const c of node.children) { const hit = find(c, cls); if (hit) return hit; }
    return null;
  };
  const paper = () => els.bsSheet.children[0];
  const text = (cls) => { const n = find(paper(), cls); return n ? n.textContent : null; };
  const cell = (cls) => { const n = find(paper(), cls); return n ? n.children[1].textContent : null; };
  return { els, type, click, find, paper, text, cell };
}

test('HTML の入力欄の id は、画面が読む id と同じ(足りない欄が無い)', () => {
  const v = runView({});
  for (const id of Object.keys(v.els)) assert.ok(html.includes('id="' + id + '"'), id + ' が HTML に無い');
});

test('開いた直後は見出し「スタッフ募集」だけ。表は出さず、警告を出す', () => {
  const v = runView({});
  assert.strictEqual(v.els.bsTitlePreset.value, 'スタッフ募集');
  assert.strictEqual(v.text('bs-title'), 'スタッフ募集');
  assert.strictEqual(v.find(v.paper(), 'bs-table'), null);
  assert.strictEqual(v.text('bs-shop'), null);
  assert.strictEqual(v.els.bsProblems.hidden, false);
});

test('仕事・給与・店・連絡先を入れると紙に出て、警告が消える', () => {
  const v = runView({});
  v.type('bsJob', 'ZZホール'); v.type('bsPay', 'ZZ時給'); v.type('bsShop', 'ZZ店'); v.type('bsContact', 'ZZ電話');
  assert.strictEqual(v.cell('bs-row-job'), 'ZZホール');
  assert.strictEqual(v.cell('bs-row-pay'), 'ZZ時給');
  assert.strictEqual(v.text('bs-shop'), 'ZZ店');
  assert.strictEqual(v.text('bs-contact'), 'ZZ電話');
  assert.strictEqual(v.find(v.paper(), 'bs-row-hours'), null);
  assert.strictEqual(v.els.bsProblems.hidden, true);
});

test('任意の欄(ひとこと・時間・日数・場所・待遇・応募のしかた)は入れたときだけ出る', () => {
  const v = runView({});
  for (const c of ['bs-message', 'bs-row-hours', 'bs-row-days', 'bs-row-place', 'bs-row-perks', 'bs-howto']) assert.strictEqual(v.find(v.paper(), c), null, c);
  v.type('bsMessage', 'ZZひとこと'); v.type('bsHours', 'ZZ時間'); v.type('bsDays', 'ZZ日数');
  v.type('bsPlace', 'ZZ場所'); v.type('bsPerks', 'ZZ待遇'); v.type('bsHowTo', 'ZZ応募');
  assert.strictEqual(v.text('bs-message'), 'ZZひとこと');
  assert.strictEqual(v.cell('bs-row-hours'), 'ZZ時間');
  assert.strictEqual(v.cell('bs-row-days'), 'ZZ日数');
  assert.strictEqual(v.cell('bs-row-place'), 'ZZ場所');
  assert.strictEqual(v.cell('bs-row-perks'), 'ZZ待遇');
  assert.strictEqual(v.text('bs-howto'), 'ZZ応募');
});

test('見出しを自分で書く欄は、「自分で書く」を選んだときだけ使える', () => {
  const v = runView({});
  assert.strictEqual(v.els.bsTitleCustom.disabled, true);
  v.type('bsTitlePreset', 'custom'); v.type('bsTitleCustom', 'ZZ見出し');
  assert.strictEqual(v.els.bsTitleCustom.disabled, false);
  assert.strictEqual(v.text('bs-title'), 'ZZ見出し');
});

test('9字以上の見出しは字を小さくする(1行に収めるため)。8字までは大きいまま', () => {
  const v = runView({});
  assert.strictEqual(v.find(v.paper(), 'bs-title').textContent, 'スタッフ募集');
  v.type('bsTitlePreset', 'アルバイト・パート募集');
  assert.ok(v.find(v.paper(), 'bs-title bs-title-long'));
  v.type('bsTitlePreset', 'custom'); v.type('bsTitleCustom', '国'.repeat(BS.LONG_TITLE));
  assert.strictEqual(v.find(v.paper(), 'bs-title bs-title-long'), null);
});

test('入力は boshu-draft-v1 に下書きされ、開き直すと戻る', () => {
  const storage = {};
  const a = runView(storage);
  a.type('bsTitlePreset', 'パート募集'); a.type('bsShop', 'ZZ下書きの店');
  assert.ok(storage['boshu-draft-v1'].includes('ZZ下書きの店'));
  const b = runView(storage);
  assert.strictEqual(b.els.bsTitlePreset.value, 'パート募集');
  assert.strictEqual(b.els.bsShop.value, 'ZZ下書きの店');
  assert.strictEqual(b.text('bs-shop'), 'ZZ下書きの店');
});

test('壊れた下書き・知らない見出しの値でも落ちずに開く', () => {
  assert.strictEqual(runView({ 'boshu-draft-v1': '{こわれた' }).els.bsTitlePreset.value, BS.TITLES[0]);
  assert.strictEqual(runView({ 'boshu-draft-v1': 'null' }).els.bsTitlePreset.value, BS.TITLES[0]);
  assert.strictEqual(runView({ 'boshu-draft-v1': '{"titlePreset":"zzz"}' }).els.bsTitlePreset.value, BS.TITLES[0]);
});

test('「入力をすべて消す」はこのページの下書きだけを消し、他のページの下書きは残す', () => {
  const storage = { 'eigyo-jikan-draft-v1': '{"x":1}' };
  const v = runView(storage);
  v.type('bsShop', 'ZZ');
  v.click('bsClear');
  assert.strictEqual(v.els.bsShop.value, '');
  assert.strictEqual(v.els.bsTitlePreset.value, 'スタッフ募集');
  assert.ok(!String(storage['boshu-draft-v1'] || '').includes('ZZ'));
  assert.strictEqual(storage['eigyo-jikan-draft-v1'], '{"x":1}');
});

console.log('boshu.test.js: ' + passed + ' 件すべて通過');
