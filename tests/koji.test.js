/*
 * 工事のお知らせ(/koji)のテスト。依存パッケージなしで動かす。
 *   実行: node tests/koji.test.js
 *
 * 前半は koji-core.js の判断(曜日・日数・時刻・前後・抜け・警告)を直接確かめる。
 * 後半は koji.js を小さな偽の DOM で実際に動かし、紙面・下書きの保存・「入力をすべて消す」を確かめる。
 *
 * ⚠ 印刷の見た目は、このテストでは確かめていない。A4 の PDF に出して1ページに収まるかは別に測る。
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const KJ = require('../public/koji-core.js');

const PUBLIC = path.join(__dirname, '..', 'public');
const html = fs.readFileSync(path.join(PUBLIC, 'koji.html'), 'utf8');
const view = fs.readFileSync(path.join(PUBLIC, 'koji.js'), 'utf8');
const core = fs.readFileSync(path.join(PUBLIC, 'koji-core.js'), 'utf8');

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log('  ok  ' + name);
}

/* 本文の「書き方の例」と同じ入力 */
const base = (extra) => Object.assign({
  titlePreset: '内装工事のお知らせ', titleCustom: '', to: '近隣の皆様へ', issueDate: '',
  name: 'カフェ開店に伴う内装工事', place: '〇〇ビル1階', startDate: '2026-12-07', endDate: '2026-12-19',
  startTime: '09:00', endTime: '18:00', offDays: '日曜日', detail: '12月7日から9日は解体のため、大きな音が出ます。',
  owner: 'カフェ山田', ownerContact: '電話 03-0000-0000', builder: '', builderContact: ''
}, extra || {});

console.log('koji.test.js');

// ── 組み立て ────────────────────────────────────────────
test('曜日は暦のとおりに出る(2026-12-07 は月、2026-12-19 は土)', () => {
  const b = KJ.buildSheet(base());
  assert.strictEqual(b.startText, '2026年12月7日(月)');
  assert.strictEqual(b.endText, '2026年12月19日(土)');
  assert.strictEqual(KJ.formatDateWd('2024-02-29'), '2024年2月29日(木)');
  assert.strictEqual(KJ.formatDateWd('2000-01-01'), '2000年1月1日(土)');
});

test('日数は最初の日と最後の日を両方数え、作業をしない日を引かない。年もまたげる', () => {
  assert.strictEqual(KJ.buildSheet(base()).days, 13);
  assert.strictEqual(KJ.buildSheet(base({ offDays: '' })).days, 13);
  assert.strictEqual(KJ.buildSheet(base({ startDate: '2026-12-28', endDate: '2027-01-08' })).days, 12);
  assert.strictEqual(KJ.buildSheet(base({ startDate: '2028-02-28', endDate: '2028-03-01' })).days, 3);
});

test('最後の日が空、または最初の日と同じなら「1日だけの工事」。最後の日は出さない', () => {
  for (const endDate of ['', '2026-12-07']) {
    const b = KJ.buildSheet(base({ endDate }));
    assert.strictEqual(b.single, true);
    assert.strictEqual(b.days, 1);
    assert.strictEqual(b.endText, '');
  }
});

test('空・暦に無い日付は空欄のまま(今日にしない)', () => {
  const b = KJ.buildSheet(base({ startDate: '2026-02-30', endDate: '' }));
  assert.strictEqual(b.startText, '');
  assert.strictEqual(b.days, null);
  assert.strictEqual(KJ.formatDateWd('2026/12/07'), '');
});

test('時刻は「9時」「8時30分」の形。片方だけなら「から」か「まで」だけ。読めない形は出さない', () => {
  assert.strictEqual(KJ.buildSheet(base()).hoursText, '9時から18時まで');
  assert.strictEqual(KJ.buildSheet(base({ startTime: '08:30', endTime: '17:05' })).hoursText, '8時30分から17時5分まで');
  assert.strictEqual(KJ.buildSheet(base({ endTime: '' })).hoursText, '9時から');
  assert.strictEqual(KJ.buildSheet(base({ startTime: '' })).hoursText, '18時まで');
  assert.strictEqual(KJ.buildSheet(base({ startTime: '', endTime: '' })).hoursText, '');
  assert.strictEqual(KJ.formatTime('24:00'), '');
  assert.strictEqual(KJ.formatTime('9時'), '');
  assert.strictEqual(KJ.formatTime('00:00'), '0時');
});

test('お知らせの日付は曜日なしで出す。空なら出さない', () => {
  assert.strictEqual(KJ.buildSheet(base({ issueDate: '2026-11-30' })).issueText, '2026年11月30日');
  assert.strictEqual(KJ.buildSheet(base()).issueText, '');
});

test('見出しは決まった4つから選ぶ。知らない値は先頭に戻す。「自分で書く」は書いたとおり', () => {
  assert.deepStrictEqual(KJ.TITLES, ['工事のお知らせ', '内装工事のお知らせ', '改装工事のお知らせ', '解体工事のお知らせ']);
  assert.strictEqual(KJ.buildSheet(base({ titlePreset: 'zzz' })).title, KJ.TITLES[0]);
  assert.strictEqual(KJ.buildSheet(base({ titlePreset: 'custom', titleCustom: ' 看板取り付け工事のお知らせ ' })).title, '看板取り付け工事のお知らせ');
  assert.strictEqual(KJ.buildSheet(base({ titleCustom: 'ZZ' })).title, '内装工事のお知らせ');
});

test('金額・祝日・届出の判定を持たない(コードに無い)', () => {
  const code = core.replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(!/amount|price|tax|holiday|祝日|届出|許可|騒音規制/i.test(code));
});

// ── 警告 ────────────────────────────────────────────────
test('そろった入力には警告を出さない(書き方の例・1日だけ・工事会社だけ)', () => {
  assert.deepStrictEqual(KJ.findProblems(base()), []);
  assert.deepStrictEqual(KJ.findProblems(base({ endDate: '', startTime: '', endTime: '', name: '', detail: '', offDays: '' })), []);
  assert.deepStrictEqual(KJ.findProblems(base({ owner: '', ownerContact: '', builder: '〇〇工務店', builderContact: '電話' })), []);
});

test('場所・最初の日が無いと知らせる。「自分で書く」で見出しが空でも知らせる', () => {
  const p = KJ.findProblems(base({ place: '', startDate: '', titlePreset: 'custom' }));
  assert.ok(p.includes('工事の場所が入っていません。'));
  assert.ok(p.includes('工事の最初の日が入っていません。'));
  assert.ok(p.some((m) => m.startsWith('見出しが入っていません。')));
});

test('名前が両方空、連絡先が両方空なら知らせる', () => {
  const p = KJ.findProblems(base({ owner: '', ownerContact: '' }));
  assert.ok(p.includes('発注した側か、工事をする会社の名前が入っていません。'));
  assert.ok(p.some((m) => m.startsWith('連絡先が1つも入っていません。')));
  // 名前は工事会社だけ、連絡先は発注側だけ、でもよい
  assert.deepStrictEqual(KJ.findProblems(base({ owner: '', builder: '〇〇工務店' })), []);
});

test('最後の日が最初の日より前なら知らせ、日数は出さない', () => {
  const input = base({ startDate: '2026-12-19', endDate: '2026-12-07' });
  assert.ok(KJ.findProblems(input).includes('工事の最後の日が、最初の日より前になっています。'));
  assert.strictEqual(KJ.buildSheet(input).days, null);
});

test('終える時刻が始める時刻と同じか前なら知らせる', () => {
  const msg = '作業を終える時刻が、始める時刻と同じか、それより前になっています。';
  assert.ok(KJ.findProblems(base({ endTime: '09:00' })).includes(msg));
  assert.ok(KJ.findProblems(base({ endTime: '08:00' })).includes(msg));
  assert.ok(!KJ.findProblems(base({ endTime: '09:01' })).includes(msg));
});

test('お知らせの日付が工事の最初の日より後なら知らせる。同じ日は知らせない', () => {
  const msg = 'お知らせの日付が、工事の最初の日より後になっています。';
  assert.ok(KJ.findProblems(base({ issueDate: '2026-12-08' })).includes(msg));
  assert.ok(!KJ.findProblems(base({ issueDate: '2026-12-07' })).includes(msg));
});

test('長すぎる欄は字数を添えて知らせる(切り詰めない)。上限ちょうどは知らせない', () => {
  const long = (n) => '国'.repeat(n);
  const over = { titlePreset: 'custom' };
  const exact = { titlePreset: 'custom' };
  const map = { title: 'titleCustom' };
  for (const k of Object.keys(KJ.LIMITS)) {
    over[map[k] || k] = long(KJ.LIMITS[k] + 1);
    exact[map[k] || k] = long(KJ.LIMITS[k]);
  }
  const p = KJ.findProblems(base(over));
  assert.strictEqual(p.filter((m) => m.includes('字あります。')).length, Object.keys(KJ.LIMITS).length);
  assert.ok(p.some((m) => m.startsWith('工事の内容が' + (KJ.LIMITS.detail + 1) + '字')));
  assert.strictEqual([...KJ.buildSheet(base(over)).place].length, KJ.LIMITS.place + 1);
  assert.deepStrictEqual(KJ.findProblems(base(exact)), []);
});

// ── ページ ──────────────────────────────────────────────
test('「送信しない」の表示が、ヘッダーと本文の両方に在る', () => {
  const header = html.slice(html.indexOf('<header'), html.indexOf('</header>'));
  assert.ok(header.includes('入力内容は送信されません'));
  assert.ok(html.includes('サーバーへ送信・保存されることはありません'));
});

test('<title> と <h1> が同じで、title は32文字以内、前半に「工事のお知らせ」', () => {
  const title = /<title>([^<]+)<\/title>/.exec(html)[1];
  const h1 = /<h1[^>]*>([^<]+)<\/h1>/.exec(html)[1];
  assert.strictEqual(title, h1);
  assert.ok([...title].length <= 32, 'title が ' + [...title].length + ' 文字');
  assert.ok(title.startsWith('工事のお知らせ'));
});

test('説明文が約束した「内装工事・改装・近隣・場所・期間・作業の時間・連絡先・曜日・日数」が本文に在る', () => {
  const body = html.slice(html.indexOf('<article'), html.indexOf('</article>'));
  for (const w of ['内装工事', '改装', '近隣', '場所', '期間', '作業の時間', '連絡先', '曜日', '日数']) assert.ok(body.includes(w), w);
});

test('書き方の例は、そのまま入れても警告が出ず、紙に出る日付・日数・時刻が本文と同じ', () => {
  const input = base();
  assert.deepStrictEqual(KJ.findProblems(input), []);
  const b = KJ.buildSheet(input);
  for (const w of [b.startText, b.endText, b.days + '日間', b.hoursText, b.detail, b.name]) assert.ok(html.includes(w), w);
});

test('選べる見出しは、core の決まった4つ+「自分で書く」と同じ並び', () => {
  const sel = html.slice(html.indexOf('<select id="kjTitlePreset">'), html.indexOf('</select>'));
  const values = [...sel.matchAll(/<option value="([^"]+)">/g)].map((m) => m[1]);
  assert.deepStrictEqual(values, KJ.TITLES.concat([KJ.CUSTOM]));
});

test('判断しないことを、入力欄のそばと本文の両方に書いている', () => {
  assert.ok(html.includes('祝日かどうかも、このツールでは判断しません'));
  assert.ok(html.includes('届出や許可が要るかどうか'));
  assert.ok(html.includes('個別の判断は工事会社や自治体、建物の管理会社にご確認ください'));
});

test('本文に「何日前に配る」の数字を書いていない(根拠を確かめていない)', () => {
  const body = html.slice(html.indexOf('<article'), html.indexOf('</article>'));
  assert.ok(!/\d+日前|1週間/.test(body.replace('何日前', '')));
});

test('core → 画面 の順に読む。ほかのページの core は読まない', () => {
  const a = html.indexOf('<script src="/koji-core.js"></script>');
  const b = html.indexOf('<script src="/koji.js"></script>');
  assert.ok(a >= 0 && a < b);
  assert.strictEqual((html.match(/<script /g) || []).length, 2);
});

test('休業のお知らせ・母屋と相互にリンクしている', () => {
  for (const f of ['kyugyo.html', 'kaigyo.html']) {
    assert.ok(fs.readFileSync(path.join(PUBLIC, f), 'utf8').includes('href="/koji"'), f + ' から /koji へのリンクが無い');
  }
  assert.ok(html.includes('href="/kyugyo"') && html.includes('href="/kaigyo"'));
});

test('母屋は「6工程」の数を変えていない(工事のお知らせは番号なしの見出しに置く)', () => {
  const hub = fs.readFileSync(path.join(PUBLIC, 'kaigyo.html'), 'utf8');
  assert.ok(!/<h2>7\./.test(hub));
  assert.ok(hub.includes('<h2>店の工事の前に、近所へ知らせるとき</h2>'));
});

test('sitemap に /koji が1回だけ在る', () => {
  const sm = fs.readFileSync(path.join(PUBLIC, 'sitemap.xml'), 'utf8');
  assert.strictEqual(sm.split('<loc>https://invoice-tool-kohl.vercel.app/koji</loc>').length - 1, 1);
});

// ── koji.js を偽の DOM で動かす ───────────────────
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
  const window = { Koji: KJ, confirm: () => true, print() {} };
  new Function('window', 'document', 'localStorage', view)(window, document, localStorage);
  const fire = (node, type) => (node.listeners[type] || []).forEach((f) => f());
  const type = (id, v) => { els[id].value = v; fire(els[id], 'input'); };
  const click = (id) => fire(els[id], 'click');
  const find = (node, cls) => {
    if (node.className === cls) return node;
    for (const c of node.children) { const hit = find(c, cls); if (hit) return hit; }
    return null;
  };
  const paper = () => els.kjSheet.children[0];
  const text = (cls) => { const n = find(paper(), cls); return n ? n.textContent : null; };
  const cell = (cls) => { const n = find(paper(), cls); return n ? n.children[1].textContent : null; };
  return { els, type, click, find, paper, text, cell };
}

test('HTML の入力欄の id は、画面が読む id と同じ(足りない欄が無い)', () => {
  const v = runView({});
  for (const id of Object.keys(v.els)) assert.ok(html.includes('id="' + id + '"'), id + ' が HTML に無い');
});

test('開いた直後は見出し「工事のお知らせ」・宛名「近隣の皆様へ」。日付は空で、今日を勝手に入れない', () => {
  const v = runView({});
  assert.strictEqual(v.els.kjTitlePreset.value, '工事のお知らせ');
  assert.strictEqual(v.els.kjTo.value, '近隣の皆様へ');
  assert.strictEqual(v.els.kjStartDate.value, '');
  assert.strictEqual(v.text('kj-title'), '工事のお知らせ');
  assert.strictEqual(v.text('kj-to'), '近隣の皆様へ');
  assert.strictEqual(v.text('kj-issue'), null);
  assert.strictEqual(v.els.kjProblems.hidden, false);
});

test('期間・時刻・連絡先を入れると表に出て、警告が消える', () => {
  const v = runView({});
  v.type('kjPlace', 'ZZビル1階'); v.type('kjStartDate', '2026-12-07'); v.type('kjEndDate', '2026-12-19');
  v.type('kjStartTime', '09:00'); v.type('kjEndTime', '18:00');
  v.type('kjOwner', 'ZZ店'); v.type('kjOwnerContact', 'ZZ電話');
  assert.strictEqual(v.cell('kj-row-place'), 'ZZビル1階');
  assert.strictEqual(v.cell('kj-row-period'), '2026年12月7日(月)から\n2026年12月19日(土)まで(13日間)');
  assert.strictEqual(v.cell('kj-row-hours'), '9時から18時まで');
  assert.strictEqual(v.text('kj-sign-name'), 'ZZ店');
  assert.strictEqual(v.text('kj-sign-contact'), 'ZZ電話');
  assert.strictEqual(v.find(v.paper(), 'kj-builder'), null);
  assert.strictEqual(v.els.kjProblems.hidden, true);
});

test('1日だけの工事は「工事の日」として1行で出る', () => {
  const v = runView({});
  v.type('kjStartDate', '2026-12-07');
  assert.strictEqual(v.find(v.paper(), 'kj-row-period').children[0].textContent, '工事の日');
  assert.strictEqual(v.cell('kj-row-period'), '2026年12月7日(月)');
});

test('任意の欄(工事の名前・時間・しない日・内容・工事会社)は入れたときだけ出る', () => {
  const v = runView({});
  for (const c of ['kj-row-name', 'kj-row-hours', 'kj-row-off', 'kj-row-detail', 'kj-builder']) assert.strictEqual(v.find(v.paper(), c), null, c);
  v.type('kjName', 'ZZ工事'); v.type('kjOffDays', 'ZZ日曜'); v.type('kjDetail', 'ZZ内容'); v.type('kjBuilder', 'ZZ工務店');
  assert.strictEqual(v.cell('kj-row-name'), 'ZZ工事');
  assert.strictEqual(v.cell('kj-row-off'), 'ZZ日曜');
  assert.strictEqual(v.cell('kj-row-detail'), 'ZZ内容');
  assert.ok(v.find(v.paper(), 'kj-builder'));
});

test('見出しを自分で書く欄は、「自分で書く」を選んだときだけ使える', () => {
  const v = runView({});
  assert.strictEqual(v.els.kjTitleCustom.disabled, true);
  v.type('kjTitlePreset', 'custom'); v.type('kjTitleCustom', 'ZZ見出し');
  assert.strictEqual(v.els.kjTitleCustom.disabled, false);
  assert.strictEqual(v.text('kj-title'), 'ZZ見出し');
});

test('入力は koji-draft-v1 に下書きされ、開き直すと戻る(宛名を消した状態も)', () => {
  const storage = {};
  const a = runView(storage);
  a.type('kjTitlePreset', '解体工事のお知らせ'); a.type('kjTo', ''); a.type('kjOwner', 'ZZ下書きの店');
  assert.ok(storage['koji-draft-v1'].includes('ZZ下書きの店'));
  const b = runView(storage);
  assert.strictEqual(b.els.kjTitlePreset.value, '解体工事のお知らせ');
  assert.strictEqual(b.els.kjTo.value, '');
  assert.strictEqual(b.text('kj-to'), null);
  assert.strictEqual(b.els.kjOwner.value, 'ZZ下書きの店');
});

test('壊れた下書き・知らない見出しの値でも落ちずに開く', () => {
  assert.strictEqual(runView({ 'koji-draft-v1': '{こわれた' }).els.kjTitlePreset.value, KJ.TITLES[0]);
  assert.strictEqual(runView({ 'koji-draft-v1': 'null' }).els.kjTo.value, '近隣の皆様へ');
  assert.strictEqual(runView({ 'koji-draft-v1': '{"titlePreset":"zzz"}' }).els.kjTitlePreset.value, KJ.TITLES[0]);
});

test('「入力をすべて消す」はこのページの下書きだけを消し、他のページの下書きは残す', () => {
  const storage = { 'kyugyo-draft-v1': '{"x":1}' };
  const v = runView(storage);
  v.type('kjOwner', 'ZZ');
  v.click('kjClear');
  assert.strictEqual(v.els.kjOwner.value, '');
  assert.strictEqual(v.els.kjTo.value, '近隣の皆様へ');
  assert.ok(!String(storage['koji-draft-v1'] || '').includes('ZZ'));
  assert.strictEqual(storage['kyugyo-draft-v1'], '{"x":1}');
});

console.log('koji.test.js: ' + passed + ' 件すべて通過');
