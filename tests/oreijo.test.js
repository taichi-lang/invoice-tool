/*
 * 開店祝いのお礼状(/oreijo)のテスト。依存パッケージなしで動かす。
 *   実行: node tests/oreijo.test.js
 *
 * 前半は oreijo-core.js の判断(いただいたものの書き分け・開店/開業・お返しの一文・句読点・警告)を直接確かめる。
 * 後半はページ側の読み合わせ。記事に載せた例文がツールの出力と一字違わないか、
 * 画面が参照する id がすべて HTML に在るか、紙面の位置が紙端から 10mm 以上か、母屋から辿れるか。
 *
 * ⚠ 実物のはがき・実機のプリンターでは1度も確かめていない。
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const OR = require('../public/oreijo-core.js');
const AS = require('../public/aisatsujo-core.js');

const PUBLIC = path.join(__dirname, '..', 'public');
const html = fs.readFileSync(path.join(PUBLIC, 'oreijo.html'), 'utf8');
const view = fs.readFileSync(path.join(PUBLIC, 'oreijo.js'), 'utf8');
const css = fs.readFileSync(path.join(PUBLIC, 'oreijo.css'), 'utf8');

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log('  ok  ' + name);
}

const BASE = {
  event: 'shop',
  shopName: '喫茶こもれび',
  gift: 'flower',
  giftCustom: '',
  returnGift: false,
  recipient: '',
  letterDate: '2026-10-20',
  title: '店主',
  name: '中村 太郎',
  zip: '1000001',
  address: '東京都千代田区千代田1-2-3\nサンプルビル1階',
  tel: '03-1234-5678',
  punctuation: false,
  kanji: true
};
const build = (over) => OR.buildLetter(Object.assign({}, BASE, over));
const text = (l) => l.body.join('\n');

console.log('oreijo.test.js');

// ── 文面 ─────────────────────────────────────────────
test('時候の挨拶と差出日は、開業挨拶状と同じ規則(差出日の月で1つ・令和で月まで)', () => {
  const l = build();
  assert.ok(l.body[0].startsWith('拝啓　秋冷の候'), l.body[0]);
  assert.strictEqual(l.date, '令和八年十月');
  for (let m = 1; m <= 12; m++) {
    const d = '2027-' + (m < 10 ? '0' : '') + m + '-10';
    assert.ok(build({ letterDate: d }).body[0].includes(AS.SEASONS[m] + 'の候'), m + '月');
  }
});

test('既定は句読点を打たない。本文のどこにも「、」「。」が無い', () => {
  build({ returnGift: true }).body.forEach((p) => assert.ok(!/[、。]/.test(p), p));
});

test('句読点を選ぶと、各段落が「。」で終わり、空白の区切りが「、」になる', () => {
  const l = build({ punctuation: true });
  l.body.forEach((p) => assert.ok(p.endsWith('。'), p));
  assert.ok(l.body[0].includes('秋冷の候、ますます'), l.body[0]);
});

test('拝啓で始めたら敬具で閉じる', () => {
  const l = build();
  assert.ok(l.body[0].startsWith('拝啓'));
  assert.strictEqual(l.closing, '敬具');
});

test('いただいたものごとに「〇〇を賜り」だけが変わる', () => {
  assert.ok(text(build()).includes('お祝いのお花を賜り'));
  assert.ok(text(build({ gift: 'gift' })).includes('お祝いの品を賜り'));
  assert.ok(text(build({ gift: 'money' })).includes('過分なお祝いを賜り'));
  assert.ok(text(build({ gift: 'custom', giftCustom: '立派な観葉植物' })).includes('立派な観葉植物を賜り'));
  const a = build().body, b = build({ gift: 'gift' }).body;
  assert.strictEqual(a.length, b.length);
  assert.deepStrictEqual(a.filter((p, i) => p !== b[i]).length, 1);
});

test('お祝い金でも、金額・「お金」「現金」の語は紙面に出ない', () => {
  const t = text(build({ gift: 'money' }));
  assert.ok(!/お金|現金|円|金額/.test(t), t);
});

test('「開業」を選ぶと、本文の「開店」がすべて「開業」になる', () => {
  const t = text(build({ event: 'office' }));
  assert.ok(!t.includes('開店'), t);
  assert.ok(t.includes('喫茶こもれびの開業に際しましては'), t);
  assert.ok(t.includes('無事に開業の日を'), t);
});

test('お返しの一文は、チェックしたときだけ結びの前に入る', () => {
  assert.ok(!text(build()).includes('記念の品'));
  const l = build({ returnGift: true });
  const i = l.body.findIndex((p) => p.includes('記念の品'));
  assert.ok(i > 0);
  assert.strictEqual(i, l.body.length - 2);
  assert.ok(l.body[l.body.length - 1].startsWith('まずは略儀ながら'));
});

test('宛名は「様」をつけて返す。空なら出さない', () => {
  assert.strictEqual(build({ recipient: '山田 花子' }).recipient, '山田 花子　様');
  assert.strictEqual(build().recipient, '');
});

test('住所と電話は漢数字、漢数字を外せば半角のまま', () => {
  const l = build();
  assert.strictEqual(l.address[0], '東京都千代田区千代田一ー二ー三');
  assert.strictEqual(l.tel, '電話　〇三ー一二三四ー五六七八');
  assert.strictEqual(build({ kanji: false }).address[0], '東京都千代田区千代田1ー2ー3');
});

test('すべて埋めれば、紙面に仮置きの「〇〇」は残らず、警告も無い', () => {
  const l = build({ recipient: '山田 花子' });
  const all = l.body.concat([l.date, l.shopName, l.representative, l.recipient]).join('\n');
  assert.ok(!all.includes('〇〇'), all);
  assert.deepStrictEqual(OR.findProblems(l, Object.assign({}, BASE, { recipient: '山田 花子' })), []);
});

test('空欄・読めない値・「様」の二重は警告に出る', () => {
  const input = Object.assign({}, BASE, {
    shopName: '', gift: 'custom', giftCustom: '', letterDate: '2018-01-01', zip: '12', name: '', title: '',
    address: '', recipient: '山田様'
  });
  const p = OR.findProblems(OR.buildLetter(input), input);
  assert.ok(p.includes('屋号・店名'), p);
  assert.ok(p.includes('いただいたもの'), p);
  assert.ok(p.some((s) => s.startsWith('差出日(')), p);
  assert.ok(p.includes('差出人の氏名'), p);
  assert.ok(p.includes('住所'), p);
  assert.ok(p.some((s) => s.startsWith('郵便番号(')), p);
  assert.ok(p.some((s) => s.startsWith('宛名(')), p);
});

test('お返しの要不要・金額・税の判断に触れる語を紙面に出さない', () => {
  const t = text(build({ returnGift: true, gift: 'money' }));
  assert.ok(!/税|半返し|相場|割|経費|法的|契約/.test(t), t);
});

// ── ページ ───────────────────────────────────────────
test('記事に載せた例文と書き分けの表は、ツールの出力と一字違わない', () => {
  const notes = [...html.matchAll(/<div class="note">([\s\S]*?)<\/div>/g)].map((m) =>
    [...m[1].matchAll(/<p>([\s\S]*?)<\/p>/g)].map((p) => p[1]));
  const l = build();
  assert.deepStrictEqual(notes[0], l.body.concat([l.closing, l.date]));
  const r = build({ returnGift: true });
  assert.deepStrictEqual(notes[1], [r.body[r.body.length - 2]]);
  Object.keys(OR.GIFTS).forEach((k) => {
    assert.ok(html.includes('<td>' + OR.GIFTS[k] + 'を賜り</td>'), k);
  });
});

test('記事は数字の目安(お返しの割合・何日以内)を書かない', () => {
  const article = /<article[\s\S]*<\/article>/.exec(html)[0];
  assert.ok(!/半返し|[0-9０-９一二三]+分の[0-9０-９一二三]|[0-9０-９]+日以内|[0-9０-９]+週間以内/.test(article));
});

test('画面のスクリプトが参照する id は、すべて HTML に在る', () => {
  const ids = [...view.matchAll(/\$\('([^']+)'\)/g)].map((m) => m[1]);
  assert.ok(ids.length >= 15, ids.length);
  ids.forEach((id) => assert.ok(html.includes('id="' + id + '"'), id));
});

test('共通の規則を借りるため、aisatsujo-core.js を oreijo-core.js より先に読み込む', () => {
  const a = html.indexOf('<script src="/aisatsujo-core.js">');
  const b = html.indexOf('<script src="/oreijo-core.js">');
  const c = html.indexOf('<script src="/oreijo.js">');
  assert.ok(a > 0 && a < b && b < c, [a, b, c].join(','));
});

test('title と h1 は同じで、32字以内で「開店祝いのお礼状」から始まる', () => {
  const title = /<title>([^<]+)<\/title>/.exec(html)[1];
  const h1 = /<h1[^>]*>([^<]+)<\/h1>/.exec(html)[1];
  assert.strictEqual(title, h1);
  assert.ok(title.startsWith('開店祝いのお礼状'), title);
  assert.ok([...title].length <= 32, [...title].length);
});

test('紙面の位置はすべて mm で、紙端から 10mm 以上(@page は余白0の名前付き)', () => {
  assert.ok(/@page oreijo\s*\{[^}]*size:\s*100mm 148mm;[^}]*margin:\s*0;/.test(css));
  assert.ok(!/@page\s*\{/.test(css), '名前の無い @page は A4 の設定を壊す');
  const block = /\.or-text\s*\{([^}]*)\}/.exec(css)[1];
  ['top', 'right', 'bottom', 'left'].forEach((side) => {
    const m = new RegExp('\\b' + side + ':\\s*([0-9.]+)(\\w+);').exec(block);
    assert.ok(m, side);
    assert.strictEqual(m[2], 'mm', side);
    assert.ok(Number(m[1]) >= 10, side + ' ' + m[1]);
  });
});

test('母屋 /kaigyo・開業挨拶状・sitemap から辿れ、挨拶状へ戻れる', () => {
  const hub = fs.readFileSync(path.join(PUBLIC, 'kaigyo.html'), 'utf8');
  const as = fs.readFileSync(path.join(PUBLIC, 'aisatsujo.html'), 'utf8');
  const sitemap = fs.readFileSync(path.join(PUBLIC, 'sitemap.xml'), 'utf8');
  assert.ok(hub.includes('href="/oreijo"'));
  assert.ok(as.includes('href="/oreijo"'));
  assert.ok(html.includes('href="/aisatsujo"'));
  assert.ok(sitemap.includes('<loc>https://invoice-tool-kohl.vercel.app/oreijo</loc>'));
});

test('入力を送信しない(fetch・XHR・form送信を使わない)', () => {
  const core = fs.readFileSync(path.join(PUBLIC, 'oreijo-core.js'), 'utf8');
  [view, core].forEach((src) => assert.ok(!/fetch\(|XMLHttpRequest|sendBeacon|\.submit\(/.test(src)));
  assert.ok(!/<form/.test(html));
});

console.log(passed + ' passed');
