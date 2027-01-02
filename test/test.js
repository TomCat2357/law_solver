// 判定部分の試験。実行: node test/test.js
// index.html の「画面」より前（判定ロジック）だけを取り出して動かす。追加のインストールは要らない。
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const all = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8').match(/<script>([\s\S]*)<\/script>/)[1];
new vm.Script(all); new vm.Script(fs.readFileSync(path.join(__dirname, '..', 'code.gs'), 'utf8'));          // 画面とサーバーも、文法の誤りだけは調べる
const src = all.split('// ═════════ 画面 ═════════')[0];
const box = vm.createContext({ TextDecoder });
vm.runInContext(src.replace('"use strict";', '') + '\n;globalThis.X = { norm, parseDoc, totsugo, numbers, parseCond, parseDate, nparser, solve, buildModel, buildNumModel, buildQuestions, buildPrompts, buildNumPrompts, buildBatch, decodeText, readAnswers, verifyAnswer, verifyRule, verifyNum, misread: typeof misread === "undefined" ? null : misread, consts, probe, numSmt, numExample, toSmt, nearNames, refine, mergeRows, premOk, findUnit, sourceOf: typeof sourceOf === "undefined" ? null : sourceOf, nameParts: typeof nameParts === "undefined" ? null : nameParts, wordParts, inOrder: typeof inOrder === "undefined" ? null : inOrder, hasWords: typeof hasWords === "undefined" ? null : hasWords, numReads, aiTodo: typeof aiTodo === "undefined" ? null : aiTodo, tableFixes: typeof tableFixes === "undefined" ? null : tableFixes, example, egovRef, egovText, egovRead, egovDiff, egovName, egovNote, mark, tally: typeof tally === "undefined" ? null : tally, buildReport: typeof buildReport === "undefined" ? null : buildReport, buildReview: typeof buildReview === "undefined" ? null : buildReview, SAMPLE, SAMPLE2, ' + ['newHist', 'histRead', 'stepAdd', 'stepGet', 'stepDrop', 'queue', 'writeWork', 'needs', 'snapOf', 'blank', 'titleOf', 'rewind', 'docOf', 'strayRows', 'rowsByDoc', 'dropRows', 'splitTable', 'unitsFor', 'blocks', 'ruleErrors', 'numErrors', 'mends'].map(function (k) { return k + ': typeof ' + k + ' === "undefined" ? null : ' + k; }).join() + ' };', box);
const X = box.X;

const doc = function (text, o) { return Object.assign({ id: 'A', title: '甲市補助金交付要綱', text: text, prev: '', check: true }, o); };
const run = function () { return X.totsugo([].slice.call(arguments)); };
const line = function (f) { return [f.level, f.doc, f.at, f.kind, f.target].join(' / '); };
const found = function (r) { return Array.from(r.findings, line); };
/** 指摘が、ちょうどこの一覧と同じであること */
const only = function (r, list) { assert.deepStrictEqual(found(r).sort(), list.slice().sort()); };
/** 別の環境で作られたオブジェクトを、比べられる形にする */
const plain = function (x) { return JSON.parse(JSON.stringify(x)); };
let ng = 0, n = 0;
const test = function (name, fn) { n++; try { fn(); console.log('  ok  ' + name); } catch (e) { ng++; console.log('  NG  ' + name + '\n      ' + String(e.message).split('\n').join('\n      ')); } };

console.log('条文の読み取り');
test('漢数字の条・項・号を読む', function () {
  const r = run(doc('（目的）\n第一条　この要綱は、必要な事項を定める。\n（対象）\n第二条　前条の規定による。\n２　次のとおりとする。\n一　あ\n二　い\n第二条の二　第二条第二項第三号及び第十二条の規定による。'));
  assert.strictEqual(r.stats.articles.A, 3);
  only(r, ['誤り / A / 第2条の2 / 引用先なし / 第2条第2項第3号', '誤り / A / 第2条の2 / 引用先なし / 第12条']);
});
test('「第三条の一部」を枝番号と読まない', function () { assert.strictEqual(X.norm('第三条の一部、第二十一条の三第一項'), '第3条の一部、第21条の3第1項'); });
test('目次の「附則」で本則が消えない', function () {
  const r = run(doc('目次\n第１章　総則（第１条・第２条）\n附則\n第１章　総則\n（目的）\n第１条　この要綱は、あ。\n第２条　前条による。\n附　則\nこの要綱は、公布の日から施行する。'));
  assert.strictEqual(r.stats.articles.A, 2); only(r, []);
});
test('見出しが条番号の後ろにある書き方を読む', function () {
  const d = X.parseDoc(doc('第１条（目的）　この要綱は、あ。\n第２条（対象）\n対象は、いとする。\n第３条　（額）額は、うとする。'));
  assert.deepStrictEqual(Array.from(d.arts, function (a) { return a.key + a.caption + ':' + a.paras[0].text; }), ['1目的:この要綱は、あ。', '2対象:対象は、いとする。', '3額:額は、うとする。']);
});
test('表の欄の「別記様式第一号」「第二条（見出しを含む。）」で、後の条を読み落とさない', function () {
  const f = '附　則\nこの規則は、公布の日から施行する。\n別記様式第一号（第一条関係）\n別記様式第二号（第一条関係）';
  const r = run(doc('第一条　標識の種類及び様式は、次の表のとおりとする。\n種類\n様式\n牛\n別記様式第一号\n馬\n別記様式第二号\n第二条　第三条による。\n第三条　い。\n' + f));
  assert.strictEqual(r.stats.articles.A, 3); only(r, []);
  const d = X.parseDoc(doc('（準用）\n第一条　次の表の上欄に掲げる規定中同表の中欄に掲げる字句は、同表の下欄に掲げる字句に読み替えるものとする。\n第一条の二（見出しを含む。）\n甲\n乙\n第一条の三\n丙\n丁\n（あ）\n第二条　い。'));
  assert.deepStrictEqual(Array.from(d.arts, function (a) { return a.key; }), ['1', '2']);
});
test('片仮名の法律の「第二条ノ二」「第三条及第四条　削除」を読む', function () {
  const d = X.parseDoc(doc('第一条　ア\n第二条　イ\n第二条ノ二　ウ\n第三条及第四条　削除\n第五条　第二条ノ二ニ依ル'));
  assert.deepStrictEqual(Array.from(d.arts, function (a) { return a.key; }), ['1', '2', '2の2', '3', '4', '5']);
});
test('「二及び三　削除」の号、「㉑」の項、表の備考の後の号、見出しのない条の読替え表を読む', function () {
  const at = function (t) { return Array.from(X.parseDoc(doc(t)).units, function (u) { return u.at + ':' + Array.from(u.para.items, function (i) { return i.n; }); }); };
  assert.deepStrictEqual(at('第一条　次のとおりとする。\n一　あ\n二及び三　削除\n四　い\n五から七まで　削除\n八　う'), ['第1条:1,2,3,4,5,6,7,8']);
  const c = Array.from({ length: 21 }, function (_, i) { return i + 1; }), m = function (k) { return k < 21 ? String.fromCharCode(0x245f + k) : '㉑'; };
  assert.strictEqual(at(c.map(function (k) { return (k === 1 ? '第一条' : m(k)) + '　あ。'; }).join('\n')).length, 21);
  assert.deepStrictEqual(at('第一条　次のとおりとする。\n一　容器は、次の表のとおりとすること。\n材料\n条件\n甲\n条件一\n備考\n一　この表において「条件一」とは、いをいう。\n二　容器の表面に、うを表示すること。\n三　え。'), ['第1条:1,2,3']);
  assert.deepStrictEqual(at('第一条　次の表の上欄に掲げる規定中同表の中欄に掲げる字句は、それぞれ同表の下欄に掲げる字句に読み替えるものとする。\n第一条の二\n甲\n乙\n第二条　い。'), ['第1条:', '第2条:']);
});
test('章の見出しが前の条に混ざらない', function () { assert.strictEqual(X.parseDoc(doc('第１条　あ。\n第２章　雑則\n第２条　い。')).units[0].para.text, 'あ。'); });
test('まとめて削除された条を欠番にしない', function () {
  only(run(doc('第１条　あ。\n第２条から第４条まで　削除\n第５条　第１条による。')), []);
  only(run(doc('第１条　あ。\n第２条及び第３条　削除\n第４条　第３条による。')), ['誤り / A / 第4条 / 引用先なし / 第3条']);
});
/** 条ごとの「番号:項ごとの号の数」 */
const shape = function (t) { return Array.from(X.parseDoc(doc(t)).arts, function (a) { return a.key + ':' + a.paras.map(function (p) { return p.items.length; }).join(); }); };
test('表の行の「別表第一（十三）項ロ」は、別表の見出しではない', function () {
  assert.deepStrictEqual(shape('第1条　次の表のとおり。\n区分\t設備\n別表第一（十三）項ロに掲げる防火対象物\t甲\n第2条　あ。'), ['1:0', '2:0']);
  assert.deepStrictEqual(shape('第1条　次の表のとおり。\n別表第1（い）欄（2）項に掲げる建築物\t甲\n第2条　あ。'), ['1:0', '2:0']);
  assert.deepStrictEqual(Array.from(X.parseDoc(doc('第1条　あ。\n別表第1（第1条関係）\n甲\n別表第2 甲の事務（第1条関係）\n乙')).zones), ['別表1', '別表2']);
});
test('本文が「か・は」で始まる条も読み、折返しの「第3条　の規定」は条にしない', function () {
  assert.deepStrictEqual(shape('第1条　あ。\n（かまど）\n第2条　かまどは、い。\n第3条　はりには、う。'), ['1:0', '2:0', '3:0']);
  assert.deepStrictEqual(shape('第1条　あ。\n第2条　前条の届出をした者は、\n第3条　の規定により\n届け出る。'), ['1:0', '2:0']);
  assert.deepStrictEqual(shape('第1条　あ。\n第2条の表は、次のとおりとする。\n第2条の規定による。'), ['1:0']);
});
test('「乃至」と枝番の範囲の削除を読む', function () {
  assert.deepStrictEqual(shape('第1条　あ。\n第2条乃至第4条　削除\n第5条　い。'), ['1:0', '2:0', '3:0', '4:0', '5:0']);
  assert.deepStrictEqual(shape('第1条　あ。\n第1条の2の3から第1条の2の5まで　削除\n第2条　い。'), ['1:0', '1の2の3:0', '1の2の4:0', '1の2の5:0', '2:0']);
  assert.deepStrictEqual(shape('第1条　あ。\n第2条から第4条の2まで　削除\n第5条　い。'), ['1:0', '2:0', '3:0', '4:0', '4の2:0', '5:0']);
});
test('「②」で始まる項を読み、「①」から始まる号は号のまま', function () {
  assert.deepStrictEqual(shape('第1条　あ。\n②　前項の規定による。\n一　い\n③　う。\n第2条　え。\n附　則\n第1条　お。'), ['1:0,1,0', '2:0']);
  assert.deepStrictEqual(shape('第1条　次のとおり。\n①　あ\n②　い'), ['1:2']);
  assert.deepStrictEqual(shape('第1条　次のとおり。\n(1)　あ\n①　い\n②　う\n(2)　え'), ['1:2']);
  assert.deepStrictEqual(shape('第1条　次の表のとおり。\n区分\t数\n②　前項の表は、い。'), ['1:0,0']);
});
test('表の中や備考で数え直した番号は、号や項にしない', function () {
  assert.deepStrictEqual(shape('第1条　次の表の区分による。\n区分\t事項\n一　収集年月日\n二　運搬量\n２　前項の帳簿は、次の各号による。\n一　あ\n二　い\n第2条　う。'), ['1:0,2', '2:0']);
  assert.deepStrictEqual(shape('第1条　次のとおりとする。\n一　次の表による。\n区分\t数\n一　この表において、甲とは、あをいう。\n二　この表において、乙とは、いをいう。\n二　う\n三　え'), ['1:3']);
  assert.deepStrictEqual(shape('第1条　帳簿は、次の各号による。\n一　次の表の区分による。\n１　事業場の名称\n２　運搬年月日\n１　処分年月日\n２　処分量\n二　あ\n２　前項による。'), ['1:2,0']);
  assert.deepStrictEqual(shape('第1条　あ。\n２　額は、次の表のとおりとする。\n区分\t額\n備考\n１　この表において甲とは、あをいう。\n２　この表において乙とは、次の各号による。\n(1)　い\n(2)　う\n３　この表は、え。\n３　前項による。'), ['1:0,0,0']);
});
test('表の後の号と項は読む', function () {
  assert.deepStrictEqual(shape('第1条　額は、次のとおりとする。\n区分\n備考　面積とは、次の各号による。\n(1)　あ\n(2)　い\n(1)　本則の号\n(2)　う'), ['1:2']);
  assert.deepStrictEqual(shape('第1条　あ。\n２　額は、次のとおりとする。\n区分\n備考\n１　この表の甲とは、あをいう。\n２　この表の乙とは、いをいう。\n３　市長は、前項の額を減額することができる。\n第2条　う。'), ['1:0,0,0', '2:0']);
  assert.deepStrictEqual(shape('第1条　次の各号による。\n一　次の表の区分による。\n区分\t数\n二　「甲」とあるのは「乙」と読み替えるものとする。\n三　あ\n四　い\n第2条　う。'), ['1:4', '2:0']);
  assert.deepStrictEqual(shape('第1条　次の表のとおりとする。\n区分\t数\n２　前項の表は、次に掲げる。\n一　あ'), ['1:0,1']);
});
test('例規集のページ末尾の「条項目次」は別表や様式と読まない', function () {
  const d = X.parseDoc(doc('第１条　この要綱は、あ。\n別表第１(第１条関係)\n額\n甲市補助金交付要綱\n条項目次\n沿革\n　本則\n第１条(趣旨)\n　附　則\n附則(令和７年条例第１号)\n別表第１(第１条関係)\n別表第２及び別表第３　削除\n読み上げる'));
  assert.deepStrictEqual(Array.from(d.zones), ['別表1']); assert.strictEqual(d.arts.length, 1); assert.strictEqual(d.fu, 0);
});
test('「別表第４から別表第７まで　削除」の途中の別表も読む', function () {
  assert.deepStrictEqual(Array.from(X.parseDoc(doc('第１条　別表第５による。\n別表第３(第１条関係)\n甲\n別表第４から別表第７まで　削除\n様式第２号及び様式第３号　削除')).zones), ['別表3', '別表4', '別表5', '別表6', '別表7', '様式2', '様式3']);
});
test('タブ区切りと段落内改行を読む', function () { assert.strictEqual(run(doc('第１条\tあ。\r第２条\tい。')).stats.articles.A, 2); });
test('条を1つも読めない文書は「点検できていない」と出す', function () {
  only(run(doc('１　目的\nこの要領は、あ。')), ['誤り / A / 全体 / 読み取り / 条']);
  only(run(doc('第１条　条例第９条による。'), doc('目的　あ', { id: '条例', title: '甲市条例', check: false })), ['誤り / 条例 / 全体 / 読み取り / 条']);
});
test('枝番のある号を区別する', function () {
  const t = '第１条　次のとおり。\n(1)　あ\n(1)の２　い\n(2)　う\n第２条　前条第１号の２による。';
  only(run(doc(t)), []); only(run(doc(t.replace('前条第１号の２', '前条第１号の３'))), ['誤り / A / 第2条 / 引用先なし / 第1条第1号の3']);
});
test('項・号の番号の飛びを知らせる', function () {
  only(run(doc('第１条　あ。\n３　い。\n第２条　次のとおり。\n(1)　う\n(3)　え')), ['要確認 / A / 第1条 / 条番号 / 第3項', '要確認 / A / 第2条 / 条番号 / 第3号']);
});
test('附則の項も点検する（本則の引用は要確認）', function () {
  const r = run(doc('第１条　あ。\n附　則\n１　この要綱は、公布の日から施行する。\n２　第９条の規定は、なお従前の例による。\n附　則（令和５年）\nこの要綱は、第８条による。'));
  only(r, ['要確認 / A / 附則第2項 / 引用先なし / 第9条', '要確認 / A / 附則（2番目） / 引用先なし / 第8条']);
});

test('例規集の書き方（半角の括弧、改正履歴、末尾の一覧）を読む', function () {
  const r = run(doc('(趣旨)\n第１条　この要綱は、甲市規則(昭和35年規則第23号。以下「規則」という。)による。\n(令７告示188・一部改正)\n(額)\n第２条　額は、規則及び別表のとおりとする。\n附　則\nこの要綱は、公布の日から施行する。\n別表(第２条関係)\n区分　額\n甲市補助金交付要綱\n第１条(趣旨)\n第２条(額)\n附則\n別表(第２条関係)\n体系情報\n沿革情報'));
  only(r, []); assert.strictEqual(r.docs[0].arts[0].caption, '趣旨'); assert.strictEqual(r.docs[0].arts[0].full.indexOf('一部改正'), -1); assert.strictEqual(r.docs[0].alias['規則'], '外部');
});
test('「一」の下の「(1)」を、別の号と数えない', function () { assert.strictEqual(X.parseDoc(doc('第一条　次のとおり。\n一　あ\n(1)　い\n(2)　う\n二　え')).arts[0].paras[0].items.length, 2); });
test('途中の改正附則は点検せず、最初と最後を点検する', function () {
  only(run(doc('第１条　あ。\n附　則\n第７条による。\n附　則\n第８条による。\n附　則\n第９条による。')), ['要確認 / A / 附則 / 引用先なし / 第7条', '要確認 / A / 附則（3番目） / 引用先なし / 第9条']);
});

test('D1-Law形式の改正履歴「追加〔平成25年条例28号〕」を、本文に混ぜない', function () {
  const H = '〔平成25年条例28号〕', d = X.parseDoc(doc('第１条　あ。\n追加' + H + '\n２　い。一部改正〔平成13年条例２号・25年28号〕\n第２条　次のとおり。\n(1)　う\n(2)　削除' + H + '\n旧第３条繰上・一部改正' + H + '\n第３条　削除' + H + '\n第４条　え〔お〕。'));
  assert.deepStrictEqual(Array.from(d.arts, function (a) { return a.key + ':' + a.full; }), ['1:あ。い。', '2:次のとおり。う削除', '3:削除', '4:え〔お〕。']);
});
test('読替え表の行を、この文書の条や引用として読まない', function () {
  const T = '（読替え）\n第２条　条例第43条第１項の規定により手続を行う場合の技術的読替えは、次の表のとおりとする。\n左欄\t中欄\t右欄\n第６条の２第１項\t事業者\t都市計画決定権者\n第７条\t前条\t第６条の２\n第３条\t別表第１\t別表第２\n別表第１\t第８条関係\t第９条関係\n';
  const r = run(doc('（趣旨）\n第１条　あ。\n' + T + '２　前項の規定による。\n（委任）\n第３条　前条第２項による。\n附　則\nこの規則は、公布の日から施行する。'));
  only(r, []); assert.deepStrictEqual(Array.from(r.docs[0].arts, function (a) { return a.key + '-' + a.paras.length; }), ['1-1', '2-2', '3-1']); assert.strictEqual(r.docs[0].zones.length, 0);
});

test('「読み替える」と書かず「右欄に掲げる字句とする」と書く表も、読替え表とみなす', function () {
  const r = run(doc('（趣旨）\n第１条　あ。\n（特例）\n第２条　条例第43条第１項の手続を行う場合における次の表の左欄に掲げる条例の規定の適用については、当該規定の同表の中欄に掲げる字句は、それぞれ同表の右欄に掲げる字句とする。\n左欄\n\t\n中欄\n第６条の３第１項各号列記以外の部分\n\t\n事業者\n第７条第１項第１号\n\t\n前項第１号\n第９条第１項\n一部改正〔平成25年規則33号〕\n（委任）\n第３条　前条による。'));
  only(r, []); assert.deepStrictEqual(Array.from(r.docs[0].arts, function (a) { return a.key; }), ['1', '2', '3']);
});
test('改正履歴が2つ並んでいても除く', function () { assert.strictEqual(X.parseDoc(doc('第１条　あ。\n追加〔平成25年規則33号〕、一部改正〔平成28年規則12号・令和３年９号〕')).arts[0].full, 'あ。'); });
test('表の後に、見出しのない条が続いても読む', function () {
  ['次の表の上欄に掲げる区分に応じ、同表の下欄に掲げる額とする。', '技術的読替えは、次の表のとおりとする。'].forEach(function (t) {
    assert.deepStrictEqual(Array.from(X.parseDoc(doc('（基準）\n第１条　基準は、' + t + '\n第９条\tい\nあ\tう\n第２条　前条による。')).arts, function (a) { return a.key; }), ['1', '2']);
  });
});

console.log('引用の行き先');
const missing = function (r) { return found(r).filter(function (x) { return /引用先なし/.test(x); }); };
/** 甲法と甲法施行令を登録して、条例を点検する */
const lawSet = function (text) { return run(doc('第１条　あ。\n第２条　い。', { id: '法', title: '甲の保護に関する法律', check: false }), doc('第１条　う。', { id: '令', title: '甲の保護に関する法律施行令', check: false }), doc(text, { id: 'A', title: '甲市甲の保護条例' })); };
const to = function (r) { return Array.from(r.every, function (e) { return e.raw + '→' + e.to.split('（')[0].trim(); }); };
test('定義の括弧が入れ子でも、略称を登録した法律に結びつける', function () {
  const head = '第１条　甲の保護に関する法律（平成15年法律第57号。乙の手続における番号の利用に関する法律（平成25年法律第27号）第30条を含む。以下「法」という。）の施行。\n第２条　';
  only(lawSet(head + '法第２条による。'), []);
  only(lawSet(head + '法第999条による。'), ['誤り / A / 第2条 / 引用先なし / 法第999条']);
});
test('「以下」のない「第N条において「令」という」も略称にする（定義語の点検には入れない）', function () {
  const head = '第１条　あ。\n第２条　甲の保護に関する法律施行令（平成15年政令第507号。第２条において「令」という。）の例による。\n第３条　';
  only(lawSet(head + '令第１条による。'), []);
  only(lawSet(head + '令第９条による。'), ['誤り / A / 第3条 / 引用先なし / 令第9条']);
});
test('「この条において」の略称は、その条の中だけで使い、文書全体の略称を上書きしない', function () {
  const t = '第１条　甲の保護に関する法律（以下「法」という。）の施行。\n第２条　乙法（以下この条において「法」という。）第９条による。\n第３条　法第９条による。';
  only(lawSet(t), ['誤り / A / 第3条 / 引用先なし / 法第9条']);
});
test('別表の中で定義した略称は、その別表の中だけで使う', function () {
  const t = '第１条　甲の保護に関する法律施行令（以下「令」という。）の施行。\n第２条　令第９条による。\n別表第１（第２条関係）\n乙法施行令（以下「令」という。）第９条に規定する物';
  assert.deepStrictEqual(missing(lawSet(t)), ['誤り / A / 第2条 / 引用先なし / 令第9条']);
});
test('番号の付いた「…に関する法律」の末尾を、略称「法」と読まない', function () {
  const head = '第１条　甲の保護に関する法律（以下「法」という。）の施行。\n第２条　';
  only(lawSet(head + '丙に関する法（平成3年法律第77号）第9条による。'), []);
  only(lawSet(head + '法第9条による。'), ['誤り / A / 第2条 / 引用先なし / 法第9条']);
});
test('「同法」の先行詞を「 」の中や、法令番号の「法律」から取らない', function () {
  const head = '第１条　甲の保護に関する法律（以下「法」という。）の施行。\n第２条　';
  only(lawSet(head + '法第１条に規定する者（乙法（平成３年法律第１号）第２条中「丙法」とあるものを除く。）又は同法第９条による。'), []);
  only(lawSet(head + '法第１条中「丙法」の規定にかかわらず、同法第９条による。'), ['誤り / A / 第2条 / 引用先なし / 法第9条']);
  only(lawSet(head + '丁に関する法律第２条に規定する者（同法第９条の者に限る。）による。'), []);
});
test('「同条例」を「同条」と読まない', function () { assert.deepStrictEqual(to(run(doc('第１条　あ。\n第２条　前条の規定を同条例において準用する。'))), ['前条→A 第1条']); });
test('法令番号の後に同じ括弧の中で出る条は、その法律の条', function () {
  only(run(doc('第１条　乙法（平成３年法律第７７号。第３２条を除く。）による。')), []);
  only(run(doc('第１条　乙の事業（平成３年度。第３２条を除く。）による。')), ['誤り / A / 第1条 / 引用先なし / 第32条']);
});
test('「条約」「皇室典範」の条を、この文書の条と読まない', function () { only(run(doc('第１条　乙の条約第９条及び皇室典範第８条による。\n第２条　第９条による。')), ['誤り / A / 第2条 / 引用先なし / 第9条']); });
test('定義していない「令」は行き先不明にして、ほかの呼び名を定義した文書では1回だけ知らせる', function () {
  const r = lawSet('第１条　甲の保護に関する法律（以下「法」という。）の施行。法第１条による。\n第２条　令第９９条及び第１００条による。\n第３条　令第１条による。');
  only(r, ['要確認 / A / 第2条 / 引用先なし / 「令」']); assert.strictEqual(r.findings[0].hint, '甲の保護に関する法律施行令');
  assert.deepStrictEqual(Array.from(r.every, function (e) { return e.state; }), ['照合', '不明', '不明', '不明']);
  assert.strictEqual(r.every[1].to, '（行き先不明：「令」の定義が見当たりません）');
});
test('呼び名を1つも定義していなければ知らせない。「…に関する政令」は未登録の法令で、定義した「法」は照合する', function () {
  const r = run(doc('第１条　令第９条による。\n第２条　乙に関する政令第９条及び丙に関する条例第８条による。'));
  only(r, []); assert.deepStrictEqual(Array.from(r.every, function (e) { return e.state; }), ['不明', '未登録', '未登録']);
  only(run(doc('第１条　第９条の規定による。\n第２条　この要綱第８条による。')), ['誤り / A / 第1条 / 引用先なし / 第9条', '誤り / A / 第2条 / 引用先なし / 第8条']);
});
/** 引用ごとの「表記→引用先の条項」 */
const dest = function (text) { return Array.from(run(doc(text)).every, function (e) { return e.raw + '→' + e.label; }); };
const three = '第１条　あ。\n２　い。\n３　う。\n４　え。\n第２条　';
test('括弧の中の引用は、括弧の後の引用に引き継がない（入れ子、「 」の中の括弧、閉じ忘れ）', function () {
  only(run(doc(three + '第１条第３項（前条において読み替えて準用する場合（第２条を含む。）を含む。）、第４項の規定による。')), []);
  only(run(doc(three + '第１条第３項（「（」とあるものを除き、前条を含む。）、第４項による。')), []);
  only(run(doc(three + '第１条第３項（前条を含む。）、第５項による。')), ['誤り / A / 第2条 / 引用先なし / 第1条第5項']);
  only(run(doc(three + '第１条第３項）及び（前条、第４項による。')), []);
});
test('「本文」「各号」「イ」「の規定」などが間に入っても、引用の並びとして続ける', function () {
  const t = '第１条　あ。\n一　い\n二　う\n２　え。\n３　お。\n第２条　';
  assert.deepStrictEqual(dest(t + '第１条第１項第１号イ又は第２号による。'), ['第1条第1項第1号→第1条第1項第1号', '第2号→第1条第2号']);
  only(run(doc(t + '第１条第２項本文及び第３項並びに第１条第１項各号又は第３項の規定及び第２項による。')), []);
  only(run(doc(t + '第１条第２項本文及び第５項による。')), ['誤り / A / 第2条 / 引用先なし / 第1条第5項']);
});
test('括弧の中の裸の項・号は、括弧の直前の引用か、この条の、ある方。どちらにもなければ行き先不明', function () {
  const t = '第１条　あ。\n一　い\n二　う\n三　え\n第２条　';
  assert.deepStrictEqual(dest(t + '第１条第１号から第２号まで（第３号を除く。）による。'), ['第1条第1号→第1条第1号', '第2号→第1条第2号', '第3号→第1条第3号']);
  assert.deepStrictEqual(dest(t + '次に掲げる。\n一　第１条の届出（第１号を除く。）\n二　第１条（第２号を除く。）'), ['第1条→第1条', '第1号→第2条第1号', '第1条→第1条', '第2号→第1条第2号']);
  const r = run(doc(t + '次に掲げる。\n一　第１条第１号（第９号を除く。）'));
  only(r, []); assert.strictEqual(r.every[1].state, '不明');
  only(run(doc(t + '第１条第９号（第３号を除く。）による。')), ['誤り / A / 第2条 / 引用先なし / 第1条第9号']);
});
test('「の規定」の後の条は前の法令に引き継がず、項は前の引用にあるときだけ引き継ぐ', function () {
  const head = '第１条　甲の保護に関する法律（以下「法」という。）の施行。法第１条による。\n第２条　あ。\n第３条　';
  only(lawSet(head + '法第１条の規定並びに第２条の規定による。'), []);
  only(run(doc('第１条　あ。\n第２条　い。\n第３条　え。\n２　第２条の規定並びに第１条の規定又は第２項の規定による。\n第４条　お。')), []);
});
test('準用の後の「同項中」は準用される項。それ以外の「前項…同項」は前項', function () {
  const t = '第１条　あ。\n２　い。\n第２条　う。\n２　え。\n３　';
  assert.deepStrictEqual(dest(t + '第１条第２項の規定は、前項本文の場合において準用する。この場合において、同項中「あ」とあるのは「い」と読み替える。').slice(-1), ['同項→第1条第2項']);
  assert.deepStrictEqual(dest(t + '第１条第２項の規定にかかわらず、前項の場合は、同項の定めによる。').slice(-1), ['同項→第2条第2項']);
});
/** 旧版と新版を入れて、改正によるずれの指摘だけを出す */
const moved = function (before, after) { return found(run(doc(before, { id: '旧', check: false }), doc(after, { prev: '旧' }))).filter(function (x) { return /改正による/.test(x); }); };
const olds = '第１条　この要綱は、甲の事業に必要な事項を定める。\n第２条　市長は、乙の届出を受理したときは、速やかに公告する。\n第３条　事業者は、丙の報告書を毎年提出しなければならない。\n';
const news = '第１条　この要綱は、甲の事業に必要な事項を定める。\n第２条　丁の委員会は、戊の調査を行い、意見を述べることができる。\n第３条　市長は、乙の届出を受理したときは、速やかに公告する。\n第４条　事業者は、丙の報告書を毎年提出しなければならない。\n';
test('番号が旧版のままで行き先が動けば「誤り」、書き換えてあるのに対応と違えば「要確認」', function () {
  assert.deepStrictEqual(moved(olds + '第４条　第２条の公告をする。', news + '第５条　第２条の公告をする。'), ['誤り / A / 第5条 / 改正による条ずれ / 第2条']);
  assert.deepStrictEqual(moved(olds + '第４条　第２条の公告をする。', news + '第５条　第４条の公告をする。'), ['要確認 / A / 第5条 / 改正による条ずれ / 第4条']);
  // 並びを入れ替えただけ、移った先へ直した分と直し忘れが混じる
  assert.deepStrictEqual(moved(olds + '第４条　第２条の公告及び第３条の報告をする。', olds + '第４条　第３条の公告及び第２条の報告をする。'), []);
  assert.deepStrictEqual(moved(olds + '第４条　第２条の公告及び第３条の報告をする。', news + '第５条　第３条の公告及び第３条の報告をする。'), ['誤り / A / 第5条 / 改正による条ずれ / 第3条']);
});
test('書き換えた先が同じ見出しや文の内容に合う条なら、条ずれ・項ずれとしない', function () {
  const law = function (a) { return a.map(function (x, i) { return '（' + x[0] + '）\n第' + (i + 1) + '条　' + x[1]; }).join('\n') + '\n'; };
  const A = ['目的', 'この要綱は、甲の事業の適正な実施に必要な事項を定める。'], B = ['改善命令', '市長は、基準に適合しない施設の設置者に対し、改善を命ずることができる。'], C = ['工事の届出', '工事をしようとする者は、あらかじめ、その計画を市長に提出しなければならない。'], N = ['手数料', '申請をする者は、別に定める額の手数料を納めなければならない。'];
  const t = function (before, after) { return moved(law([A, B, C]) + before, law([A, N, B, C]) + after).map(function (x) { return x.split(' / ')[4]; }); };
  assert.deepStrictEqual(t('（罰則）\n第４条　第２条の命令に違反した者は、罰する。', '（罰則）\n第５条　第４条の届出をしない者は、罰する。'), []);
  assert.deepStrictEqual(t('（罰則）\n第４条　第２条の命令に違反した者は、罰する。', '（罰則）\n第５条　第４条の命令に違反した者は、罰する。'), ['第4条']);
  assert.deepStrictEqual(t('（罰則）\n第４条　第２条の命令に違反した者は、罰する。', '（罰則）\n第５条　第２条の命令に違反した者は、罰する。'), ['第2条']);
});
test('項が1つの条の号も、旧版とのずれを比べる', function () {
  const t = function (items) { return '第１条　次の各号に掲げる事業を行う。\n' + items + '\n第２条　第１条第２号の事業は、別に定める。'; };
  const a = '一　道路の建設に関する事業\n二　河川の改修に関する事業', b = '一　道路の建設に関する事業\n二　公園の緑化を進める施策\n三　河川の改修に関する事業';
  assert.deepStrictEqual(moved(t(a), t(b)), ['誤り / A / 第2条 / 改正による号ずれ / 第1条第2号']);
  assert.deepStrictEqual(moved(t(a), t(b).replace('第１条第２号', '第１条第３号')), []);
});
test('「法施行令」は、「法」の定義から結びつける', function () {
  const head = '第１条　甲の保護に関する法律（以下「法」という。）の施行。\n第２条　';
  only(lawSet(head + '法施行令第１条による。'), []);
  only(lawSet(head + '法施行令第９条による。'), ['誤り / A / 第2条 / 引用先なし / 法施行令第9条']);
  assert.strictEqual(lawSet(head + '法第１条による。').docs[2].alias['法施行令'], undefined);          // 本文に出ない呼び名は作らない（数値の照らし合わせの相手が増える）
});

console.log('引用');
test('「同条」は、間に「前項」があっても、直前に出てきた条を指す', function () {
  const t = '第１条　あ。\n２　い。\n３　う。\n４　前条の規定による。\n第２条　え。\n２　第１条第２項から第４項までの規定は、前項の規定により説明会を開く場合について準用する。この場合において、同条第４項中「前条」とあるのは、「第２条」と読み替えるものとする。';
  only(run(doc(t)), ['誤り / A / 第1条第4項 / 引用先なし / 前条']);
  assert.deepStrictEqual(found(run(doc(t.replace('同条第４項', '同条第５項')))).filter(function (x) { return /第2条第2項/.test(x); }), ['誤り / A / 第2条第2項 / 引用先なし / 第1条第5項']);
});
test('「同項」は、直前に出てきた項を指す', function () {
  const t = '第１条　あ。\n２　次のとおり。\n(1)　い\n第２条　第１条第２項の規定により第２条の申請をした者は、同項第１号による。';
  only(run(doc(t)), []); only(run(doc(t.replace('同項第１号', '同項第２号'))), ['誤り / A / 第2条 / 引用先なし / 第1条第2項第2号']);
});
test('外部の法令の「第2章第1節（第3条を除く。）」の括弧の中は、その法令の条とみなす', function () {
  only(run(doc('第１条　この節の規定は、法第２章第１節（第３条の７に規定する案に係る部分を除く。）又は乙県条例（平成10年乙県条例第42号。以下「県条例」という。）第２章第１節（第３条の11及び第３条の12を除く。）の規定により手続を行う事業には、適用しない。\n第２条　県条例による。')), []);
  only(run(doc('第１条　第２章（第９条を除く。）の規定による。')), ['誤り / A / 第1条 / 引用先なし / 第9条']);
});
test('施行令・規程・協定書などの条を、この文書の条と取り違えない', function () {
  only(run(doc('第１条　地方自治法施行令第167条の４及び甲市処務規程第５条による。\n第２条　地方自治法施行令（昭和22年政令第16号。以下「令」という。）第10条及び令第12条第２項による。\n第３条　協定書第８条、契約約款第20条及び建築基準第９条による。')), []);
});
test('文書番号・「第1号被保険者」・附則の項を、号や項の引用と取り違えない', function () {
  only(run(doc('第１条　令和５年３月１日付け環総第123号の通知による。\n第２条　第１号被保険者をいう。\n第３条　附則第２項及び第３項並びに附則第４条による。\n第４条　別表第１第２項による。')), []);
});
test('同じ条の号は、これまでどおり照合する', function () { only(run(doc('第１条　次のとおり。\n(1)　あ\n(2)　第１号又は第５号による。')), ['誤り / A / 第1条第2号 / 引用先なし / 第1条第5号']); });
test('かぎ括弧の中（読替えの語）は引用として扱わない', function () { only(run(doc('第１条　あ。\n第２条　条例第５条中「前項」とあるのは「第８条第２項」とする。')), []); });
test('外部の法律の直後の括弧書きは、その法律の条とみなす', function () { only(run(doc('第１条　法第５条第１項（第８条において準用する場合を含む。）による。')), []); });
test('第1項の「前項」、多すぎる「前2条」を指摘する', function () {
  only(run(doc('第１条　前項による。\n第２条　前２条による。\n２　前２項による。')), ['誤り / A / 第1条 / 引用先なし / 前項', '誤り / A / 第2条 / 引用先なし / 前2条', '誤り / A / 第2条第2項 / 引用先なし / 前2項']);
});
const jorei = doc('第１条　あ。', { id: '条例', title: '甲市手続条例', check: false });
test('登録した文書を正式名称や「同条例」で引用しても照合する', function () {
  only(run(doc('第１条　甲市手続条例第７条による。\n第２条　甲市手続条例（平成１年条例第１号）第８条による。\n第３条　甲市手続条例の規定により、同条例第９条による。'), jorei),
    ['誤り / A / 第1条 / 引用先なし / 甲市手続条例第7条', '誤り / A / 第2条 / 引用先なし / 甲市手続条例第8条', '誤り / A / 第3条 / 引用先なし / 甲市手続条例第9条']);
});
test('略称「条例」と、別の「○○条例」を取り違えない', function () {
  only(run(doc('第１条　甲市手続条例（平成１年条例第１号。以下「条例」という。）による。\n第２条　甲市情報公開条例第９条及び甲市情報公開条例（平成２年条例第２号）第８条による。同条例第７条による。'), jorei), []);
});
test('削除された条への引用を指摘する', function () { only(run(doc('第１条　削除\n第２条　第１条による。')), ['誤り / A / 第2条 / 引用先なし / 第1条']); });
test('改正で動いた条への引用の直し忘れを見つける', function () {
  const o = '（目的）\n第１条　この要綱は、補助金の交付に関し必要な事項を定める。\n（申請）\n第２条　補助を受けようとする者は、申請書を市長に提出する。\n（決定）\n第３条　市長は、第２条の申請があったときは、交付の可否を決定する。';
  const w = '（目的）\n第１条　この要綱は、補助金の交付に関し必要な事項を定める。\n（用語）\n第２条　この要綱の用語は、規則の例による。\n（申請）\n第３条　補助を受けようとする者は、申請書を市長に提出する。\n（決定）\n第４条　市長は、第２条の申請があったときは、交付の可否を決定する。';
  const f = run(doc(w, { prev: '旧' }), doc(o, { id: '旧', check: false })).findings.filter(function (x) { return x.kind === '改正による条ずれ'; });
  assert.strictEqual(f.length, 1); assert.strictEqual(f[0].hint, '第3条');
});

test('「基本法」を「本法」と、「第3条から」を「か月」と読み違えない', function () {
  only(run(doc('第１条　中小企業基本法（昭和38年法律第154号）第２条第５項による。\n第１条の２　い。\n第２条　第一条の二から前条までの規定による。')), []);
});
test('番号の書き誤り（余分な「条」、「条」の抜け）を指摘する', function () {
  const r = run(doc('第１条　条例第81条の16条第１項及び条例第81の18第１項による。'));
  only(r, ['誤り / A / 第1条 / 条番号 / 第81条の16条', '誤り / A / 第1条 / 条番号 / 第81の18']); assert.deepStrictEqual(Array.from(r.findings, function (f) { return f.hint; }).sort(), ['第81条の16', '第81条の18']);
});
test('様式の中の契約書などが持つ条を、本文の条と取り違えない', function () { only(run(doc('第１条　様式第１号による。\n様式第１号（第１条関係）\n第１条　あ。\n第９条　第８条による。')), []); });
test('括弧の中の号は、直前の引用の号とみなす', function () {
  const t = '第１条　あ。\n２　次のとおり。\n(1)　い\n(2)　う\n第２条　前条第２項（第２号を除く。）による。';
  only(run(doc(t)), []); only(run(doc(t.replace('第２号を除く', '第３号を除く'))), ['誤り / A / 第2条 / 引用先なし / 第1条第2項第3号']);
});
test('読替えの2語目以降も照合する', function () {
  const t = '第１条　申請者は、交付決定を受ける。\n第２条　前条中「申請者」とあるのは「変更申請者」と、「交付の決定」とあるのは「変更の決定」と読み替える。';
  only(run(doc(t)), ['誤り / A / 第2条 / 読替え / 前条'.replace('前条', '第1条')]); only(run(doc(t.replace('交付の決定', '交付決定'))), []);
});

test('引用先の内容との照らし合わせで、引用が直接受けていない語を問題にしない', function () {
  const base = '（意見）\n第１条　住民は、市長に意見を述べることができる。\n（計画）\n第２条　事業者は、計画を届け出なければならない。\n（説明会）\n第３条　事業者は、説明会を開く。\n', t = function (x) { return run(doc(base + '（ほか）\n第４条　' + x)); };
  ['第１条の意見の概要を公表する。', '第１条の規定により述べられた意見及び計画に係る見解書に配意する。', '第１条の意見の提出先その他当該意見の提出に必要な事項を公表する。', '第２条の規定による届出は、様式により行う。', '第５条において準用する第３条の規定による公聴会を開く。\n第５条　公聴会は、公開する。',
    '第３条の説明会の日時を定める。', '第１条の規定により同条に規定する意見を聴く。', '第２条及び第３条の規定による計画の変更を行う。', '第１条から第３条までの規定による検討を行う。'].forEach(function (x) { only(t(x), []); });
  only(t('第１条の見解書の概要を公表する。'), ['要確認 / A / 第4条 / 内容不一致 / 第1条']);
  only(t('第５条において準用する第３条の規定による公聴会を開く。\n第５条　い。'), ['要確認 / A / 第4条 / 内容不一致 / 第3条']);
  only(t('第３条の説明記録等を公表する。'), ['要確認 / A / 第4条 / 内容不一致 / 第3条']);
  only(t('第２条及び第３条の規定による見解書を公表する。'), ['要確認 / A / 第4条 / 内容不一致 / 第3条']);
});
test('「第３条において準用する第１条中「X」」の X は、第３条で読み替えた後の語でもよい', function () {
  const t = '第１条　方法書の縦覧の期間は、三年とする。\n(1)　方法書の名称\n第３条　第１条の規定は、準備書について準用する。この場合において、同条中「方法書」とあるのは「準備書」と、同条第１号中「方法書の名称」とあるのは「準備書の名称」と読み替える。\n第４条　';
  only(run(doc(t + '第３条において準用する第１条の規定は、評価書について準用する。この場合において、第３条において準用する第１条中「準備書」とあるのは「評価書」と、同条第１号中「準備書の名称」とあるのは「評価書の名称」と読み替える。')), ['要確認 / A / 第3条 / 条番号 / 第3条']);
  only(run(doc(t + '第３条において準用する第１条中「報告書」とあるのは「評価書」と、同条第１号中「報告書の名称」とあるのは「評価書の名称」と読み替える。')), ['要確認 / A / 第3条 / 条番号 / 第3条', '要確認 / A / 第4条 / 読替え / 第1条', '要確認 / A / 第4条 / 読替え / 第1条第1号']);
});
test('附則の読替えは、改正前の条文を指すことがあるので「要確認」にする', function () {
  only(run(doc('第１条　申請書を出す。\n附　則\n１　この要綱は、公布の日から施行する。\n２　第１条中「届書」とあるのは、「旧届書」とする。')), ['要確認 / A / 附則第2項 / 読替え / 第1条']);
});

console.log('定義・文書名・別表');
test('「この条において」の定義が別の条にあっても、二重の定義としない', function () {
  only(run(doc('第１条　委員（以下この条において「甲委員」という。）を置く。甲委員は、う。\n第２条　職員（以下この条において「甲委員」という。）を置く。甲委員は、え。')), []);
  only(run(doc('第１条　委員（以下「甲委員」という。）を置く。甲委員は、う。\n第２条　職員（以下「甲委員」という。）を置く。甲委員は、え。')), ['要確認 / A / 第2条 / 定義 / 「甲委員」']);
});
test('施行規則の中の条例名を、文書名の誤りとしない', function () { only(run(doc('第１条　この規則は、架空市環境影響評価条例（平成11年条例第47号）の施行に関し、あ。', { title: '架空市環境影響評価条例施行規則' })), []); });
test('文書名の書き誤りを、最も近い名称と比べて指摘する', function () {
  const r = run(doc('第１条　架空市雨水タンク設置補助金交付要項等を定めた架空市雨水タンク設置補助交付要綱による。', { title: '架空市雨水タンク設置補助金交付要綱' }));
  only(r, ['要確認 / A / 第1条 / 文書名 / 架空市雨水タンク設置補助交付要綱']);
});
test('様式・別表の枝番と、別表の中の項を区別する', function () {
  only(run(doc('第１条　様式第１号及び様式第１号の２並びに別表第１の２の項による。\n別表第１（第１条関係）\nあ\n様式第１号（第１条関係）\n様式第１号の２（第１条関係）')), []);
});

console.log('数値');
const nums = function (s) { return Array.from(X.numbers(X.norm(s)), function (x) { return x.v + x.u + x.c; }); };
test('全角のカンマと小数点を読む', function () { assert.deepStrictEqual(nums('１０，０００円以下とし、１．５倍とする。'), ['10000円以下', '1.5倍']); });
test('漢数字の数量を読み、「第3回」は読まない', function () { assert.deepStrictEqual(nums('第３回及び第三回は、三十日以内、二分の一、十八歳以上とする。'), ['30日以内', '0.5割合', '18歳以上']); });
test('別の物の寸法を、区分の重なりとしない', function () { only(run(doc('第１条　次に掲げるもの\n(1)　高さが10メートル以下のもの\n(2)　幅が３メートル以上のもの')), []); });
test('区分の抜けを見つける', function () { assert.deepStrictEqual(found(run(doc('第１条　次の区分による。\n(1)　設置費が５万円未満の場合\n(2)　設置費が５万円を超える場合'))), ['要確認 / A / 第1条第1号 / 区分の抜け / 「5万円未満」と「5万円を超える」']); });
const tiers = function (t) { return Array.from(run(doc(t)).findings).filter(function (f) { return /^区分/.test(f.kind); }).map(line); };
const tbl = function (rows) { return tiers('第１条　別表による。\n別表（第１条関係）\n' + rows.join('\n')); };
test('量の違う号・離れた号は、区分の重なりや抜けとしない', function () {
  assert.deepStrictEqual(tiers('第１条　次の要件とする。\n(1)　予定地の面積は、おおむね200平方メートル以上500平方メートル以下であること。\n(2)　住宅の延べ面積は、200平方メートル以下であること。'), []);
  assert.deepStrictEqual(tiers('第１条　次の構造とする。\n(1)　間隔は、40メートル以下であること。\n(2)　入口の幅及び高さは、2メートル以上であること。'), []);
  assert.deepStrictEqual(tiers('第１条　次の構造とする。\n(1)　面積が500平方メートル以下であること。\n(2)　バルコニーを設けること。\n(3)　面積が10平方メートル以上であること。'), []);
  assert.deepStrictEqual(tiers('第１条　次の区分による。\n(1)　満３歳以上の子ども\n(2)　満３歳以下の子ども'), ['要確認 / A / 第1条第1号 / 区分の重なり / 「3歳以上」と「3歳以下」']);
});
test('「4箇月15日以上5箇月未満」を、5箇月未満とは読まない', function () {
  assert.deepStrictEqual(tbl(['5箇月以上', '100分の100', '4箇月15日以上5箇月未満', '100分の95', '4箇月以上4箇月15日未満', '100分の90']), []);
});
test('別表の行の区分は、同じまとまりの中だけで比べる', function () {
  assert.deepStrictEqual(tbl(['たんす', '高さが3メートル以上のもの', '1,250', '机', '高さが1メートル未満のもの', '250']), []);
  assert.deepStrictEqual(tbl(['炉', '12キロワット以下', '20', '―', '上記以外のもの', '7キロワットを超え12キロワット以下', '100']), []);
  assert.deepStrictEqual(tbl(['面積が100平方メートル以上', '面積が100平方メートル以下'].map(function (x, i) { return (i + 1) + '　' + ['道路の', '建物の'][i] + x; })), []);
  assert.strictEqual(tbl(['期間', '割合', '5箇月未満', '100分の95', '5箇月を超え', '100分の90']).length, 1);
  assert.strictEqual(tbl(['事業費が100万円未満', '5万円', '事業費が100万円を超え500万円以下', '10万円']).length, 1);
});
test('準用する条の範囲や、表の略称を通した別表の引用を「第N条関係」で認める', function () {
  const rel = function (body) { return Array.from(run(doc(body)).findings).filter(function (f) { return /関係$/.test(f.target); }).map(line); };
  const T = '別表第１（第１条、第４条関係）\nあ';
  assert.deepStrictEqual(rel('第１条　別表第１による。\n第２条　い。\n第３条　う。\n第４条　第１条から第３条までの規定は、前項の場合について準用する。\n' + T), []);
  assert.deepStrictEqual(rel('第１条　別表第１による。\n第２条　い。\n第３条　う。\n第４条　第２条から第３条までの規定は、前項の場合について準用する。\n' + T), ['要確認 / A / 別表1 / 別表・様式 / 第4条関係']);
  const U = '別表第１（第１条、第２条関係）\nあ';
  assert.deepStrictEqual(rel('第１条　資格は、別表第１に定める資格基準表（以下「基準表」という。）による。\n第２条　基準表は、区分に応じて適用する。\n' + U), []);
  assert.deepStrictEqual(rel('第１条　資格は、別表第１に定める資格基準表（以下「基準表」という。）による。\n第２条　区分に応じて適用する。\n' + U), ['要確認 / A / 別表1 / 別表・様式 / 第2条関係']);
});
test('食い違う率の前提を知らせる', function () {
  assert.strictEqual(X.buildNumModel([], [{ 式: '補助率 = 1/2' }, { 式: '補助率 = 1/3' }]).errors.length, 1);
  assert.strictEqual(X.buildNumModel([], [{ 式: '補助率 = 1/2' }, { 式: '補助率 = 2分の1' }]).errors.length, 0);
});

test('対象者の列挙を、段階区分の抜けとしない', function () {
  only(run(doc('第１条　次の各号のいずれかに該当する者とする。\n(1)　65歳以上の者\n(2)　18歳未満の者')), []);
  assert.strictEqual(run(doc('第１条　次の区分による。\n(1)　事業費が100万円以上の場合\n(2)　事業費が50万円以上80万円未満の場合\n(3)　事業費が50万円未満の場合')).findings.length, 1);
});
test('空白の抜けた条件式を、別の意味で通さない', function () {
  assert.throws(function () { X.parseCond('調査ありかつ廃止'); }, /空白で区切って/); assert.throws(function () { X.nparser('設置費の2分の1', {}).num(); }, /\* を使って/);
  assert.strictEqual(JSON.stringify(X.parseCond('廃止でない')), JSON.stringify(X.parseCond('廃止 でない'))); assert.strictEqual(X.nparser('補助対象でない かつ 額 > 1', {}).cond().a.k, 'not');
});

console.log('書き誤り');
/** 1つの条に入れた文から出る、書き誤りの指摘（段階と対象） */
const typo = function (t, k) { return Array.from(run(doc('（目的）\n第１条　この要綱は、必要な事項を定める。\n（手続）\n第２条　' + t)).findings).filter(function (f) { return f.kind === (k || '書き誤り'); }).map(function (f) { return f.level + ' ' + f.at + ' ' + f.target; }); };
test('号の後の号、項の後の項、条の後の条を指摘する', function () {
  assert.deepStrictEqual(typo('法第４条第３号第１号の措置をとる。'), ['誤り 第2条 第4条第3号第1号']); assert.deepStrictEqual(typo('規則第５条第２項第３項の届出をする。'), ['誤り 第2条 第2項第3項']);
  assert.deepStrictEqual(typo('法第４条第３項第１号及び第２号並びに第５条の措置をとる。'), []); assert.deepStrictEqual(typo('第１条中「第２条第３条」とあるのは、「第２条」と読み替える。'), []);
});
test('別々の行にある「第１項」「第２項」が、つながって見えるだけのものは指摘しない', function () { assert.deepStrictEqual(typo('次の表による。\n規定\n第１項\n第２項\n第３項'), []); });
test('「16までの項まで」「をを」「ならない、ただし、」を指摘する', function () {
  assert.deepStrictEqual(typo('別表の10の項から16までの項までに掲げるもの。'), ['誤り 第2条 までの項まで']); assert.deepStrictEqual(typo('申請書をを提出する。'), ['誤り 第2条 をを']);
  assert.deepStrictEqual(typo('開催しなければならない、ただし、特別の理由があるときは、この限りでない。'), ['字句 第2条 ならない、ただし、']);
  assert.deepStrictEqual(typo('もののほか、別に定めることとする。10の項から16の項までとする。必要があるときは、ただし書の規定による。'), []);
});
test('「述べようするとき」「実施する当たり」の抜けた字を指摘する', function () {
  assert.deepStrictEqual(typo('意見を述べようするときは、届け出る。'), ['誤り 第2条 ようする']); assert.deepStrictEqual(typo('事業を実施する当たり、配慮する。'), ['誤り 第2条 する当たり']);
  assert.deepStrictEqual(typo('届出をしようとする者は、事業を行うに当たり、１人当たりの額を、分かるようにする。'), []);
});
test('読替えの語の中の書き誤りも知らせる。途中の改正附則も、書き誤りだけは調べる', function () {
  assert.deepStrictEqual(typo('第１条中「必要な事項」とあるのは、「意見を述べようするとき」と読み替える。'), ['誤り 第2条 ようする']);
  const D = doc('第１条　あ。\n附　則\n１　第７条による。\n附　則\n１　第８条による。\n２　届出書をを提出した者は、なお従前の例による。\n附　則\n１　第１条による。'), r = run(D);
  only(r, ['要確認 / A / 附則第1項 / 引用先なし / 第7条', '誤り / A / 附則（2番目）第2項 / 書き誤り / をを']); assert.strictEqual(X.verifyRule({ 文書: 'A', 箇所: '附則（2番目）第2項', 区分: '義務', 開始: '施行日', 終了: '', 条件: '', 原文: '提出した者は、なお従前の例による' }, r.docs), 'OK');
});
test('「次項第１号各号」のように、号の中の「各号」を指すものを知らせる', function () { assert.deepStrictEqual(typo('次項第１号各号に掲げる事業をいう。\n２　次の各号に掲げるもの\n(1)　道路'), ['誤り 第2条 第1号各号']); assert.deepStrictEqual(typo('前項各号に掲げる事業をいう。'), []); });
test('別表の語を読み替えるとき、その語が別表にあるかを調べる', function () {
  const t = function (w, fu) { return run(doc('第１条　別表第１のとおりとする。\n' + (fu ? '' : '第２条　別表第１中「' + w + '」とあるのは「事業」と読み替える。\n') + (fu ? '附　則\n１　別表第１中「' + w + '」とあるのは「事業」と読み替える。\n' : '') + '別表第１\n対象事業の区域')); };
  only(t('対象事業'), []); only(t('実施区域'), ['誤り / A / 第2条 / 読替え / 別表1']); only(t('実施区域', true), ['要確認 / A / 附則第1項 / 読替え / 別表1']);
});
test('読み替えた後に、文書の名前が消えているものを知らせる', function () {
  const t = function (b) { return Array.from(run(doc('第１条　甲市環境条例（平成10年甲市条例第１号。以下「条例」という。）による。\n第２条　条例第32条第４項の届出をする。\n第３条　前条の規定は、廃止について準用する。この場合において、前条中「条例第32条第４項」とあるのは「' + b + '」と読み替える。')).findings).filter(function (f) { return f.kind === '読替え'; }).map(function (f) { return f.level + ' ' + f.at + ' ' + f.target + ' → ' + f.hint; }); };
  assert.deepStrictEqual(t('第32条第２項'), ['要確認 第3条 「第32条第2項」 → 条例第32条第2項']); assert.deepStrictEqual(t('条例第32条第２項'), []); assert.deepStrictEqual(t('第５条第１項'), []);      // この文書の条に読み替えるのは、よくある書き方
});
test('別表の中の書き誤りは、別表の箇所で示す', function () { assert.deepStrictEqual(typo('別表のとおりとする。\n別表\n(1)　道路\n(2)　鉄道\n届出書をを提出する。'), ['誤り 別表 をを']); });
test('括弧の数が合わない段落を知らせる（様式などは調べない）', function () { assert.deepStrictEqual(typo('届出（変更の届出を含む。をした者は、「届出者」という。'), ['要確認 第2条 （ ）']); assert.deepStrictEqual(typo('届出（変更の届出（軽微なものを除く。）を含む。）をする。'), []); assert.deepStrictEqual(typo('第１条中「場合（」とあるのは、「場合（軽微なものを除く。」と読み替える。'), []); });
test('読み替える語が片側だけの括弧で始まるときは、括弧の不整合としない', function () {
  assert.deepStrictEqual(typo('第１条中「「第３条第１項」とあるのは「「法第３条第１項」と読み替える。'), []);
  assert.deepStrictEqual(typo('第１条中「「第３条第１項」とあるのは「法第３条第１項」と読み替える。'), ['要確認 第2条 「 」']);
});
test('同じ文で、同じ規定を準用する項の番号が食い違うものを知らせる', function () {
  assert.deepStrictEqual(typo('道条例第23条第２項において準用する道条例第９条の公告は、道条例第23条第３項において準用する道条例第９条の公告とみなす。'), ['要確認 第2条 第23条第2項／第3項']);
  assert.deepStrictEqual(typo('道条例第23条第２項において準用する道条例第９条の公告は、道条例第23条第３項において準用する道条例第10条の公告とみなす。'), []);
});
test('見出しの1字違いを、本文の語と比べて知らせる', function () {
  const f = function (cap, body) { return Array.from(run(doc('（目的）\n第１条　この要綱は、準備書の送付を定める。\n（' + cap + '）\n第２条　' + body)).findings).filter(function (x) { return x.kind === '見出し'; }).map(function (x) { return x.level + ' ' + x.at + ' ' + x.target + ' → ' + x.hint; }); };
  assert.deepStrictEqual(f('準用書等の送付', '事業者は、準備書を作成し、送付する。'), ['要確認 第2条 「準用書」 → 準備書']); assert.deepStrictEqual(f('準備書等の送付', '事業者は、準備書を送付する。'), []); assert.deepStrictEqual(f('届出書の提出', '届出者は、届出期間内に届け出る。'), []);
});
test('定義した語の途中に、余分な字が入った語を知らせる', function () {
  const t = '環境の保全のために配慮すべき事項（以下「計画段階配慮事項」という。）を定める。計画段階配慮事項は、公表する。計画段階配慮事項を';
  assert.deepStrictEqual(typo(t + '変更したときも、同様とする。計画段階環境配慮事項を届け出る。', '定義'), ['要確認 第2条 「計画段階環境配慮事項」']); assert.deepStrictEqual(typo(t + '変更したときも、同様とする。', '定義'), []);
});
test('引用している条例で定義した語も、規則の中の余分な字を調べる', function () {
  const r = run(doc('第１条　この条例において「計画段階配慮事項」とは、環境の保全のために配慮すべき事項をいう。', { id: 'B', title: '甲市環境条例', check: false }), doc('第１条　この規則は、甲市環境条例の施行に関し必要な事項を定める。\n第２条　計画段階配慮事項を検討し、計画段階配慮事項を定め、計画段階配慮事項を公表する。\n第３条　計画段階環境配慮事項を届け出る。', { title: '甲市環境条例施行規則' }));
  only(r, ['要確認 / A / 第3条 / 定義 / 「計画段階環境配慮事項」']);
});
test('同じ文書の中の、表記の少ない方のゆれを知らせる', function () {
  assert.deepStrictEqual(typo('１日当たりの量は、10とする。２日当たりの量は、20とする。１日あたりの出力は、30とする。', '表記のゆれ'), ['字句 第2条 日あたり']); assert.deepStrictEqual(typo('１日あたりの量は、10とする。', '表記のゆれ'), []);
  const s = '環境の保全の見地からの意見を述べる。'; assert.deepStrictEqual(typo(s + s + s + s + '環境保全の見地からの意見を述べる。', '表記のゆれ'), ['字句 第2条 環境保全の見地']); assert.deepStrictEqual(typo(s + '環境保全の見地からの意見を述べる。', '表記のゆれ'), []);
});
test('面積の単位の前に「の面積」が抜けた基準を知らせる', function () {
  assert.deepStrictEqual(typo('施行区域の面積が10ヘクタール以上のもの又は施行区域が６ヘクタール以上のもの。', '数値'), ['要確認 第2条 施行区域が6ヘクタール']); assert.deepStrictEqual(typo('施行区域の面積が10ヘクタール以上のもの又は敷地面積が６ヘクタール以上のもの。', '数値'), []);
});
test('立方メートルを読み、「20ヘクタール以上50ヘクタール未満」の2つ目にも、前の語を引き継ぐ', function () {
  assert.deepStrictEqual(nums('処理水量が40,000立方メートル以上'), ['40000立方メートル以上']);
  assert.deepStrictEqual(Array.from(X.numbers(X.norm('面積が20ヘクタール以上50ヘクタール未満であるもの')), function (x) { return x.noun; }), ['面積', '面積']);
  assert.deepStrictEqual(Array.from(X.numbers(X.norm('面積が20ヘクタール以上であり、長さが50メートル未満')), function (x) { return x.noun; }), ['面積', '']);
});
test('読替えの指摘に、引用先の近い語句や、正しいとみられる号を候補として出す', function () {
  const hint = function (t) { return Array.from(run(doc('第１条　次の措置をとる。\n(1)　届出を受けること。\n(2)　報告書を市長に送付すること。\n第２条　事業を行おうとする者は、計画を届け出る。\n第３条　' + t)).findings).filter(function (f) { return f.kind === '読替え'; }).map(function (f) { return f.hint; }); };
  assert.deepStrictEqual(hint('第２条中「事業を実施しようとする者」とあるのは、「申請者」と読み替える。'), ['引用先にある近い語句は「事業を行おうとする者」です']);
  assert.deepStrictEqual(hint('第１条第１号中「市長に送付する」とあるのは、「知事に送付する」と読み替える。'), ['「市長に送付する」は、第1条第2号にあります']);
  assert.deepStrictEqual(hint('第２条中「まったく別の文章」とあるのは、「申請者」と読み替える。'), ['']);
});
test('項を指した引用の「内容不一致」は、項まで書いて示す', function () {
  const f = run(doc('第１条　第２条第２項の規定による意見書の提出は、書面で行う。\n（公告）\n第２条　市長は、意見書の提出の期間を定める。\n２　市長は、縦覧の場所を公告する。\n（意見書の提出）\n第３条　市民は、意見書の提出ができる。')).findings.filter(function (x) { return x.kind === '内容不一致'; })[0]; assert.ok(f && /第2条第2項/.test(f.reason), f && f.reason);
});
test('附則の「内容不一致」には、当時の番号なら問題ないことを書く', function () {
  const f = Array.from(run(doc('（目的）\n第１条　この要綱は、必要な事項を定める。\n（届出）\n第２条　事業者は、届出をする。\n附　則\n１　この要綱は、公布の日から施行する。\n２　第１条の規定による縦覧期間は、なお従前の例による。')).findings).filter(function (x) { return x.kind === '内容不一致'; });
  assert.strictEqual(f.length, 1); assert.ok(/当時の番号/.test(f[0].reason), f[0].reason);
});

console.log('期間');
const rule = function (o) { return Object.assign({ ID: 'R1', 文書: 'A', 箇所: '第1条', 主体: '市長', 行為: '公開', 対象: '図書', 区分: '義務', 条件: '', 開始: '公告日', 終了: '公告日+29', 覆う規定: '', 原文: '' }, o); };
const kinds = function (rules, prem) { const M = X.buildModel(rules, prem || []); assert.deepStrictEqual(Array.from(M.errors), []); return Array.from(M.jobs).filter(function (j) { if (j.fixed) return true; const m = X.solve(j.f); return j.ok ? !m : m; }).map(function (j) { return j.kind + ' ' + j.ids; }); };
test('期間の空白を見つける', function () {
  assert.deepStrictEqual(kinds([rule({}), rule({ ID: 'R2', 行為: '意見', 終了: '公告日+30', 覆う規定: 'R1' })]), ['期間の空白 R2 ← R1']);
  assert.deepStrictEqual(kinds([rule({}), rule({ ID: 'R2', 行為: '意見', 覆う規定: 'R1' })]), []);
});
test('月・年・週で定めた期間を、日数の幅で調べる', function () {
  const cover = function (end) { return kinds([rule({ 終了: end }), rule({ ID: 'R2', 行為: '意見', 終了: '公告日+1か月', 覆う規定: 'R1' })]); };
  assert.deepStrictEqual(cover('公告日+30'), ['期間の空白 R2 ← R1']);     // 31日の月なら足りない
  assert.deepStrictEqual(cover('公告日+31'), []);
  assert.deepStrictEqual(cover('公告日+1か月'), []);
  assert.deepStrictEqual(kinds([rule({ 終了: '公告日+2週間' }), rule({ ID: 'R2', 行為: '意見', 終了: '公告日+14', 覆う規定: 'R1' })]), []);
  assert.deepStrictEqual(kinds([rule({ 終了: '公告日+1年' }), rule({ ID: 'R2', 行為: '意見', 終了: '公告日+365日', 覆う規定: 'R1' })]), []);
});
test('もとの日が来なければ、その1か月後も来ない', function () {
  assert.deepStrictEqual(kinds([rule({ 終了: '完了日+1か月' })], [{ 式: '廃止 ならば 発生(完了日) でない' }, { 式: '公告日 <= 完了日' }]), ['終わりなし R1']);
});
test('努力義務に終わりがないことは、知らせない', function () { assert.deepStrictEqual(kinds([rule({ 区分: '努力義務', 終了: '' })]), []); });
test('「○○期間満了日」も、「○○日」より前に来ないとみる', function () {
  assert.deepStrictEqual(Array.from(X.buildModel([rule({ 開始: '案公表日', 終了: '案公表期間満了日+14' })], []).auto), ['案公表日 <= 案公表期間満了日']);
});
test('終わりの日が来ない条件が、別の日だけに書いてあるときは、注で知らせる', function () {
  const P = [{ 式: '廃止 ならば 発生(完了日) でない' }, { 式: '調査あり でない ならば 発生(最後の満了日) でない' }], a = rule({ 条件: '調査あり', 終了: '最後の満了日' }), b = rule({ ID: 'R2', 条件: '調査あり でない', 終了: '完了日' });
  const N = function (L, p) { return Array.from(X.buildModel(L, p).notes).filter(function (t) { return /来ない/.test(t); }); };
  assert.deepStrictEqual(N([a, b], P), ['前提では、「廃止」のとき「完了日」は来ません。「最後の満了日」（R1 の終わり）が来るかどうかは書いていないので、来るものとして調べました。来ないなら、期間の前提に「廃止 ならば 発生(最後の満了日) でない」を足してください']);
  assert.deepStrictEqual(N([a, b], P.concat([{ 式: '廃止 ならば 発生(最後の満了日) でない' }])), []); assert.deepStrictEqual(N([a], [P[1]]), []);
  assert.deepStrictEqual(N([rule({ 終了: '満了日' }), b], P.concat([{ 式: '満了日 = 公告日+29' }])), []);                 // 始まりから日数で決まる日
});
test('参照だけの文書の中だけの検査は省き、省いたことを注に書く', function () {
  const D = run(doc('第１条　市長は、公告の日から縦覧に供しなければならない。\n'), doc('第１条　市長は、公告の日から縦覧に供しなければならない。\n', { id: 'B', title: '甲市規則', check: false })).docs;
  const r = function (id, d) { return { ID: id, 文書: d, 箇所: '第1条', 主体: '市長', 行為: '縦覧', 対象: d, 区分: '義務', 条件: '', 開始: '公告日', 終了: '', 覆う規定: '', 原文: '公告の日から縦覧に供しなければならない' }; };
  const M = X.tableFixes(D, [r('R1', 'A'), r('R2', 'B')], [], [], []).M; assert.deepStrictEqual(Array.from(M.jobs, function (j) { return j.kind + ' ' + j.ids; }), ['前提の点検 前提', '適用場面 R1', '終わりなし R1']);
  assert.ok(Array.from(M.notes).some(function (t) { return /^「参照だけ」の文書の中だけの検査 2通りは省きました/.test(t); }));
});
test('点検する文書に金額・基準値がなければ、参照だけの文書の分は「省く」印を付ける', function () {
  const D = function (t) { return run(doc(t), doc('第１条　手数料は、100円とする。\n', { id: 'B', title: '甲市規則', check: false })).docs; }, off = function (t) { return Array.from(X.buildNumPrompts(D(t), []), function (p) { return !!p.off; }); };
  assert.deepStrictEqual(off('第１条　市長は、必要な事項を定める。\n'), [true]); assert.deepStrictEqual(off('第１条　補助額は、40,000円とする。\n'), [false]);
});
test('名前のゆれを見つける', function () { assert.deepStrictEqual(Array.from(X.nearNames(['縦覧満了日', '縦覧期間満了日', '公告日'])), ['縦覧満了日 / 縦覧期間満了日']); });

console.log('条件表の行の照合');
const TBL = [{ id: 'A', title: '甲市環境条例', prev: '', check: true, text: '（届出）\n第１条　事業者は、次に掲げる日までに届け出なければならない。\n(1)　工事に着手する日の30日前の日\n(2)　供用を開始する日の30日前の日\n２　前項の届出は、書面で行うものとする。\n第１条の２　市長は、届出の日から30日間、縦覧に供するものとする。\n附　則\n（施行期日）\n第１条　この条例は、公布の日から施行する。\n（経過措置）\n第２条　次の各号に掲げる事業は、なお従前の例による。\n(1)　施行の日前に許可を受けた事業\n別表第１\n1　道路の新設　長さが10キロメートル以上\n2　ダムの新築　湛水面積が50ヘクタール以上\n別表第２\n1　道路の新設　長さが5キロメートル以上' }];
const row = function (o) { return Object.assign({ ID: 'R1', 文書: 'A', 箇所: '第1条', 主体: '事業者', 行為: '届出', 対象: '', 区分: '義務', 条件: '', 開始: '届出日', 終了: '届出日+29', 覆う規定: '', 原文: '' }, o); };
const nrow = function (o) { return Object.assign({ ID: 'N1', 文書: 'A', 箇所: '別表1', 項目: '対象事業', 単位: '', 区分: '基準', 条件: '', 式: '長さ >= 10', 原文: '' }, o); };
test('段落より細かく書いた箇所（号、別表の項）も、原文と照合する', function () {
  const D = run(TBL[0]).docs;
  assert.strictEqual(X.verifyRule(row({ 箇所: '附則第2条第1号', 原文: '施行の日前に許可を受けた事業' }), D), 'OK');
  assert.strictEqual(X.verifyRule(row({ 箇所: '第1条第1項第1号', 原文: '工事に着手する日の30日前の日' }), D), 'OK');
  assert.strictEqual(X.verifyNum(nrow({ 箇所: '別表1の1の項', 原文: '長さが10キロメートル以上' }), D, {}), 'OK');
  assert.strictEqual(X.verifyNum(nrow({ 箇所: '別表第1（2の項）', 原文: '湛水面積が50ヘクタール以上' }), D, {}), 'OK');
});
test('箇所が違う行は通さず、原文のある箇所を知らせる', function () {
  const D = run(TBL[0]).docs, bad = function (at, q) { return X.verifyRule(row({ 箇所: at, 原文: q }), D); };
  assert.strictEqual(bad('第1条', '届出の日から30日間、縦覧に供するものとする'), '要修正：原文がその箇所にない（第1条の2にあります）');
  assert.strictEqual(bad('第1条第3項', '前項の届出は、書面で行うものとする'), '要修正：原文がその箇所にない（第1条第2項にあります）');
  assert.strictEqual(bad('別表12', '長さが5キロメートル以上'), '要修正：原文がその箇所にない（別表2にあります）');
  assert.strictEqual(bad('附則第2条', '条文にない文章である'), '要修正：原文がその箇所にない');
});
test('始まりの定めのない期限（「2週間前までに」）を、検査に使う', function () {
  const D = run(TBL[0]).docs, r = row({ 箇所: '第1条第1号', 開始: '', 終了: '着手日-30', 原文: '工事に着手する日の30日前の日' });
  assert.strictEqual(X.verifyRule(r, D), 'OK');
  assert.strictEqual(X.verifyRule(Object.assign({}, r, { 終了: '' }), D), '要修正：開始も終了も空');
  assert.deepStrictEqual(kinds([r, Object.assign({}, r, { ID: 'R2', 終了: '着手日-14' })], []), ['期限の食い違い R1 と R2']);
});
test('始まりのない行に「覆う規定」があれば、調べられないことを知らせる', function () {
  const M = X.buildModel([row({ 開始: '', 覆う規定: 'R2' }), row({ ID: 'R2' })], []);
  assert.ok(M.errors.some(function (e) { return /R1/.test(e) && /始まり/.test(e); }));
});
test('括弧の付いた名前と、別表の「1の項」で始まる名前を読む', function () {
  assert.deepStrictEqual(plain(X.parseCond('附則（5番目）第2項第1号から第3号まで該当 でない')), { k: 'not', a: { k: 'atom', b: '附則（5番目）第2項第1号から第3号まで該当' } });
  assert.deepStrictEqual(plain(X.parseDate('遅い方(公告日（再度）, 満了日)+1')).a.a, { k: 'ev', e: '公告日（再度）' });
  assert.deepStrictEqual(plain(X.nparser('1の項ア・イ かつ 長さ（車道、歩道） >= 10', {}).cond().a), { k: 'atom', b: '1の項ア・イ' });
  assert.strictEqual(X.nparser('長さ（車道、歩道） >= 10', {}).cond().l.v, '長さ（車道、歩道）');
  assert.deepStrictEqual(plain(X.parseCond('廃止 かつ(中止 または 承継)')).b.k, 'or');
  assert.throws(function () { X.nparser('10人超 かつ A', {}).cond(); });
});
test('括弧の付いた名前の日が「来ない」という前提を読む', function () {
  assert.deepStrictEqual(kinds([row({ 開始: '公告日', 終了: '告示日（最後）' })], [{ 式: '廃止 ならば 発生(告示日（最後）) でない' }]), ['終わりなし R1', '期間の逆転 R1']);
});

console.log('矛盾検査の指摘の質');
/** 見つかった場面を、画面に出す形（段階・種類・対象・起こる例・足せばよい前提）にする */
const shown = function (rules, prem) { const M = X.buildModel(rules, prem || []); assert.deepStrictEqual(Array.from(M.errors), []); return Array.from(M.jobs).filter(function (j) { return !j.fixed && !j.ok; }).map(function (j) { const m = X.solve(j.f); return m && Object.assign({ j: j }, X.refine(j, m)); }).filter(Boolean).map(function (r) { return { k: r.level + ' ' + r.j.kind + ' ' + r.j.ids, ex: X.example(r.j, r.m), fix: Array.from(r.fix), msg: r.msg }; }); };
test('覆う側が先に終わるときだけの空白には、足す前提を添える。前提を足しても残る空白には添えない', function () {
  const L = [rule({}), rule({ ID: 'R2', 行為: '公開', 開始: '公告日+30', 終了: '完了日' }), rule({ ID: 'R3', 行為: '意見', 区分: '権限', 終了: '公告日+43', 覆う規定: 'R1,R2' })], P = [{ 式: '完了日 >= 公告日' }];
  const gap = function (L, prem) { return shown(L, prem).filter(function (x) { return /空白/.test(x.k); }); }, a = gap(L, P);
  assert.deepStrictEqual([a.length, a[0].fix], [1, ['公告日+43 <= 完了日']]); assert.match(a[0].msg, /「完了日」が「公告日\+43」より前になる場合だけです/); assert.deepStrictEqual(gap(L, P.concat([{ 式: a[0].fix[0] }])), []);
  const b = gap([rule({}), rule({ ID: 'R2', 行為: '意見', 終了: '公告日+43', 覆う規定: 'R1' })]); assert.deepStrictEqual([b.length, b[0].fix], [1, []]);
  const c = gap([L[0], Object.assign({}, L[1], { 条件: '調査あり' }), L[2]], P); assert.deepStrictEqual([c.length, c[0].fix], [1, []]);
  const two = gap([L[0], Object.assign({}, L[1], { 条件: '調査あり' }), Object.assign({}, L[1], { ID: 'R4', 条件: '調査あり でない', 終了: '最後の日' }), Object.assign({}, L[2], { 覆う規定: 'R1,R2,R4' })], P); assert.deepStrictEqual(two[0].fix, ['公告日+43 <= 完了日', '公告日+43 <= 最後の日']);          // 条件の違う2つの規定で覆うとき。上は、調査がない場合は、前提を足しても空白のまま
});
test('施行期日や適用関係の行に、終わりや期限の食い違いを求めない', function () {
  assert.deepStrictEqual(kinds([rule({ 行為: '施行する', 開始: '平成12年10月1日', 終了: '' })]), []);
  assert.deepStrictEqual(kinds([rule({ 行為: '適用しない', 開始: '施行日', 終了: '施行日+5年-1', 条件: '届出済み' }), rule({ ID: 'R2', 行為: '適用しない', 開始: '施行日', 終了: '施行日+1年-1', 条件: '手続開始済み' })]), []);
  assert.deepStrictEqual(kinds([rule({ 行為: 'なお従前の例による', 開始: '施行日', 終了: '' })]), []);
  assert.deepStrictEqual(kinds([rule({ 終了: '' })]), ['終わりなし R1']);
});
test('別の行や前提に終わりの定めがあれば、「終わりなし」としない（理由は残す）', function () {
  const a = rule({ 行為: '公表する', 開始: '公表開始日', 終了: '' }), b = rule({ ID: 'R2', 文書: 'B', 行為: 'ウェブサイトで公表', 開始: '公表開始日', 終了: '公表開始日+29' });
  assert.deepStrictEqual(kinds([a, b]), []);
  assert.deepStrictEqual(kinds([a], [{ 式: '公表終了日 >= 公表開始日+29' }]), []);
  assert.ok(X.buildModel([a, b], []).notes.some(function (t) { return /R1/.test(t) && /R2/.test(t); }));
  assert.deepStrictEqual(kinds([a, rule({ ID: 'R2', 主体: '事業者', 行為: '届出', 開始: '公表開始日', 終了: '公表開始日+9' })]), ['終わりなし R1']);      // 別の人の、別の行為の終わりは当てはめない
});
test('「○○満了日」は「○○日」「○○開始日」より前に来ないものとし、置いた前提を示す', function () {
  assert.deepStrictEqual(kinds([rule({ 開始: '案公表日', 終了: '案公表満了日+14' })]), []);
  assert.deepStrictEqual(Array.from(X.buildModel([rule({ 開始: '案公表日', 終了: '案公表満了日+14' })], []).auto), ['案公表日 <= 案公表満了日']);
  assert.deepStrictEqual(kinds([rule({ 開始: '縦覧開始日', 終了: '意見満了日' })]), ['期間の逆転 R1']);
});
test('期間の逆転には、起こりえないときに足す前提を添える。いつも逆転するときは添えない', function () {
  assert.deepStrictEqual(shown([rule({ 開始: '着手日', 終了: '報告満了日+2年' })]).map(function (r) { return r.fix; }), [['着手日 <= 報告満了日+2年']]);
  assert.deepStrictEqual(shown([rule({ 開始: '公告日+10', 終了: '公告日+5' })]).map(function (r) { return r.fix; }), [[]]);
});
test('期間の空白は、同じ日に始まっても起こるものと、遅れて始まるときだけのものを分ける', function () {
  const view = rule({ 行為: '縦覧' }), web = rule({ ID: 'R2', 行為: '公表', 開始: '公表開始日', 終了: '' }), say = rule({ ID: 'R3', 主体: '市民', 行為: '意見', 区分: '権限', 終了: '公告日+43', 覆う規定: 'R1,R2' });
  const late = shown([view, web, say])[0];
  assert.strictEqual(late.k, '要確認 期間の空白 R3 ← R1,R2'); assert.deepStrictEqual(late.fix, ['公表開始日 <= 公告日']); assert.ok(/遅れて始まる場合だけ/.test(late.msg), late.msg);
  const real = shown([view, Object.assign({}, web, { 終了: '公表開始日+29' }), say])[0];
  assert.strictEqual(real.k, '要確認 期間の空白 R3 ← R1,R2'); assert.deepStrictEqual(real.fix, []); assert.ok(/覆う規定/.test(real.msg) && !/遅れて/.test(real.msg), real.msg); assert.strictEqual(real.ex, '公告日=0日目、公表開始日=0日目。該当する日=30日目');
  assert.deepStrictEqual(shown([view, web, say], [{ 式: '公表開始日 <= 公告日' }]), []);
  const after = shown([view, Object.assign({}, web, { 開始: '公告日+35' }), say])[0]; assert.strictEqual(after.k, '要確認 期間の空白 R3 ← R1,R2'); assert.ok(!/遅れて始まる場合だけ/.test(after.msg), after.msg);      // いつも遅れて始まる定めなら、前提では消えない
});
test('条件は「又は」「若しくは」でもつなげる。名前の中の「又は」はそのまま', function () {
  ['廃止 又は 中止', '廃止 若しくは 中止', '(廃止 又は 中止)', '廃止 又は(中止)'].forEach(function (t) { assert.deepStrictEqual(plain(X.parseCond(t)), plain(X.parseCond('廃止 または 中止')), t); });
  assert.deepStrictEqual(plain(X.parseCond('修正又は変更 かつ 廃止')), { k: 'and', a: { k: 'atom', b: '修正又は変更' }, b: { k: 'atom', b: '廃止' } });
  assert.strictEqual(X.verifyNum({ 文書: 'A', 箇所: '第1条', 項目: '補助額', 単位: '円', 区分: '算定', 条件: '設置費 > 100 又は 年齢 < 20', 式: '修正前又は変更前の額 * 1/2', 原文: '補助額を定める' }, run(doc('第１条　補助額を定める。')).docs, {}), 'OK');
});
test('前提が多くても、決まっている条件から先に絞って、判定をあきらめない', function () {
  const cs = Array.from({ length: 22 }, function (_, i) { return '(中止' + i + ' または 甲日' + i + ' <= 丙日' + i + ')'; }), f = X.parseCond(cs.concat(['(廃止 または 甲日 <= 乙日)', '廃止 でない', '甲日 > 乙日']).join(' かつ '));
  assert.strictEqual(X.solve(f), null);
});
test('起こる例には、関係のある条件だけを出し、なるべく何も起きない場面を選ぶ', function () {
  const r = shown([rule({ 開始: '着手日', 終了: '報告満了日+2年', 条件: '調査必要' })], [{ 式: '着手前廃止 ならば 発生(着手日) でない' }, { 式: '事後調査あり でない ならば 発生(報告満了日) でない' }, { 式: '廃止 かつ 報告書なし ならば 発生(報告満了日) でない' }, { 式: '意見書あり ならば 見解書日 >= 公告日' }, { 式: '着手日 <= 報告満了日' }]);
  assert.deepStrictEqual(r.map(function (x) { return x.k + '：' + x.ex; }), ['誤り 終わりなし R1：調査必要、事後調査ありでない。着手日=0日目、報告満了日の2年後=来ない']);
});
test('同じ入れ替えが繰り返される名前や、同じ行に出る名前を、名前のゆれとしない', function () {
  const near = function (n, g) { return Array.from(X.nearNames(n, g)); };
  assert.deepStrictEqual(near(['配慮書縦覧満了日', '方法書縦覧満了日', '配慮書見解書告示日', '方法書見解書告示日']), []);
  assert.deepStrictEqual(near(['事業縦覧終了日', '事業縦覧満了日', '案の縦覧終了日', '案の縦覧満了日']), ['事業縦覧終了日 / 事業縦覧満了日', '案の縦覧終了日 / 案の縦覧満了日']);
  assert.deepStrictEqual(near(['配慮書公表開始日', '配慮書公表終了日'], [['配慮書公表開始日', '配慮書公表終了日']]), []);
  assert.deepStrictEqual(near(['新規施行区域面積', '新規施行区域面積割合', '滑走路長さ', '滑走路長さ増加率']), []);
});
test('共通の量がない2つの基準を、食い違いとしない（比べていないことは知らせる）', function () {
  const N = X.buildNumModel([nrow({ 項目: '車線の数', 式: '修正後車線数 <= 修正前車線数' }), nrow({ ID: 'N2', 項目: '車線の数', 式: '変更後車線数 <= 変更前車線数' }), nrow({ ID: 'N3', 項目: '長さ', 式: '長さ >= 5' }), nrow({ ID: 'N4', 項目: '長さ', 式: '長さ >= 10' })], []);
  assert.deepStrictEqual(Array.from(N.jobs).filter(function (j) { return j.kind === '基準の食い違い'; }).map(function (j) { return j.ids; }), ['N3 と N4', 'N4 と N3']);
  assert.ok(N.notes.some(function (t) { return /N1/.test(t) && /N2/.test(t) && /車線の数/.test(t); }));
});
test('別々の条件の付いた基準（別表の1の項と5の項など）を、同じ場面の食い違いとしない', function () {
  const cmp = function (c1, c2) { const N = X.buildNumModel([nrow({ 項目: '離隔距離', 条件: c1, 式: '距離 < 100' }), nrow({ ID: 'N2', 項目: '離隔距離', 条件: c2, 式: '距離 < 300' })], []); return [Array.from(N.jobs).filter(function (j) { return j.kind === '基準の食い違い'; }).length, Array.from(N.notes).filter(function (t) { return /別々の条件/.test(t); }).length]; };
  assert.deepStrictEqual(cmp('変更 かつ 1の項', '変更 かつ 5の項'), [0, 1]); assert.deepStrictEqual(cmp('変更', '変更 かつ 5の項'), [2, 0]); assert.deepStrictEqual(cmp('変更 かつ 移設 でない', '変更'), [2, 0]); assert.deepStrictEqual(cmp('', ''), [2, 0]);
});
test('検査の式には、関係のある前提だけを入れ、起こる例にも関係のある量だけを出す', function () {
  const N = X.buildNumModel([nrow({ 項目: '長さ', 式: '長さ >= 5' }), nrow({ ID: 'N2', 項目: '長さ', 式: '長さ >= 10' })], [{ 式: '長さ <= 全長' }, { 式: '全長 <= 用地の長さ' }, { 式: '面積 <= 敷地面積' }]);
  const j = Array.from(N.jobs).filter(function (x) { return x.ids === 'N1 と N2'; })[0], m = X.probe(j.f, N.units);
  assert.deepStrictEqual(plain(X.numSmt(j.f, N.units).E), { 長さ: 'n1', 全長: 'n2', 用地の長さ: 'n3' }); assert.strictEqual(X.numExample(j, m, N.units).replace(/\d+/, 'n'), '長さ=n');
  const f = X.toSmt(Array.from(X.buildModel([rule({})], [{ 式: '公告日 >= 受付日' }, { 式: '別の日A <= 別の日B' }]).jobs).filter(function (x) { return x.kind === '期間の逆転'; })[0].f); assert.strictEqual((f.match(/declare-const/g) || []).length, 2);
});
test('数字で始まる「1日当たり○○」を名前として読む', function () { assert.strictEqual(X.nparser('1日当たり増加本数 <= 10', {}).cond().l.v, '1日当たり増加本数'); });

console.log('AIへの質問');
test('条文が変わると、質問の番号も変わる（古い回答を別の質問に結びつけない）', function () {
  const ids = function (t) { const r = run(doc(t)); return Array.from(X.buildQuestions(r.docs, r)).filter(function (q) { return q.kind !== '言葉の確認'; }).map(function (q) { return q.id; }); };
  const a = ids('第１条　あ。\n第２条　第１条による。'), b = ids('第１条　うう。\n第２条　第１条による。');
  assert.strictEqual(a.length, 1); assert.strictEqual(b.length, 1); assert.notStrictEqual(a[0], b[0]);
});
const LAW = '（目的）\n第１条　この要綱は、補助金の交付について定める。\n（期間）\n第２条　市長は、申請の日から14日以内に、第１条の補助金を交付する。\n２　前項の額は、５万円を上限とする。\n(1)　設置に要する費用\n第３条　第１条の補助金は、第２条第２項第１号の費用に充てる。';
const ask = function (t) { const r = run(doc(t || LAW)), Q = Array.from(X.buildQuestions(r.docs, r)); return { r: r, Q: Q, T: Array.from(X.buildPrompts(r.docs, Q, [])).concat(Array.from(X.buildNumPrompts(r.docs, []))).filter(function (p) { return p.kind !== '確認票'; }) }; };
test('全部の質問を1つの文にまとめ、同じ条文は1回だけ載せる', function () {
  const o = ask(), b = X.buildBatch(o.r.docs, o.T, o.Q, 0), only1 = X.buildBatch(o.r.docs, [], o.Q, 0).text;
  assert.strictEqual(b.qs, o.Q.length); assert.ok(o.Q.length >= 3); assert.strictEqual(b.tables, 2); assert.ok(/作業1〜作業3/.test(b.text));
  o.Q.forEach(function (q) { assert.strictEqual(only1.split(q.id + ' | A ' + q.at).length, 2, q.id); });
  assert.strictEqual(only1.split('この要綱は、補助金の交付について定める。').length, 2); assert.ok(only1.indexOf('[A 第2条第2項] 前項の額は') > 0 && only1.indexOf('\n(1) 設置に要する費用') > 0);
});
test('「規定による通知（第2条第2項の規定により…に限る。）」の括弧の中は、外の文書の条ではない', function () {
  const to = function (t) { const r = run(doc('第１条　あ。\n第２条　い。\n２　う。\n第３条　' + t)); return Array.from(r.every.filter(function (x) { return x.at === '第3条' && x.raw === '第2条第2項'; }), function (x) { return x.to + (x.law || ''); }).join(); };
  assert.strictEqual(to('申請者は、第１条の規定による通知（第２条第２項の規定により修正したものに限る。）を受ける。'), 'A 第2条');
  assert.strictEqual(to('市は、第１条の規定に基づく契約（第２条第２項の規定により締結したものを除く。）を結ぶ。'), 'A 第2条');
  // 本物の外部文書は、外部のまま
  ['国の指針（第２条第２項を除く。）による。', '国の通知（第２条第２項に限る。）による。', '国の指針第２条第２項による。', '甲法に基づく政令（第２条第２項を除く。）による。', '甲法に基づく通知第２条第２項による。'].forEach(function (t) { assert.match(to(t), /対象外/, t); });
});
test('二重の定義の質問には、両方の条文を渡す', function () {
  const o = ask('（目的）\n第１条　家庭用の電気柵（以下「電気柵」という。）の購入に補助する。\n（定義）\n第２条　この要綱において、次の各号に掲げる用語の意義は、当該各号に定めるところによる。\n(1)　電気柵　電流を流す柵をいう。\n第３条　電気柵の額は、別に定める。'), q = o.Q.filter(function (x) { return x.kind === '指摘の確認'; });
  assert.strictEqual(q.length, 1); assert.deepStrictEqual(Array.from(q[0].units, function (x) { return x.u.at; }), ['第2条', '第1条']);
  assert.strictEqual(X.verifyAnswer(q[0], { answer: '問題あり', quote: '家庭用の電気柵（以下「電気柵」という。）' }), 'OK');
});
const FIT = '（目的）\n第１条　この要綱は、柵の購入に対する補助について定める。\n（対象）\n第２条　補助の対象は、交付決定の後に購入し、第４条の指導を受けた柵に限る。\n（申請）\n第３条　申請者は、申請書を市長に提出しなければならない。\n（指導）\n第４条　交付対象者は、第２条の柵について指導を受けなければならない。\n（報告）\n第５条　事業が完了したとき（廃止を届け出た場合を除く。）又は年度が終了したときは、報告書を提出すること。\n（委任）\n第６条　必要な事項は、局長が定める。\n附　則\nこの要綱は、令和６年度の補助金から適用する。';
const fit = function (o) { return o.Q.filter(function (q) { return q.kind === 'かみ合わせの確認'; }); }, view = function (q) { return q.at + q.ask.slice(0, 4); };
test('条どうしのかみ合わせを、条ごとに見方を分けて聞く。委任や附則は聞かない', function () {
  const L = fit(ask(FIT)).map(view);
  ['第2条【順番', '第2条【対象', '第4条【順番', '第5条【読み方'.slice(0, 7), '第5条【経過'].forEach(function (x) { assert.ok(L.some(function (y) { return y.indexOf(x) === 0; }), x + ' : ' + L); });
  assert.ok(!L.some(function (x) { return /^(?:第1条|第6条|附則)/.test(x); }), String(L)); assert.strictEqual(new Set(L).size, L.length);
  assert.strictEqual(fit({ Q: Array.from((function () { const r = run(doc(FIT, { check: false })); return X.buildQuestions(r.docs, r); })()) }).length, 0);          // 参照だけの文書は聞かない
});
test('かみ合わせの質問は、貸付けの条件・列挙した場合の届出・手続の終了・上限額の括弧にも出す', function () {
  const L = fit(ask('（貸与の条件）\n第１条　修学資金は、次の各号のいずれかに該当する場合に貸与するものとする。\n(1)　免許を受けており、卒業後直ちに、病院の業務に従事しようとする意思を有すると認められる場合\n（廃業等の届出）\n第２条　業者が、次の各号の一に該当することとなつた場合においては、当該各号に定める者は、30日以内に、その旨を知事に届け出なければならない。\n(1)　死亡した場合　その相続人\n（補助金の額）\n第３条　補助金の額は、利益の額及び工事費の10分の１に相当する額（その額が10万円を超えるときは、10万円）とする。\n（手続終了の通知）\n第４条　市長は、次の各号のいずれにも該当しないときは、手続が終了した旨を事業者に通知する。\n(1)　取組が不十分であると認めるとき。\n（届出）\n第５条　住所を変えた者は、その旨を知事に届け出なければならない。\n（設備の基準）\n第６条　廊下の幅は、２メートル以上とする。')).map(view);
  ['第1条【順番】', '第2条【経過】', '第3条【読み方', '第4条【経過】'].forEach(function (x) { assert.ok(L.indexOf(x) >= 0, x + ' : ' + L); });
  assert.deepStrictEqual(Array.from(fit(ask('（廃止等の届出）\n第１条　許可を受けた者は、取水を休止し、又は再開したときは、その旨を知事に届け出なければならない。')).map(view)), ['第1条【経過】']);          // 見出しにある「廃止」が本文から抜けている
  assert.ok(!L.some(function (x) { return /^第[56]条/.test(x); }), String(L));          // 届出だけ、数値の基準だけの条には聞かない
});
test('事業や申請のできる期間を定める条には、期間の外でした行為の扱いを、単独で聞く。有効期間や保存期間には聞かない', function () {
  const has = function (t) { return fit(ask('（目的）\n第１条　この要綱は、柵の購入に対する補助について定める。\n' + t)).some(function (q) { return /^第2条【期間】/.test(view(q)); }); };
  ['（補助事業実施期間）\n第２条　補助事業の実施期間は、毎年６月１日（事業開始日）から同年11月30日（事業終了日）までとする。', '第２条　補助対象期間は、採用された日から起算して10年間とする。', '第２条　補助事業者は、４月１日から翌年２月末日までの間に工事を完了しなければならない。'].forEach(function (t) { assert.ok(has(t), t); });
  ['（登録の有効期間）\n第２条　登録の有効期間は、登録の日から起算して５年とする。', '第２条　書類の保存期間は、事業が完了した日から５年間とする。', '（標準処理期間）\n第２条　申請に対する処分をするまでの標準的な期間は、30日とする。'].forEach(function (t) { assert.ok(!has(t), t); });
});
test('主語と述語がねじれた文、「以外のもの」、前の項にない手続の名前を知らせる。法令で普通に使う書き方は知らせない', function () {
  const g = function (t) { return found(run(doc(t))).filter(function (x) { return /文のつながり|内容不一致/.test(x); }); };
  assert.deepStrictEqual(g('第１条　補助の対象は、柵とする。\n２　柵は、市内に置く。\n第２条　市長は、第１条第１項及び第２項以外のものが含まれる場合は、減額する。'), ['要確認 / A / 第2条 / 文のつながり / 第2項以外のもの']);
  assert.deepStrictEqual(g('第１条　申請する額は、次条の額とし、その算出の基礎とは、柵の種類及び数量とする。\n第２条　額は、１万円とする。'), ['字句 / A / 第1条 / 文のつながり / その算出の基礎とは、']);
  assert.deepStrictEqual(g('第１条　市長は、規則の規定により補助金の額を定めるに当たっては、次の各号に掲げる額のうちいずれか少ない方の額とする。\n(1)　甲の額\n(2)　乙の額'), ['要確認 / A / 第1条 / 文のつながり / 各号に掲げる額のうちいずれか少ない方の額とする']);
  const r = run(doc('第１条　交付対象者は、指導を受けたい旨を市長に申し入れるものとする。\n２　市長は、前項の申出があった際には、指導を行う。')); only(r, ['字句 / A / 第1条第2項 / 内容不一致 / 前項の申出']); assert.match(r.findings[0].reason, /「申し入れる」/);
  assert.deepStrictEqual(g('第１条　市長は、柵を検分する。\n第２条　前条の請求があったときは、額を払う。'), ['要確認 / A / 第2条 / 内容不一致 / 前条の請求']);
  ['第１条　この規程において「甲」とは、乙をいう。\n２　前項の「甲」とは、次に掲げるものとする。\n第２条　条例第５条に規定する職員とは、看護師とする。', '第１条　前号以外のもの及び第１号に掲げるもの以外のものは、除く。', '第１条　市長は、補助金の額を定めたときは、その額は、１万円とする。\n２　補助の対象となる者は、市内に住む者とする。\n３　市長は、額を１万円とする。',
    '第１条　申請をしようとする者は、市長に申し出るものとする。\n２　前項の申出及び前項の申請は、書面による。', '第１条　甲は、届け出なければならない。\n２　甲は、相談しなければならない。\n３　第１項又は前項の届出は、書面による。', '第１条　甲は、市長に届け出る。\n２　前項の規定は、乙に準用する。\n３　前項の届出は、書面による。'].forEach(function (t) { assert.deepStrictEqual(g(t), [], t); });
});
test('ほかの文書で定義した者の範囲と、読替え・承継のときの引継ぎを、者ごとに1回ずつ聞く', function () {
  const yo = '（目的）\n第１条　この要綱は、甲市条例（令和５年条例第１号。以下「条例」という。）の配慮書及び方法書（以下「図書等」という。）の公開について定める。\n（公開）\n第２条　事業者は、図書等を公開するものとする。\n２　事業者は、市長に通知しなければならない。\n（読替え）\n第３条　計画決定者が手続を行う場合は、この要綱中「事業者」とあるのは、「計画決定者」とする。ただし、報告書については、この限りでない。';
  const jo = '（定義）\n第１条　この条例において、次の各号に掲げる用語の意義は、当該各号に定めるところによる。\n(1)　事業者　対象事業を実施しようとする者をいう。\n第２条　第一種事業を実施しようとする者は、書類（以下「配慮書」という。）を作成する。\n第３条　別に定める。';
  const who = function () { const r = run.apply(null, arguments); return Array.from(X.buildQuestions(r.docs, r)).filter(function (q) { return /^【(?:主体|引継ぎ)】/.test(q.ask); }); };
  const L = who(doc(yo), doc(jo, { id: '条例', title: '甲市条例', check: false }));
  assert.deepStrictEqual(L.map(function (q) { return q.at + q.ask.slice(0, 5); }), ['第2条【主体】「', '第3条【引継ぎ】']);
  assert.deepStrictEqual(Array.from(L[0].units, function (x) { return x.doc + x.u.at; }), ['A第2条', 'A第2条第2項', '条例第1条', '条例第2条']);          // 者の定義と、対象の図書を作る条を渡す
  assert.deepStrictEqual(who(doc(yo)).map(function (q) { return q.ask.slice(0, 5); }), ['【引継ぎ】']);          // 定義のある文書がなければ、範囲は聞かない
  assert.strictEqual(who(doc('第１条　申請者は、申請書を提出しなければならない。')).length, 0);
});
test('言葉の誤りを、5条ずつまとめて聞く。点検しない文書、附則、別表、削除された条は聞かない', function () {
  const t = Array.from({ length: 7 }, function (_, i) { return '（見出し' + (i + 1) + '）\n第' + (i + 1) + '条　' + (i === 2 ? '削除' : '申請者は、柵を買う。') + '\n'; }).join(''), word = function (o) { return o.Q.filter(function (q) { return q.kind === '言葉の確認'; }); };
  const o = ask(t + '附　則\nこの要綱は、公布の日から施行する。\n別表（第１条関係）\n柵線'), L = word(o);
  assert.deepStrictEqual(L.map(function (q) { return q.note + '：' + Array.from(q.units, function (x) { return x.u.at; }).join(); }), ['第1条〜第6条：第1条,第2条,第4条,第5条,第6条', '第7条：第7条']);
  const p = Array.from(X.buildPrompts(o.r.docs, o.Q, [])).filter(function (x) { return x.ids.indexOf(L[0].id) >= 0; })[0].text;
  assert.match(p, /4字以上30字以内/); assert.match(p, new RegExp(L[0].id + ' \\| A 第1条 \\| 第1条〜第6条')); assert.match(p, /【言葉】で始まる問は/); assert.ok(!/【言葉】で始まる問は/.test(X.buildBatch(o.r.docs, [], o.Q.filter(function (q) { return q.kind !== '言葉の確認'; }), 0).text));
  const r = run(doc(t, { check: false })); assert.strictEqual(Array.from(X.buildQuestions(r.docs, r)).filter(function (q) { return q.kind === '言葉の確認'; }).length, 0);
});
test('かみ合わせの質問には文書全体を渡し、根拠はどの条からでも照合できる', function () {
  const o = ask(FIT), F = fit(o), b = X.buildBatch(o.r.docs, [], [F[0]], 0).text; ['第１条', '第３条', '第６条'].forEach(function (k) { assert.ok(b.indexOf('[A ' + X.norm(k) + ']') > 0, k); });
  assert.ok(/いつ・誰が・どうなる/.test(b)); assert.ok(!/いつ・誰が・どうなる/.test(X.buildBatch(o.r.docs, [], o.Q.filter(function (q) { return q.kind !== 'かみ合わせの確認'; }), 0).text));
  assert.strictEqual(X.verifyAnswer(F[0], { answer: '問題あり', quote: '必要な事項は、局長が定める' }), 'OK');
  const P = Array.from(X.buildPrompts(o.r.docs, o.Q, [])).filter(function (p) { return p.kind === '確認票'; }), ids = [].concat.apply([], P.map(function (p) { return Array.from(p.ids); }));          // 1つずつ渡すときも、全部の質問がちょうど1回ずつ入る
  assert.deepStrictEqual(ids.slice().sort(), o.Q.map(function (q) { return q.id; }).sort()); P.forEach(function (p) { p.ids.forEach(function (i) { assert.ok(p.text.indexOf(i) > 0, i); }); });
});
test('かみ合わせの答えは、その条と、引用で結ばれた条が変わったときだけ聞き直す', function () {
  const k = function (t, at) { return fit(ask(t)).filter(function (q) { return q.at === at; }).map(function (q) { return q.key; }).join(); };
  assert.strictEqual(k(FIT.replace('局長が定める', '部長が定める'), '第2条'), k(FIT, '第2条'));
  assert.notStrictEqual(k(FIT.replace('指導を受けなければ', '指導を受けるよう努めなければ'), '第2条'), k(FIT, '第2条')); assert.notStrictEqual(k(FIT.replace('に限る', 'を除く'), '第4条'), k(FIT, '第4条'));
});
test('2通りに読める文は、選ばなかった読み方も注に書くよう指示する', function () {
  ask().T.forEach(function (p) { assert.ok(/2通りに読める/.test(p.text), p.kind); });
});
test('1回に渡す量を決めると、入る分だけを渡す。残りは次に渡せる', function () {
  const o = ask(); let left = o.Q, n = 0; while (left.length) { const b = X.buildBatch(o.r.docs, [], left, 10); assert.strictEqual(b.qs, 1); left = left.slice(b.qs); n++; } assert.strictEqual(n, o.Q.length);
  assert.ok(X.buildBatch(o.r.docs, [], o.Q, 1e6).qs === o.Q.length);
});
test('回答のファイルを、UTF-8・Shift_JIS・UTF-16のどれでも読み、文字でないファイルは断る', function () {
  const t = '{"answer":"正しい"}', u16 = Buffer.from('\ufeff' + t, 'utf16le');
  assert.strictEqual(X.decodeText(Buffer.from(t)), t); assert.strictEqual(X.decodeText(Buffer.from('\ufeff' + t)), t);
  assert.strictEqual(X.decodeText(u16), t); assert.strictEqual(X.decodeText(Buffer.from(u16).swap16()), t);
  assert.strictEqual(X.decodeText(Buffer.from([0x90, 0xB3, 0x82, 0xB5, 0x82, 0xA2])), '正しい');
  assert.strictEqual(X.decodeText(Buffer.from([0x50, 0x4B, 3, 4, 0x14, 0, 6, 0])), null);
});
test('途中で切れた回答や、続けて貼った回答も、届いた分を読む', function () {
  const a = function (i) { return '{"id":"Q00' + i + '-abc","answer":"正しい","quote":"第1条の「補助」[注] {"}'; }, ids = function (s) { return Array.from(X.readAnswers(s).ans, function (x) { return x.id.slice(0, 4); }).join(); };
  assert.strictEqual(ids('```json\n[' + a(1) + ',\n' + a(2) + ']\n```\nでは続きです [参考]\n[' + a(3) + ']'), 'Q001,Q002,Q003');
  assert.strictEqual(ids('[' + a(1) + ',' + a(2) + ',{"id":"Q003-abc","answer":"正'), 'Q001,Q002'); assert.strictEqual(ids('[' + a(1) + ',{"id":"Q009-abc","answer":"正"しい"},' + a(2) + ']'), 'Q001,Q002');
  assert.strictEqual(ids('{"回答":[' + a(1) + ']}'), 'Q001'); assert.strictEqual(ids('回答はありません'), '');
});
test('表は、最後まで届いたものだけを使う', function () {
  const row = '{"ID":"R1","開始":"公告日","条件":"","原文":"あ"}', ok = X.readAnswers('{"条件":[' + row + '],"前提":[]}\n{"数値":[],"前提":[]}'), ng = X.readAnswers('{"条件":[' + row + ',{"ID":"R2","開');
  assert.strictEqual(ok.tables.length, 2); assert.strictEqual(ok.torn, false); assert.strictEqual(ng.tables.length, 0); assert.strictEqual(ng.torn, true);
});
test('根拠は、引用先の条のどこから抜き出しても照合できる。ほかの条の文は通さない', function () {
  const o = ask(LAW.replace('定める。', '定める。' + 'あ'.repeat(1300) + '末尾の文。')), q = o.Q.filter(function (x) { return x.at === '第2条' && /第1条/.test(x.ask); })[0], v = function (t) { return X.verifyAnswer(q, { answer: '正しい', quote: t }); };
  assert.strictEqual(v('末尾の文。'), 'OK'); assert.strictEqual(v('５万円を上限とする'), 'OK'); assert.ok(/原文にない/.test(v('費用に充てる'))); assert.ok(/根拠がない/.test(v('')));
});
/** 渡す文の中の条文（JSON）を取り出す */
const passed = function (P, kind) { return [].concat.apply([], Array.from(P).filter(function (p) { return p.kind === kind; }).map(function (p) { return JSON.parse(p.text.slice(p.text.indexOf('【条文】\n') + 5)); })); };
test('長い別表も、途中で切らずに全部渡す', function () {
  const rows = []; for (let i = 1; i <= 400; i++) rows.push(i + '　事業その' + i + '　面積が' + i + 'ヘクタール以上であり、届出の日から' + i + '日以内に着手するもの');
  const D = run(doc('第１条　対象は、別表に掲げるとおりとする。\n別表\n' + rows.join('\n'))).docs;
  [['条件化', X.buildPrompts(D, [], [])], ['数値化', X.buildNumPrompts(D, [])]].forEach(function (x) { const t = passed(x[1], x[0]).filter(function (o) { return o.箇所 === '別表'; }).map(function (o) { return o.原文; }).join('\n'); rows.forEach(function (r) { assert.ok(t.indexOf(X.norm(r)) >= 0, x[0] + '：' + r); }); });
  X.buildNumPrompts(D, []).forEach(function (p) { assert.ok(p.text.length < 30000, String(p.text.length)); });
});
test('別表の中の(1)・(2)の行も、AIに渡す', function () {
  const D = run(doc('第１条　対象は、別表に掲げるとおりとする。\n別表\n太陽電池発電所の設置\n次のいずれにも該当すること。\n(1)　面積が3ヘクタール以上であること。\n(2)　出力が10パーセント以上増加しないこと。\n風力発電所の設置')).docs;
  assert.strictEqual(passed(X.buildNumPrompts(D, []), '数値化')[0].原文, '太陽電池発電所の設置\n次のいずれにも該当すること。\n(1) 面積が3ヘクタール以上であること。\n(2) 出力が10パーセント以上増加しないこと。\n風力発電所の設置');
});
test('「規則で定める期間内に」「期間は、60日とする」の条文も、期間の規定として渡す', function () {
  const D = run(doc('第１条　市長は、規則で定める期間内に、意見を述べるものとする。\n第２条　前条の期間は、60日とする。\n第３条　この要綱は、市の施策を定める。')).docs;
  assert.deepStrictEqual(passed(X.buildPrompts(D, [], []), '条件化').map(function (o) { return o.箇所 + o.種別; }), ['第1条期間', '第2条期間']);
});
test('期間の規定を準用する条文は、準用先の原文を付けて渡す', function () {
  const D = run(doc('第１条　書類は、公告の日から30日以上公表するものとする。\n第２条　第１条の規定は、報告書について準用する。\n第３条　この要綱は、市の施策を定める。\n第４条　第３条の規定は、報告書について準用する。')).docs, L = passed(X.buildPrompts(D, [], []), '条件化');
  assert.deepStrictEqual(L.map(function (o) { return o.箇所 + o.種別; }), ['第1条期間', '第2条準用']); assert.deepStrictEqual(L[1].準用先, ['A 第1条: 書類は、公告の日から30日以上公表するものとする']);
});
test('準用先とするのは「○○の規定は、…準用する」の○○だけにする。「から…まで」の途中の条も含める', function () {
  const at = function (t) { const D = run(doc('第１条　書類は、公告の日から30日以上公表するものとする。\n第２条　意見は、公告の日から14日以内に提出するものとする。\n第３条　図書は、公告の日から20日間縦覧に供するものとする。\n第４条　' + t)).docs; return passed(X.buildPrompts(D, [], []), '条件化').filter(function (o) { return o.種別 === '準用'; }).map(function (o) { return o.準用先.map(function (x) { return x.slice(2, 5); }).join(''); }); };
  assert.deepStrictEqual(at('第１条の規定は、第２条の意見の公表について準用する。'), ['第1条']);
  assert.deepStrictEqual(at('第１条から第３条までの規定（第２項を除く。）は、報告書について準用する。'), ['第1条第2条第3条']);
  assert.deepStrictEqual(at('第１条及び第３条の規定は、報告書について準用する。'), ['第1条第3条']);
  assert.deepStrictEqual(at('第５条において準用する第１条の規定により公表した者は、届け出るものとする。'), []);
});
test('渡す文で、箇所・始まりのない期限・施行期日・注の書き方を決める', function () {
  const D = run(TBL[0]).docs, a = X.buildPrompts(D, [], []).filter(function (p) { return p.kind === '条件化'; })[0].text, b = X.buildNumPrompts(D, [])[0].text;
  [/開始を空/, /施行期日/, /"注":\[\]/].forEach(function (re) { assert.ok(re.test(a), String(re)); }); [/割り算/, /"注":\[\]/].forEach(function (re) { assert.ok(re.test(b), String(re)); });
});
test('下書きの取込みで、細かい箇所の古い下書きも入れ替え、人が直した行は残す', function () {
  const D = run(TBL[0]).docs, K = ['ID', '文書', '箇所', '項目', '単位', '区分', '条件', '式', '原文'], old = function (at, o) { return nrow(Object.assign({ 箇所: at, 項目: '旧' + at }, o)); };
  const L = [old('別表1の1の項'), old('別表1の2の項', { 済: true }), old('別表2の1の項'), old('第1条第1号', { 手: true }), old('第1条第2号')], prem = [], notes = [];
  const T = [{ 数値: [nrow({ 箇所: '別表1の1の項', 項目: '新1' }), nrow({ ID: 'N2', 箇所: '別表1の2の項', 項目: '新2' }), nrow({ ID: 'N3', 箇所: '第1条第2号', 項目: '新3' })], 前提: [{ 式: '補助率 = 1/2', 説明: '' }, { 式: '「修正」 = 別表2（第34条関係）、「変更」 = 別表3', 説明: '用語' }, { 式: '増加率 = 増加分 / 元の値', 説明: '' }], 注: ['別表2は行にしていない'] }];
  const r = X.mergeRows({ L: L, prem: prem, notes: notes, docs: D, K: K, key: '数値', at: ['A 別表1', 'A 第1条'] }, T);
  assert.deepStrictEqual(L.map(function (x) { return x.項目; }), ['旧別表1の2の項', '旧別表2の1の項', '旧第1条第1号', '旧第1条第2号', '新1']);
  assert.deepStrictEqual([r.added, r.kept, r.moved], [1, 2, 2]); assert.deepStrictEqual(prem.map(function (p) { return p.式; }), ['補助率 = 1/2']);
  assert.deepStrictEqual(notes, ['別表2は行にしていない', '「修正」 = 別表2（第34条関係）、「変更」 = 別表3（用語）', '増加率 = 増加分 / 元の値']);
});

console.log('一括出力');
test('指摘・読み取り・引用・本文を、1つの文にまとめる', function () {
  const src = [doc('（趣旨）\n第１条　あ。\n第２条　次のとおり。\n(1)　い\n第３条　前項による。第９条による。')], r = X.totsugo(src);
  const o = { ver: 'v1', name: '試し', at: '2026-01-02 03:04', docs: src, res: r, tables: [{ name: '引用一覧', rows: [['箇所', '引用'], ['第3条', 'あ\tい\nう']] }], smt: ['(assert true)'] }, t = X.buildReport(o);
  ['試し', 'v1', '2026-01-02 03:04', '誤り 2件', '[誤り] A 第3条 ／ 引用先なし ／ 第9条', '第2条\t1\t1\t', '第3条\tあ い う', '(assert true)', '第１条　あ。'].forEach(function (w) { assert.ok(t.indexOf(w) >= 0, 'ない: ' + w + '\n' + t); });
  const u = X.buildReport(Object.assign({}, o, { off: { 条文の本文: true, 引用一覧: true } })); assert.ok(u.indexOf('第１条　あ。') < 0 && u.indexOf('あ い う') < 0 && u.indexOf('第9条') > 0);
});
test('式でない説明の文が前提に入っていたら、条件の名前とせずに「注」へ移す', function () {
  const o = { L: [], prem: [], notes: [], docs: run(doc('第１条　あ。')).docs, K: ['ID', '文書', '箇所', '覆う規定', '原文'], key: '条件', at: [] };
  X.mergeRows(o, [{ 条件: [], 前提: [{ 式: '施行日は公布日とする説明', 説明: '' }, { 式: '廃止 でない', 説明: '' }, { 式: '事後調査あり', 説明: '' }] }]);
  assert.deepStrictEqual([o.prem.map(function (x) { return x.式; }), o.notes], [['廃止 でない', '事後調査あり'], ['施行日は公布日とする説明']]);
});
test('AIの回答のうち、人が確かめるものだけを選ぶ', function () {
  const q = function (key, kind, options) { return { key: key, mk: 'm', kind: kind, doc: 'A', at: '第1条', ask: '問', options: options }; }, Y = ['正しい', '誤り', '判断できない'], F = ['問題あり', '問題なし', '判断できない'];
  const Q = [q('a', '引用の確認', Y), q('b', '引用の確認', Y), q('c', '引用の確認', Y), q('d', '引用の確認', Y), q('e', '指摘の確認', F), q('f', '指摘の確認', F), q('g', '引用の確認', Y), q('h', '引用の確認', Y)];
  const ans = { a: { answer: '正しい', check: 'OK' }, b: { answer: '誤り', check: 'OK' }, c: { answer: '判断できない', check: '人が確認' }, d: { answer: '正しい', check: '要再確認：根拠がない' }, e: { answer: '問題あり', check: 'OK' }, f: { answer: '問題なし', check: 'OK' }, g: { answer: '誤り', check: 'OK' } };
  assert.deepStrictEqual(Array.from(X.aiTodo(Q, ans, { g: '正しい' }), function (x) { return x.q.key + '：' + x.why; }), ['b：AIの回答は「誤り」', 'c：AIは判断できなかった', 'd：要再確認：根拠がない', 'e：AIの回答は「問題あり」']);
});
test('期間の行を原文と突き合わせ、日数・起算・前後・区分の食い違いを知らせる', function () {
  const see = function (text, o, prem, more) { const D = run(doc('第１条　' + text)).docs, r = row(Object.assign({ 原文: text.replace(/。$/, '') }, o)); assert.strictEqual(X.verifyRule(r, D), 'OK'); return Array.from(X.misread(r, D, [r].concat(more || []), prem || [])).join(' ／ '); };
  const pub = '市長は、図書を公告の日から起算して30日間縦覧に供しなければならない。', ask = '申請者は、通知の日から14日以内に届け出なければならない。', pre = '事業者は、着手する日の14日前までに届け出なければならない。';
  assert.strictEqual(see(pub, { 開始: '公告日', 終了: '公告日+29' }), '');
  assert.match(see(pub, { 開始: '公告日', 終了: '公告日+30' }), /起算.*「\+29」/);
  assert.match(see(pub, { 開始: '公告日', 終了: '公告日+19' }), /「\+19」.*原文/);
  assert.match(see(pub, { 開始: '公告日', 終了: '' }), /「30日」.*式にない/);
  assert.strictEqual(see(pub, { 開始: '公告日', 終了: '縦覧満了日' }, [{ 式: '縦覧満了日 = 公告日+29' }]), '');      // 日数を前提に書いてもよい
  assert.match(see(pub, { 開始: '公告日', 終了: '縦覧満了日' }, [{ 式: '縦覧満了日 = 公告日+30' }]), /「\+29」/);
  assert.match(see(pub, { 開始: '公告日', 終了: '公告日+29', 区分: '禁止' }), /文末は「義務」/);
  assert.strictEqual(see(ask, { 開始: '通知日', 終了: '通知日+14' }), ''); assert.match(see(ask, { 開始: '通知日', 終了: '通知日+13' }), /「\+14」/); assert.strictEqual(see(ask, { 開始: '通知日', 終了: '通知日+2週間' }), '');
  assert.strictEqual(see(pre, { 開始: '', 終了: '着手日-14' }), ''); assert.match(see(pre, { 開始: '', 終了: '着手日+14' }), /「-14」/);
  assert.strictEqual(see('意見を有する者は、満了の日の翌日から起算して２週間を経過する日までに、これを述べることができる。', { 区分: '権限', 開始: '公告日', 終了: '満了日+14' }), '');
  assert.strictEqual(see('市長は、公告の日から１月間縦覧に供するものとする。', { 開始: '公告日', 終了: '公告日+1か月-1' }), ''); assert.match(see('市長は、公告の日から１月間縦覧に供するものとする。', { 開始: '公告日', 終了: '公告日+2か月' }), /「\+2か月」/);
  assert.match(see(ask, { 開始: '通知日', 終了: '通知日+14', 区分: '禁止', 原文: '届け出なければならない。' }), /文末は「義務」/);      // 原文の終わりに「。」があってもよい
  assert.strictEqual(see('事業者は、申請書を提出する日前３月以内に点検を行わなければならない。', { 開始: '申請日-3か月', 終了: '申請日' }), '');
  assert.strictEqual(see('業者は、しゅん工の日から１年以内に支障を生じたときは、修繕しなければならない。', { 開始: 'しゅん工日', 終了: 'しゅん工日+1年' }), '');
  ['登録を受けた者は、期間満了前１月以内に更新を受けなければならない。', '登録を受けた者は、１月以内に撮影した写真を出さなければならない。'].forEach(function (t) { assert.strictEqual(see(t, { 開始: '満了日-1か月', 終了: '満了日' }), ''); });
  assert.strictEqual(see('前項の許可の期間は、３年を超えることができない。', { 区分: '権限', 開始: '許可日', 終了: '許可日+3年' }), '');      // 期間の上限は、禁止とは読まない
  assert.strictEqual(see('市長は、期限を１年間延長することができる。', { 区分: '権限', 開始: '', 終了: '初日+2年' }), ''); assert.match(see('市長は、期限を１年間延長することができる。', { 区分: '権限', 開始: '', 終了: '初日+12年' }), /合わない/);      // 元の期間＋延長
  assert.strictEqual(see('農業委員会は、勧告の日の翌日から起算して三月間、公示をしないものとする。', { 区分: '禁止', 開始: '勧告日+1', 終了: '勧告日+3か月' }), '');
  assert.strictEqual(see('雇入れの日から起算して一年六箇月を経過した日に与えなければならない。', { 開始: '雇入日+18か月', 終了: '' }), '');
  assert.match(see('何人も、許可の日から３年間譲渡を行ってはならない。', { 開始: '許可日', 終了: '許可日+3年' }), /文末は「禁止」/);
  assert.strictEqual(see('市長は、平成11年４月１日以後に、第５条の規定による縦覧について準用する。', { 開始: '公告日', 終了: '公告日+29' }), '');      // 日付は日数と読まない。準用の日数は、ほかの条にある
});
test('金額・基準値の行を原文と突き合わせ、境目・向き・数字の食い違いを知らせる', function () {
  const see = function (text, o, more, prem) { const D = run(doc('第１条　' + text)).docs, r = nrow(Object.assign({ 箇所: '第1条', 区分: '算定', 原文: text.replace(/。$/, '') }, o)); assert.strictEqual(X.verifyNum(r, D, X.consts(prem || [])), 'OK'); return Array.from(X.misread(r, D, [r].concat(more || []), prem || [])).join(' ／ '); };
  const a = '設置費が５万円以上10万円未満の場合は、設置費の２分の１に相当する額とする。', ok = { 条件: '設置費 >= 50000 かつ 設置費 < 100000', 式: '設置費 * 1/2' };
  assert.strictEqual(see(a, ok), '');
  assert.match(see(a, Object.assign({}, ok, { 条件: '設置費 > 50000 かつ 設置費 < 100000' })), /「5万円以上」.*「> 50000」/);
  assert.match(see(a, Object.assign({}, ok, { 条件: '設置費 >= 50000 かつ 設置費 >= 100000' })), /「10万円未満」.*「>= 100000」/);
  assert.match(see(a, Object.assign({}, ok, { 式: '設置費 * 1/3' })), /「1\/3」.*原文の欄にない.*「2分の1」.*式にない/);
  assert.match(see(a, { 条件: '設置費 >= 50000', 式: '設置費 * 1/2' }), /「10万円未満」.*式にない/);
  assert.strictEqual(see(a, { 条件: '50000 <= 設置費 かつ 設置費 >= 100000 でない', 式: '設置費 / 2' }), '');      // 逆向きや否定で書いてもよい
  assert.strictEqual(see(a, { 条件: '設置費 >= 50000 かつ 設置費 < 100000', 式: '設置費 * 補助率' }, [], [{ 式: '補助率 = 1/2' }]), '');
  assert.strictEqual(see('額は、３万円を超えることができない。', { 区分: '基準', 式: '補助額 <= 30000' }), ''); assert.match(see('額は、３万円を超えることができない。', { 区分: '基準', 式: '補助額 < 30000' }), /「3万円を超えることができない」/);
  assert.strictEqual(see('増加率は、10パーセント未満とする。', { 区分: '基準', 式: '増加率 < 10' }), ''); assert.strictEqual(see('増加率は、10パーセント未満とする。', { 区分: '基準', 式: '増加率 < 10%' }), '');
  assert.strictEqual(see('額は、５万円以上の場合は１万円、その他の場合は５千円とする。', { 条件: '設置費 < 50000', 式: '5000' }, [nrow({ 箇所: '第1条', 区分: '算定', 条件: '設置費 >= 50000', 式: '10000', 原文: '額は、５万円以上の場合は１万円、その他の場合は５千円とする' })]), '');      // 同じ原文を分けた行は、合わせて見る
  const D = run(doc('第１条　額は、次のとおりとする。\n(1)　設置費が５万円未満の場合　３万円\n(2)　設置費が５万円以上の場合　４万円')).docs, r = nrow({ 箇所: '第1条', 区分: '算定', 条件: '設置費 < 50000', 式: '40000', 原文: '設置費が５万円未満の場合　３万円' });
  assert.match(Array.from(X.misread(r, D, [r], [])).join(), /「40000」.*同じ条にはある/);
  assert.match(see('処理能力は、１日当たり100キロリットル以上とする。', { 区分: '基準', 式: '処理能力 > 100' }), /「100キロリットル以上」/);
  // 位取りの漢数字と小数
  [['定格出力が二二・五キロワット以上のものに限る。', '出力 >= 22.5', '出力 >= 2.25'], ['混練容量が〇・四五立方メートル以上のものに限る。', '容量 >= 0.45', '容量 >= 4.5'], ['重量が二〇〇キログラム以上のものに限る。', '重量 >= 200', '重量 > 200'], ['能力が二九四キロニュートン以上のものに限る。', '能力 >= 294', '能力 > 294'], ['位置図は縮尺３,０００分の１以上とする。', '縮尺の分母 <= 3000', '縮尺の分母 <= 300']].forEach(function (x) { assert.strictEqual(see(x[0], { 区分: '基準', 式: x[1] }), '', x[0]); assert.notStrictEqual(see(x[0], { 区分: '基準', 式: x[2] }), '', x[0]); });
  assert.strictEqual(see('障害程度等級が４級以上に該当する者とする。', { 区分: '基準', 式: '等級 <= 4' }), '');      // 級は、数字の小さいほうが上のことがある
  assert.strictEqual(see('百万円を超え五百万円までの部分は、その価額一万円までごとに二十円とする。', { 条件: '価額 > 1000000 かつ 価額 <= 5000000', 式: '切上げ(価額 - 1000000, 10000) * 20 / 10000' }), '');
  assert.match(see('出力１キロワット当たり５万円とし、１００万円を超えるときは１００万円とし、１,０００円未満の端数は切り捨てる。', { 式: '切捨て(小さい方(出力 * 50000, 1000000), 10000)' }), /10000/);
  ['25', '25/100'].forEach(function (v) { assert.strictEqual(see('使用者は、二割五分以上の率の割増賃金を支払う。', { 区分: '下限', 式: v }), ''); }); assert.match(see('使用者は、二割五分以上の率の割増賃金を支払う。', { 区分: '下限', 式: '35' }), /「二割五分以上」/);
  assert.strictEqual(see('全労働日の八割以上出勤した者は、三年以下とし、過半とする。', { 区分: '上限', 条件: '出勤率 >= 80 かつ 割合 > 1/2', 式: '36' }), '');      // 百分率、月数、過半
  assert.strictEqual(see('第３条の規定中「158,000円」とあるのは「114,000円」とする。', { 式: '114000' }), '');
  assert.match(see('地上階数２以下のものとする。', { 区分: '基準', 式: '地上階数 < 2' }), /「2以下」/); assert.match(see('延べ面積の２分の１以上を居住の用に供するものとする。', { 区分: '基準', 式: '居住面積 > 延べ面積 * 1/2' }), /「2分の1以上」/);
  const E = run(doc('第１条　延長が３メートル以下の管は、次のとおりとし、1,000円未満は切り捨てる。\n(1)　管の内径　75ミリメートル以上\n２　風速５メートル以上の時は、掲揚しないこと。')).docs, at = function (o) { const x = nrow(Object.assign({ 箇所: '第1条' }, o)); assert.strictEqual(X.verifyNum(x, E, {}), 'OK'); return Array.from(X.misread(x, E, [x], [])).join(); };
  assert.strictEqual(at({ 条件: '延長 <= 3', 式: '内径 >= 75', 原文: '管の内径 75ミリメートル以上' }), '');      // 条件は、柱書きから取ってよい
  assert.strictEqual(at({ 式: '内径 >= 75 かつ 延長 <= 3', 原文: '管の内径 75ミリメートル以上' }), '');
  assert.match(at({ 条件: '延長 < 3', 式: '内径 >= 75', 原文: '管の内径 75ミリメートル以上' }), /「3メートル以下」/);
  assert.match(at({ 条件: '延長 <= 4', 式: '内径 >= 75', 原文: '管の内径 75ミリメートル以上' }), /「4」/);
  assert.strictEqual(at({ 箇所: '第1条第2項', 式: '風速 < 5', 原文: '風速５メートル以上の時は、掲揚しないこと' }), ''); assert.match(at({ 箇所: '第1条第2項', 式: '風速 > 5', 原文: '風速５メートル以上の時は、掲揚しないこと' }), /「> 5」/);
});
test('原文と食い違う行は、検査には使い、「表の直し」で知らせる。人が確認した行は知らせない', function () {
  const D = run(doc('第１条　市長は、公告の日から起算して30日間縦覧に供しなければならない。')).docs, r = row({ 開始: '公告日', 終了: '公告日+30', 原文: '公告の日から起算して30日間縦覧に供しなければならない' });
  const f = X.tableFixes(D, [r], [], [], []); assert.deepStrictEqual([f.use.length, f.unused, Array.from(f.rows, function (x) { return [x.level, x.kind, x.ids].join(' / '); })], [1, 0, ['表の直し / 原文との食い違い / R1']]);
  assert.strictEqual(X.tableFixes(D, [Object.assign({}, r, { 済: true })], [], [], []).rows.length, 0);
});
test('検査に使っていない行と式の誤りを、条文の誤りと分けて、理由ごとにまとめる', function () {
  const D = run(TBL[0]).docs, good = row({ 終了: '届出日', 原文: '事業者は、次に掲げる日までに届け出なければならない' }), R = [good, Object.assign({}, good, { ID: 'R2', 開始: '', 終了: '' }), Object.assign({}, good, { ID: 'R3', 開始: '', 終了: '' }), Object.assign({}, good, { ID: 'R4', 原文: 'この条文にはない文章' })];
  const f = X.tableFixes(D, R, [], [{ 式: '届出日 <= ', 説明: '' }], []);
  assert.deepStrictEqual(Array.from(f.rows, function (r) { return [r.level, r.kind, r.ids].join(' / '); }), ['表の直し / 検査していない行 / R2、R3', '表の直し / 検査していない行 / R4', '表の直し / 式の誤り / ']);
  assert.deepStrictEqual([f.use.length, f.nuse.length, f.unused], [1, 0, 3]);
});
test('行の文書が作業に入っていないときは、その名前を示して知らせる', function () {
  const D = run(TBL[0]).docs, was = { 原文: '事業者は、次に掲げる日までに届け出なければならない' };
  assert.strictEqual(X.verifyRule(row(Object.assign({}, was, { 文書: '条例' })), D), '要修正：文書「条例」がこの作業に入っていない');
  assert.strictEqual(X.verifyRule(row(Object.assign({}, was, { 文書: '' })), D), '要修正：文書が空');
  assert.strictEqual(X.verifyNum(nrow({ 文書: '条例' }), D, {}), '要修正：文書「条例」がこの作業に入っていない');
  assert.strictEqual(X.verifyNum(nrow({ 文書: '' }), D, {}), '要修正：文書が空');
});
test('略称に全角の英数字があっても、AIの下書きの行と結びつける', function () {
  const D = run(doc('第１条　届出は、受理した日から３日以内にする。', { id: '令和８年要綱' })).docs, o = { L: [], prem: [], notes: [], docs: D, K: ['ID', '文書', '箇所', '区分', '条件', '開始', '終了', '覆う規定', '原文'], key: '条件', at: [] };
  X.mergeRows(o, [{ 条件: [{ ID: 'R1', 文書: '令和８年要綱', 箇所: '第1条', 区分: '義務', 終了: '受理日+3', 原文: '受理した日から3日以内にする' }] }]);
  assert.strictEqual(X.verifyRule(o.L[0], D), 'OK'); assert.ok(X.sourceOf(o.L[0], D)); assert.strictEqual(X.strayRows(o.L, D).length, 0);
});
test('全角と半角だけが違う略称の文書が両方あるときは、同じ書き方の方に結びつける', function () {
  const D = [{ id: '要綱Ａ' }, { id: '要綱A' }]; assert.deepStrictEqual([X.docOf({ 文書: '要綱A' }, D), X.docOf({ 文書: '要綱Ａ' }, D)], [D[1], D[0]]);
});
test('作業に入っていない文書の行を選ぶ。文書の欄が空の行は、書きかけなので選ばない', function () {
  const L = [{ ID: 'R1', 文書: '条例' }, { ID: 'R2', 文書: 'A' }, { ID: 'R3', 文書: '' }, { ID: 'R4' }, { ID: 'R5', 文書: '規則' }, { ID: 'R6', 文書: '条例' }], g = X.strayRows(L, [{ id: 'A' }]);
  assert.deepStrictEqual(Array.from(g, function (r) { return r.ID; }), ['R1', 'R5', 'R6']); assert.strictEqual(X.rowsByDoc(g), '「条例」2行、「規則」1行');
});
test('行をまとめて消すと、残る行のない依頼は、もう一度渡せるように戻す', function () {
  const r = function (ID, d, mk) { return { ID: ID, 文書: d, 元: mk }; }, w = { rules: [r('R1', '条例', 'm1'), r('R2', 'A', 'm2'), r('R3', '条例', 'm2')], nums: [r('N1', '条例', 'm3'), r('N2', 'A')], done: { m1: 1, m2: 1, m3: 1, m4: 1 } };
  X.dropRows(w, [w.rules[0], w.rules[2], w.nums[0]]);
  assert.deepStrictEqual([w.rules.map(function (x) { return x.ID; }), w.nums.map(function (x) { return x.ID; })], [['R2'], ['N2']]); assert.deepStrictEqual(w.done, { m2: 1, m4: 1 });
});
test('一括出力の始めに、検査した範囲と、人が確かめるものの数を書く', function () {
  const r = run(doc('第１条　あ。\n第２条　第９条による。'));
  const o = { ver: 'v', name: '', at: '', docs: [{ id: 'A', title: '甲', text: '第１条　あ。' }], res: r, tables: [{ name: 'AI確認で人が確かめるもの', rows: [['箇所', '理由'], ['A 第2条', 'AIの回答は「誤り」']] }, { name: '指摘', rows: [[]] }, { name: '引用一覧', rows: [['箇所'], ['あ']] }], scope: ['矛盾検査：誤り 0件、要確認 1件', '条件表：3行のうち1行は検査に使っていません（R2）'] };
  const L = X.buildReport(o).split('\n'), i = function (s) { return L.findIndex(function (l) { return l.indexOf(s) === 0; }); };
  assert.ok(i('矛盾検査：誤り 0件') > 0 && i('矛盾検査：誤り 0件') < i('## 読み取り')); assert.ok(i('条件表：3行のうち1行') < i('## 読み取り')); assert.ok(i('## AI確認で人が確かめるもの　1件') < i('## 読み取り')); assert.strictEqual(L.filter(function (l) { return /^## AI確認で人が確かめるもの/.test(l); }).length, 1);
});

console.log('Fableの検証で見つかった不具合');
test('長い別表を2回に分けて渡したとき、後の回答で前の回答の行を消さない', function () {
  const o = { L: [], prem: [], notes: [], docs: run(doc('第１条　別表のとおり。\n別表第１\n５の項　道路\n800の項　鉄道')).docs, K: ['ID', '文書', '箇所', '式', '覆う規定', '原文'], key: '数値', at: ['A 別表1'], live: ['m1', 'm2'] }, t = function (id, at) { return [{ 数値: [{ ID: id, 文書: 'A', 箇所: at, 式: id, 原文: '' }] }]; }, ids = function () { return o.L.map(function (r) { return r.ID; }); };
  X.mergeRows(Object.assign({ mk: ['m1'] }, o), t('N1', '別表1の5の項')); X.mergeRows(Object.assign({ mk: ['m2'] }, o), t('N2', '別表1の800の項')); assert.deepStrictEqual(ids(), ['N1', 'N2']);
  X.mergeRows(Object.assign({ mk: ['m1'] }, o), t('N3', '別表1の5の項')); assert.deepStrictEqual(ids(), ['N2', 'N3']);      // 同じ依頼をやり直したら、その分だけ入れ替える
  X.mergeRows(Object.assign({}, o, { mk: ['m9'], live: ['m9'] }), t('N4', '別表1の1の項')); assert.deepStrictEqual(ids(), ['N4']);      // 条文が変わった前の下書きは消す
});
test('番号のない別表の中の号や、「別表第1 2の項」を、正しい段落に当てる', function () {
  const at = function (t, a) { const u = X.findUnit(run(doc(t)).docs[0], a); return u ? u.at : 'なし'; };
  assert.strictEqual(at('第１条　別表のとおり。\n別表（第1条関係）\n(1)　会館\n(2)　体育館', '別表第1号'), '別表');
  const T = '第１条　別表第１、別表第２及び別表第12による。\n別表第１\n２の項　道路\n別表第２\n鉄道\n別表第12\n空港';
  assert.strictEqual(at(T, '別表第1 2の項'), '別表1'); assert.strictEqual(at(T, '別表第12'), '別表12'); assert.strictEqual(at(T, '別表第1の2の項'), '別表1');
  const U = '第１条　別表による。\n別表（第１条関係）\n１の項　ア　学校\n２の項　ア　病院'; assert.strictEqual(at(U, '別表1の項ア'), '別表'); assert.strictEqual(at(U, '別表2の項(1)'), '別表'); assert.strictEqual(at(U, '別表2'), 'なし');      // 渡した箇所「別表」に「1の項ア」を続けた形
  const B = '第１条　別表第１及び別表第１の２による。\n別表第１\n２の項　道路\n別表第１の２\n鉄道'; assert.strictEqual(at(B, '別表1の2の項'), '別表1'); assert.strictEqual(at(B, '別表第1の2'), '別表1の2'); assert.strictEqual(at(B, '別表1の2の3の項'), '別表1の2');
});
test('空白の原因が、覆う規定の条件にあるときは、「遅れて始まる場合だけ」とせず、前提の案も出さない', function () {
  const r = shown([rule({ 区分: '権限', 条件: '廃止 でない', 開始: '公告日', 終了: '' }), rule({ ID: 'R2', 主体: '住民', 行為: '意見提出', 区分: '権限', 開始: '公告日+7', 終了: '公告日+30', 覆う規定: 'R1' })]).filter(function (x) { return /空白/.test(x.k); })[0];
  assert.ok(r && !/遅れて/.test(r.msg), r && r.msg); assert.deepStrictEqual(r.fix, []);
});
test('知らない関数の形の式を、1つの名前として通さない', function () {
  ['いずれか遅い方(公告日,通知日)', '遅い日（公告日、通知日）'].forEach(function (t) { assert.throws(function () { X.parseDate(t); }, null, t); });
  const D = run(doc('第１条　補助額を定める。')).docs; assert.notStrictEqual(X.verifyNum({ 文書: 'A', 箇所: '第1条', 項目: '補助額', 単位: '円', 区分: '算定', 条件: '', 式: '合計(設置費,工事費) * 1/2', 原文: '補助額を定める' }, D, {}), 'OK');
  assert.deepStrictEqual(plain(X.parseDate('縦覧満了日（準備書）+14')), { k: 'add', a: { k: 'ev', e: '縦覧満了日（準備書）' }, n: 14 });
});
test('「ならば発生(…)でない」は、空白がなくても読む', function () {
  ['廃止 ならば 発生(完了告示日) でない', '廃止 ならば発生(完了告示日) でない', '廃止ならば発生（完了告示日）でない'].forEach(function (t) { const p = [{ 式: t }], M = X.buildModel([rule({ 終了: '完了告示日' })], p); assert.deepStrictEqual(Array.from(M.errors), [], t); assert.ok(kinds([rule({ 終了: '完了告示日' })], p).indexOf('終わりなし R1') >= 0, t); assert.ok(X.premOk(p[0], '条件'), t); });
});
test('別の行為の期間の終わりや、「工事を施行する」を理由に、「終わりなし」を見落とさない', function () {
  const K = function (L) { return kinds(L).filter(function (k) { return !/逆転/.test(k); }); };
  assert.deepStrictEqual(K([rule({ 行為: '工事に着手する', 区分: '禁止', 開始: '縦覧開始日', 終了: '' }), rule({ ID: 'R2', 主体: '住民', 行為: '意見書を提出する', 区分: '権限', 開始: '縦覧開始日', 終了: '縦覧満了日+14' })]), ['終わりなし R1']);
  assert.deepStrictEqual(K([rule({ 行為: '縦覧に供する', 開始: '縦覧開始日', 終了: '' }), rule({ ID: 'R2', 主体: '住民', 行為: '意見書を提出する', 区分: '権限', 開始: '縦覧開始日', 終了: '縦覧満了日+14' })]), []);
  assert.deepStrictEqual(K([rule({ 行為: '工事を施行する', 区分: '禁止', 終了: '' })]), ['終わりなし R1']); assert.deepStrictEqual(K([rule({ 主体: '条例', 行為: '施行する', 開始: '施行日', 終了: '' })]), []);
});
test('名前から決めた前提が、書いてある前提とぶつかるときは、書いてある方を使う', function () {
  const M = X.buildModel([rule({ 開始: '更新日', 終了: '更新満了日' })], [{ 式: '更新満了日 < 更新日' }]);
  assert.deepStrictEqual(Array.from(M.auto), []); assert.ok(Array.from(M.notes).some(function (n) { return /更新日 <= 更新満了日/.test(n); })); assert.ok(kinds([rule({ 開始: '更新日', 終了: '更新満了日' })], [{ 式: '更新満了日 < 更新日' }]).every(function (k) { return !/前提/.test(k); }));
});
test('確認済みの行と箇所の書き方だけが違う下書きを重ねて入れない。注が文字列でも受け取る', function () {
  const o = { L: [{ ID: 'N1', 文書: 'A', 箇所: '別表1の2の項', 式: '1', 原文: '', 済: true }], prem: [], notes: [], docs: run(doc('第１条　別表第１による。\n別表第１\n２の項　道路')).docs, K: ['ID', '文書', '箇所', '式', '原文'], key: '数値', at: ['A 別表1'] };
  const r = X.mergeRows(o, [{ 数値: [{ ID: 'N9', 文書: 'A', 箇所: '別表第1の2の項', 式: '2', 原文: '' }], 注: '端数の扱いは別に定める' }]); assert.deepStrictEqual([o.L.length, r.kept, o.notes], [1, 1, ['端数の扱いは別に定める']]);
});
test('正しい条文を、書き誤りとしない', function () {
  ['建築物の柱又ははりは、耐火構造とする。', '申請者の父又ははは、届け出る。', '敷地ががけに接する場合は、擁壁を設ける。', '周辺ににおいが漏れないようにする。', '手数料の額は、ごみ袋1つ当たり、50円とする。', '手数料は、1ます当たり月額100円とする。', '次の者とする。\n(1)　ア）体育館　イ）公民館', 'a）及びb）に掲げる者とする。',
    '第2条第1項において準用する第１条又は第2条第2項において準用する第１条の規定に違反した者', '前条の規定において準用する第１条の規定による。'].forEach(function (t) { assert.deepStrictEqual(typo(t), [], t); });
  assert.deepStrictEqual(typo('届出書は市長がが定める。'), ['誤り 第2条 がが']); assert.deepStrictEqual(typo('前項第３号第１号に掲げる場合'), ['誤り 第2条 前項第3号第1号']);
});
test('ほかの箇所で「第○条において準用する」と書いている文書の、「の規定において準用する」を知らせる', function () {
  assert.deepStrictEqual(typo('前条第1項において準用する。\n２　前項において準用する第１条による。\n３　第１条の規定において準用する。', '表記のゆれ'), ['字句 第2条第3項 の規定において準用']);
});
test('正しい条文を、見出し・定義・数値・表記のゆれで指摘しない', function () {
  const k = function (t, w) { return Array.from(run(doc(t)).findings).filter(function (f) { return f.kind === w; }).map(function (f) { return f.at + ' ' + f.target; }); };
  assert.deepStrictEqual(k('（使用期間）\n第１条　施設を使用できる期間は１年とし、使用時間を超えてはならない。\n第２条　使用時間は、午前９時からとする。使用時間を守る。', '見出し'), []);
  assert.ok(!Array.from(run(doc('第１条　「都市計画事業」とは、事業をいう。都市計画事業を行う。都市計画事業とする。\n第２条　都市計画事業による。\n別表\n都市計画に定める事業（以下「都市計画対象事業」という。）')).findings).some(function (f) { return /が入っています/.test(f.reason); }));
  assert.deepStrictEqual(k('第１条　敷地の面積が500平方メートル以上のものとする。\n２　前項の敷地が1,000平方メートルを超える場合は、届け出る。', '数値'), []);
  assert.deepStrictEqual(k('第１条　事業の計画の変更をする。事業の計画の変更をし、事業の計画の変更とし、事業の計画の変更による。\n第２条　補助事業計画の変更をする。', '表記のゆれ'), []);
});
test('別表の読替えは、別表が省略されているときや、語が2行に分かれているときに指摘しない', function () {
  const t = function (w, body) { return Array.from(run(doc('第１条　別表第１による。\n第２条　別表第１中「' + w + '」とあるのは、「別の者」とする。\n別表第１（第１条関係）\n' + body)).findings).filter(function (f) { return f.kind === '読替え'; }).length; };
  assert.deepStrictEqual([t('100円', '（略）'), t('市内に住所を有する者', '市内に住所を\n有する者　100円'), t('市外の者', '市内に住所を\n有する者　100円')], [0, 0, 1]);
});
test('起こる例の日は、0日目より前にしない', function () {
  const L = [rule({ 開始: '', 終了: '着手日-30' }), rule({ ID: 'R2', 開始: '', 終了: '着手日-14' })], e = shown(L)[0]; assert.strictEqual(e.k, '要確認 期限の食い違い R1 と R2'); assert.strictEqual(e.ex, '着手日=30日目');
});

test('定義の中身は括弧の直前の名詞の並び。言い回し・番号・置き場所だけの違いは、定義の変更にしない', function () {
  const t = function (a, b) { return Array.from(run(doc(a, { id: '旧' }), doc(b, { id: '新', prev: '旧' })).findings).filter(function (f) { return f.kind === '定義の変更'; }).map(function (f) { return f.target; }); };
  const one = function (s) { return '第１条　甲市は、' + s + '（以下「対象」という。）を定める。\n第２条　対象による。'; };
  assert.deepStrictEqual(t(one('これを公表するとともに、知事又は区長'), one('当該情報を、規則で定めるところにより、知事又は区長')), []);
  assert.deepStrictEqual(t(one('これを公表するとともに、知事又は区長'), one('当該情報を公表するとともに、知事又は村長')), ['「対象」']);
  assert.deepStrictEqual(t(one('器具に起因して中毒した患者'), one('器具に起因する中毒患者')), []);
  assert.deepStrictEqual(t(one('法第58条第２項の規定による調査'), one('法第63条第２項の規定による調査')), []);
  assert.deepStrictEqual(t(one('法第58条第２項の規定による調査'), one('法第63条第２項の規定による検査')), ['「対象」']);
  assert.deepStrictEqual(t(one('病院及び診療所'), one('病院、診療所及び介護医療院')), ['「対象」']);
  assert.deepStrictEqual(t('第１条　甲市は、衛生に関する監視又は指導（以下「監視指導」という。）の実施に関する指針（以下「指針」という。）を定める。\n第２条　指針及び監視指導による。',
    '第１条　甲市は、衛生に関する監視又は指導（以下「監視指導」という。）を行う。\n第２条　甲市は、監視指導の実施に関する指針（以下「指針」という。）を定める。\n第３条　指針による。'), []);
  const two = '第１条　公園に存する工作物又は施設（以下「物件」という。）を管理する。\n第２条　物件による。\n附　則\n１　現に存する施設以外の物件又は設備（以下「物件」という。）は、なお従前の例による。';
  assert.deepStrictEqual(t(two, two), []);
});
console.log('見本');
test('見本を画面と同じ手順で検査しても、点検する文書についての結果は省かない', function () {
  const k = function (w) { const d = X.totsugo(w.docs).docs, T = X.tableFixes(d, w.rules || [], w.nums || [], w.prem || [], w.nprem || []); return Array.from(T.M.jobs).concat(Array.from(T.N.jobs)).filter(function (j) { return j.rules.length; }); };
  const a = k(X.SAMPLE).map(function (j) { return j.kind + ' ' + j.ids; }); ['終わりなし R1', '終わりなし R2', '期間の空白 R4 ← R2,R3', '期限の食い違い R1 と R2'].forEach(function (x) { assert.ok(a.indexOf(x) >= 0, x); });
  const b = k(X.SAMPLE2).map(function (j) { return j.kind + ' ' + j.ids; }); ['区分の空白 N1 と N2 と N3', '上限を超える N1 と N4', '基準の食い違い N5 と N6'].forEach(function (x) { assert.ok(b.indexOf(x) >= 0, x); });
});
test('見本（期間）の指摘と矛盾', function () {
  const S = X.SAMPLE, r = X.totsugo(S.docs);
  assert.ok(found(r).indexOf('要確認 / 新要綱 / 第1条 / 定義の変更 / 「図書等」') >= 0);
  assert.deepStrictEqual(Array.from(S.rules, function (x) { return X.verifyRule(x, r.docs); }), ['OK', 'OK', 'OK', 'OK']);
  S.rules.forEach(function (x) { assert.deepStrictEqual(Array.from(X.misread(x, r.docs, S.rules, S.prem)), []); });
  assert.deepStrictEqual(kinds(S.rules, S.prem), ['終わりなし R1', '終わりなし R2', '期間の空白 R4 ← R2,R3']);
});
test('見本（金額）の指摘と矛盾', function () {
  const S = X.SAMPLE2, r = X.totsugo(S.docs), N = X.buildNumModel(S.nums, S.nprem || []);
  assert.strictEqual(r.findings.length, 6);
  assert.deepStrictEqual(Array.from(S.nums, function (x) { return X.verifyNum(x, r.docs, {}); }), Array.from(S.nums, function () { return 'OK'; }));
  S.nums.forEach(function (x) { assert.deepStrictEqual(Array.from(X.misread(x, r.docs, S.nums, [])), []); });
  assert.deepStrictEqual(Array.from(N.jobs).filter(function (j) { return !j.ok && X.probe(j.f, N.units); }).map(function (j) { return j.kind + ' ' + j.ids; }),
    ['額の逆転 N1 と N2', '上限を超える N2 と N4', '上限を超える N3 と N4', '区分の空白 N1 と N2 と N3', '基準の食い違い N5 と N6']);
});
test('矛盾の結果から、もとの条文をたどれる', function () {
  // 結果のもとになる検査は、IDに出る規定をすべて持っている
  const S1 = X.SAMPLE, S2 = X.SAMPLE2;
  Array.from(X.buildModel(S1.rules, S1.prem).jobs).concat(Array.from(X.buildNumModel(S2.nums, S2.nprem || []).jobs)).forEach(function (j) {
    if (j.ids !== '前提') assert.deepStrictEqual(Array.from(j.rules, function (x) { return x.r.ID; }), j.ids.split(/ と | ← |,/), j.kind + ' ' + j.ids);
  });
  assert.deepStrictEqual(Array.from(X.buildModel([rule({ 終了: '' })], []).jobs).filter(function (j) { return j.fixed; }).map(function (j) { return j.rules.length; }), [1]);
  [S1, S2].forEach(function (s) { const D = X.totsugo(s.docs).docs; (s.rules || []).concat(s.nums || []).forEach(function (r) { const o = X.sourceOf(r, D); assert.ok(o && o.to > o.from, r.ID); }); });
  const D = run(doc('（額）\n第１条　補助額は、次のとおりとする。\n(1)　設置費が ５万円以下（税込み）のとき\n(2)　い\n２　前項の額は、３万円を上限とする。\n第２条　う。\n別表（第１条関係）\n種別　上限\n住宅　２万円')).docs;
  const hit = function (at, raw) { const o = X.sourceOf(nrow({ 箇所: at, 原文: raw }), D); return o && [o.caption, o.text.slice(o.from, o.to), o.text.split('\n').length]; };
  assert.deepStrictEqual(plain(hit('第1条第1項第1号', '（１）　設置費が５万円以下（税込み）のとき')), ['額', '設置費が 5万円以下（税込み）のとき', 4]);          // 条の全体を出し、原文の所を示す
  assert.deepStrictEqual(plain(hit('第1条第2項', '前項の額は、３万円を上限とする。')), ['額', '前項の額は、3万円を上限とする。', 4]);
  assert.strictEqual(hit('別表', '住宅　２万円')[1], '住宅 2万円');
  assert.strictEqual(hit('第1条第2項', '別の文である。')[1], '');          // 見つからなくても、条文は出す
  assert.strictEqual(hit('第9条', 'う。'), null); assert.strictEqual(X.sourceOf(nrow({ 文書: 'なし' }), D), null);
});
test('文の中の略称と行のIDを切り出す', function () {
  const cut = function (t, ids) { const P = plain(X.nameParts(t, ['法', '条例', '新要綱', '要綱', 'A(1)', ''], ids)); assert.strictEqual(P.map(function (p) { return p[0]; }).join(''), t); return P.filter(function (p) { return p[1]; }).map(function (p) { return p[1] + ':' + p[0]; }); };
  assert.deepStrictEqual(cut('新要綱第2条では当たるのに、条例 別表1と要綱附則では当たらない'), ['doc:新要綱', 'doc:条例', 'doc:要綱']);
  assert.deepStrictEqual(cut('計算方法第1条、旧要綱第3条、地方自治法第2条、法による方法、A(1) 第3条'), ['doc:A(1)']);          // 長い語の一部と、条の前にない語は除く
  assert.deepStrictEqual(cut('R1・R10がN2を超える（R1）', ['R1', 'N2']), ['id:R1', 'id:N2', 'id:R1']);
  assert.deepStrictEqual(cut('R1と第3条'), []); assert.deepStrictEqual(plain(X.nameParts('', [], [])), []);
});
console.log('e-Govからの取込み');
{ // 短い名前を、この中だけで使う
/** 本文の木を短く書く。E('タグ', 属性, 子...) */
const E = function (tag, attr) { return { tag: tag, attr: attr || {}, children: [].slice.call(arguments, 2) }; };
const S = function (t) { return E('Sentence', null, t); };
const para = function (num, label, text) { return E.apply(null, ['Paragraph', { Num: num }, E('ParagraphNum', null, label), E('ParagraphSentence', null, S(text))].concat([].slice.call(arguments, 3))); };
const art = function (num, title, caption) { return E.apply(null, ['Article', { Num: num }, caption ? E('ArticleCaption', null, caption) : E('ArticleCaption'), E('ArticleTitle', null, title)].concat([].slice.call(arguments, 3))); };
const item = function (title, cols) { return E.apply(null, ['Item', {}, E('ItemTitle', null, title), E.apply(null, ['ItemSentence', null].concat(cols))].concat([].slice.call(arguments, 2))); };
const tr = function () { return E.apply(null, ['TableRow', null].concat([].slice.call(arguments).map(function (t) { return E('TableColumn', null, S(t)); }))); };
const LAW = E('Law', null, E('LawNum', null, '令和元年法律第一号'), E('LawBody', null,
  E('LawTitle', null, 'テスト法'), E('TOC', null, E('TOCLabel', null, '目次')),
  E('MainProvision', null, E('Chapter', { Num: '1' }, E('ChapterTitle', null, '第一章　総則'),
    art('1', '第一条', '（目的）', para('1', '', E('Ruby', null, '瑕疵', E('Rt', null, 'かし'))), para('2', '２', '次のとおり。',
      item('一', [E('Column', null, S('用語')), E('Column', null, S('意味'))], E('Subitem1', null, E('Subitem1Title', null, 'イ'), E('Subitem1Sentence', null, S('細目')))),
      item('二', [S('本文。'), S('ただし、例外。')]))),
    art('1_2', '第一条の二', '', para('1', '', '次の表による。', E('TableStruct', null, E('Table', null, tr('区分', '額'), tr('甲', ''))))),
    art('2:4', '第二条から第四条まで', '', para('1', '', '削除')),
    art('5', '第五条', '', para('1', '', '古い書き方。'), para('2', '', '番号のない項。')))),
  E('SupplProvision', null, E('SupplProvisionLabel', null, '附　則'), para('1', '', '公布の日から施行する。')),
  E('SupplProvision', { AmendLawNum: '令和二年法律第二号' }, E('SupplProvisionLabel', null, '附　則'), para('1', '', '改正附則。')),
  E('AppdxTable', null, E('AppdxTableTitle', null, '別表第一'), E('RelatedArticleNum', null, '（第一条関係）'), E('TableStruct', null, E('Table', null, tr('甲', '一')))),
  E('AppdxStyle', null, E('AppdxStyleTitle', null, '様式第一'), E('StyleStruct', null, E('Style', null, E('Fig', { src: './a.pdf' }))))));

test('本文の木を文章にし、読み直した数が合う', function () {
  const o = X.egovRead(LAW);
  assert.strictEqual(o.text, ['第一章　総則', '（目的）', '第一条　瑕疵', '２　次のとおり。', '一　用語　意味', 'イ　細目', '二　本文。ただし、例外。',
    '第一条の二　次の表による。', '区分\t額', '甲\t', '第二条から第四条まで　削除', '第五条　古い書き方。', '２　番号のない項。', '附　則', '公布の日から施行する。',
    '別表第一（第一条関係）', '甲\t一', '様式第一', '［図］'].join('\n'));
  assert.deepStrictEqual(plain(o.n), [6, 8, 2]); assert.strictEqual(o.amends, 1);
  const d = X.parseDoc(doc(o.text));
  assert.deepStrictEqual(plain(X.egovDiff(o.n, doc(o.text))), []);
  assert.deepStrictEqual(Array.from(d.arts, function (a) { return a.key; }), ['1', '1の2', '2', '3', '4', '5']);
  assert.deepStrictEqual(Array.from(d.zones), ['別表1', '様式1']);
  assert.deepStrictEqual(plain(X.egovDiff([7, 8, 1], doc(o.text))), ['条が1つ少ない（e-Gov 7、読み取り 6）', '号が1つ多い（e-Gov 1、読み取り 2）']);
});
test('e-GovのURLと法令IDを読み、ほかは断る', function () {
  const id = '345AC0000000137', u = 'https://laws.e-gov.go.jp/law/' + id, rev = '20250601_504AC0000000068';
  [id, u, u + '/', u + '#Mp-Ch_1', u + '?tab=x', ' ' + u + ' '].forEach(function (s) { assert.deepStrictEqual(plain(X.egovRef(s)), { id: id, rev: '' }, s); });
  assert.deepStrictEqual(plain(X.egovRef(u + '/' + rev + '#x')), { id: id, rev: rev });
  assert.strictEqual(X.egovRef('321CONSTITUTION').id, '321CONSTITUTION');
  ['', '民法', '345AC000000013', id + '/' + rev, id + '?asof=2020-01-01', 'https://example.com/law/' + id, 'https://laws.e-gov.go.jp.example.com/law/' + id, u + '/../../x', 'https://laws.e-gov.go.jp/law/../' + id, 'http://laws.e-gov.go.jp/law/' + id, u + 'x']
    .forEach(function (s) { assert.strictEqual(X.egovRef(s), null, s); });
});
test('略称は、いまある略称と重ならない', function () {
  assert.strictEqual(X.egovName('Act', []), '法'); assert.strictEqual(X.egovName('Act', ['法', '法2']), '法3'); assert.strictEqual(X.egovName('Act', ['法'], true), '旧法');
  assert.strictEqual(X.egovName('CabinetOrder', ['法']), '令'); assert.strictEqual(X.egovName('MinisterialOrdinance', ['規則']), '規則2');
});
test('出典は一括出力に残り、本文を直すとそう書く', function () {
  const d = doc('第１条　あ。', { src: { num: '令和元年法律第一号', date: '2020-04-01', url: 'https://laws.e-gov.go.jp/law/345AC0000000137', got: '2026-01-02', mk: X.mark('第１条　あ。') } });
  assert.ok(/出典：e-Gov法令検索（令和元年法律第一号、/.test(X.egovNote(d))); assert.ok(X.egovNote(d).indexOf('変更あり') < 0); assert.ok(/取込み後に変更あり/.test(X.egovNote(Object.assign({}, d, { text: '第１条　い。' }))));
  const o = { ver: 'v', name: '', at: '', docs: [d], res: X.totsugo([d]), tables: [] };
  assert.ok(X.buildReport(o).indexOf(X.egovNote(d)) > 0); assert.ok(X.buildReport(Object.assign(o, { off: { 条文の本文: true } })).indexOf(X.egovNote(d)) > 0);
});
}

console.log('引用の行き先の残り');
/** 甲法（条は1・2、第1条に号）を登録して、条例を点検する */
const pair = function (text) { return run(doc('第１条　あ。\n一　い\n第２条　う。\n第３条の２　え。', { id: '法', title: '甲の保護に関する法律', check: false }), doc('第１条　甲の保護に関する法律（以下「法」という。）の施行。\n第１条の３　お。\n第２条　' + text, { id: 'A', title: '甲市甲の保護条例' })); };
const labels = function (r) { return Array.from(r.every, function (e) { return e.label; }); };
test('括弧の中の裸の条は、括弧の直前の文書になく、この文書にあれば、この文書の条', function () {
  only(pair('法第１条（第１条の３に規定するものに限る。）による。'), []);
  only(pair('法第１条第１号イ（第１条の３に係るものに限る。）による。'), []);
  assert.deepStrictEqual(labels(pair('法第１条（第２条に限る。）による。')), ['法第1条', '法第2条']);          // 両方にあるときは、直前の文書
  assert.deepStrictEqual(labels(pair('法第１条第１項第１号(1)（第２条に限る。）による。')), ['法第1条第1項第1号', '法第2条']);
  only(pair('法第１条（第９条に限る。）による。'), ['誤り / A / 第2条 / 引用先なし / 法第9条']);
});
test('「において準用する」の直後の裸の条は、この文書になく、直前の文書にあれば、その文書の条', function () {
  only(pair('法第１条において準用する第３条の２による。'), []);
  only(pair('法第１条において準用する第９条による。'), ['誤り / A / 第2条 / 引用先なし / 第9条']);
  assert.deepStrictEqual(labels(pair('法第１条において準用する第１条の３による。')), ['法第1条', '第1条の3']);
  only(run(doc('第１条　あ。\n第２条　乙法第１条において準用する第９条による。')), []);          // 登録していない法令でも、この文書にない条なら、その法令の条と読む
  only(run(doc('第１条　あ。\n第２条　乙法第１条の規定により、第９条の届出をする。')), ['要確認 / A / 第2条 / 引用先なし / 第9条']);          // 並びでも準用でもなければ、どちらの条か確かめてもらう
});
test('前の引用と並ぶ章の括弧の中の条は、前の引用の文書の条', function () {
  const r = run(doc('第１条　乙法施行令第22条、第４章の２（第48条の３（第１項に係る部分に限る。）を除く。）、第49条の３、第５章（第50条第５項（住所に係る部分に限る。）及び第７項、第53条第１項を除く。）及び第66条の規定は、準用する。'));
  only(r, []); assert.ok(Array.from(r.every).every(function (e) { return e.state === '未登録' && e.law === '乙法施行令'; }), JSON.stringify(plain(r.every.map(function (e) { return [e.raw, e.state, e.law]; }))));
});
test('別表の行の、文書名のない条は、直前の「法令名（年号第N号）」の行の法令の条', function () {
  const head = '第１条　別表による。\n', t = function (s) { return run(doc(head + s)); };
  const r = t('別表（第１条関係）\n乙法（昭和二十二年法律第１号）\n一　第４条第１項の事務\nイ　第５条の事務\n二　この法律（第98条第15項を除く。）の事務\n丙の防止、丁に関する法律（平成３年法律第２号。以下「丙法」という。） の事務\n一　第９条の事務');
  only(r, ['字句 / A / 別表 / 定義 / 「丙法」']); assert.deepStrictEqual(Array.from(r.every, function (e) { return e.state === '未登録' ? e.law : e.raw; }).slice(1), ['乙法', '乙法', '乙法', '丙の防止、丁に関する法律']);
  only(t('別表（第１条関係）\n第９条の事務'), ['誤り / A / 別表 / 引用先なし / 第9条']);          // 法令名の行がなければ、この文書の条
  only(t('別表（第１条関係）\n乙法（昭和二十二年法律第１号）第２条の事務\n第９条の事務'), ['要確認 / A / 別表 / 引用先なし / 第9条']);          // 行の途中の法令名は、見出しではない。どちらの条か確かめてもらう
  only(t('附　則\n乙法（昭和二十二年法律第１号） の施行の日から施行し、第９条を適用する。'), ['要確認 / A / 附則 / 引用先なし / 第9条']);
  only(run(doc('第１条　あ。', { id: '法', title: '甲法', check: false }), doc(head + '別表（第１条関係）\n甲法（昭和二十二年法律第１号）\n第１条の事務\n第９条の事務')), ['誤り / A / 別表 / 引用先なし / 甲法第9条']);
});
test('並びの2つ目が、前の文書になく、この文書にあれば、この文書の条', function () {
  const own = function (s) { return run(doc('第１条　あ。\n第２条　次のとおり。\n(6)　い\n第３条　う。\n第４条　え。', { id: '法', title: '甲法施行令', check: false }), doc('第１条　甲法施行令（以下「令」という。）の施行。\n第２条　次のとおり。\n(5)　あ\n(6)　い\n第７条　' + s + 'による。', { id: 'A', title: '甲市甲条例' })); };
  const to = function (r) { return Array.from(r.every, function (e) { return e.to.split(' ')[0]; }); };
  assert.deepStrictEqual(to(own('令第３条又は第２条第５号')), ['法', 'A']);
  assert.deepStrictEqual(to(own('令第３条又は第２条第６号')), ['法', '法']);          // 両方にあるときは、前の文書
  assert.deepStrictEqual(to(own('令第３条又は第７条')), ['法', '（なし）']);          // 号のない条は移さない（引用の直し忘れを隠さない）
  assert.deepStrictEqual(to(own('令第３条から第２条第５号まで')), ['法', '法']);          // 範囲の終わりは移さない
});
test('法令名の後の章の並びに続く条は、その法令の条', function () {
  const r = run(doc('第１条　乙に関する法律第２章第４節（第３款を除く。）、第57条の２及び第５章、第93条第１号による。'));
  only(r, []); assert.ok(Array.from(r.every).every(function (e) { return e.state === '未登録'; }));
});
test('「の表の第N号」は、表の番号で、号の引用ではない', function () {
  only(run(doc('第１条　あ。\n第２条　第１条の表の第２号及び第３号に掲げるもの並びに同号の表の第４号による。')), []);
});
test('「第N項において準用する」の項が、前の条になければ、この条の項', function () {
  const t = '第１条　あ。\n２　い。\n第２条　う。\n２　え。\n３　お。\n４　第２項において準用する第１条第１項若しくは第２項若しくは第３項において準用する第１条の規定による。';
  only(run(doc(t)), []);
  only(run(doc(t.replace('若しくは第３項において準用する', '若しくは第３項の'))), ['誤り / A / 第2条第4項 / 引用先なし / 第1条第3項']);
});
test('この条にない項番号は、同じ文の直前の引用の条の項', function () {
  const t = '第１条　あ。\n２　い。\n３　う。\n第２条　前条第３項の規定によりその例によることとされる第２項による。';
  only(run(doc(t)), []);
  only(run(doc(t.replace('される第２項', 'される第９項'))), ['誤り / A / 第2条 / 引用先なし / 第2条第9項']);
});
test('号の細目はワ以降も並びとして読む', function () {
  only(run(doc('第１条　あ。\n２　次のとおり。\n(1)　い\n第２条　前条第２項第１号ト及びワ、第１号カによる。')), []);
});
test('別表の行の下の「この法律」「この政令」は、行の法令。種類の違う呼び名と、行の法令名がない別表は、この文書', function () {
  const t = function (s) { return run(doc('第１条　別表による。\n別表（第１条関係）\n' + s)); }, laws = function (r) { return Array.from(r.every, function (e) { return e.state === '未登録' ? e.law : e.raw; }).slice(1); };
  const r = t('乙法（昭和二十二年法律第１号）\n各号の事務（この法律第20条第１項及び第21条の認可）並びにこの法律第２章（第８条を除く。）の事務\nこの法律第38条の２の規定（第45条において準用する場合を含む。）の事務');          // 条例の別表
  only(r, []); assert.deepStrictEqual(laws(r), ['乙法', '乙法', '乙法', '乙法', '乙法']);
  only(t('丙法施行令（昭和二十五年政令第２号）\nこの政令第４条の事務'), []);
  ['乙法（昭和二十二年法律第１号）\nこの条例第９条の事務', '乙法（昭和二十二年法律第１号）\nこの政令第９条の事務', '丙法施行令（昭和二十五年政令第２号）\nこの法律第９条の事務', '丁規則（昭和三十年規則第３号）\nこの規則第９条の事務', 'この法律第９条の事務'].forEach(function (s) { only(t(s), ['誤り / A / 別表 / 引用先なし / 第9条']); });
  only(run(doc('第１条　あ。', { id: '法', title: '甲法', check: false }), doc('第１条　別表による。\n別表（第１条関係）\n甲法（昭和二十二年法律第１号）\nこの法律第９条の事務')), ['誤り / A / 別表 / 引用先なし / 甲法第9条']);
});
test('条だけの引用に続く裸の項が、その条になく、この条にあれば、この条の項', function () {
  const t = '第１条　あ。\n第２条　い。\n２　う。\n３　え。\n４　';
  only(run(doc(t + '第１条若しくは第４項による。')), []);
  assert.deepStrictEqual(labels(run(doc(t + '第１条若しくは第４項による。'))), ['第1条', '第2条第4項']);
  only(run(doc(t + '第１条若しくは第９項による。')), ['誤り / A / 第2条第4項 / 引用先なし / 第1条第9項']);
});

console.log('「誤り」と言い切る条件');
const ref = function (law, text, o) { return run(doc(law, Object.assign({ id: '法', title: '甲法', check: false }, o)), doc('第１条　甲法（以下「法」という。）の施行。\n第２条　' + text, { id: 'A', title: '甲市甲条例' })); };
const lv = function (r) { return Array.from(r.findings).filter(function (f) { return f.doc === 'A'; }).map(function (f) { return f.level + ' ' + f.kind + ' ' + f.target; }); };
test('引用先の条の欠番の中は要確認、末尾の先は誤り', function () {
  const law = '第１条　あ。\n第３条　い。\n第４条　う。';
  const r = ref(law, '法第２条による。'); assert.deepStrictEqual(lv(r), ['要確認 引用先なし 法第2条']);
  assert.ok(/（甲法は読み取りに抜けがあるかもしれません）$/.test(r.findings.filter(function (f) { return f.doc === 'A'; })[0].reason));
  assert.deepStrictEqual(lv(ref(law, '法第９条による。')), ['誤り 引用先なし 法第9条']);
  assert.deepStrictEqual(lv(ref(law, '法第４条第５項による。')), ['誤り 引用先なし 法第4条第5項']);
  assert.deepStrictEqual(lv(ref(law, '法第１条第５項による。')), ['要確認 引用先なし 法第1条第5項']);          // 次の条が飛んでいる
  assert.deepStrictEqual(lv(ref('第３条　あ。\n第４条　い。', '法第１条による。')), ['要確認 引用先なし 法第1条']);          // 抜粋
});
test('引用先の条に項や号の欠番があるときは要確認', function () {
  const law = '第１条　あ。\n２　い。\n４　う。\n第２条　え。';
  assert.deepStrictEqual(lv(ref(law, '法第１条第３項による。')), ['要確認 引用先なし 法第1条第3項']);
  assert.deepStrictEqual(lv(ref(law, '法第２条第３項による。')), ['誤り 引用先なし 法第2条第3項']);
  assert.deepStrictEqual(lv(ref('第１条　次のとおり。\n(1)　あ\n(3)　い', '法第１条第２号による。')), ['要確認 引用先なし 法第1条第2号']);
});
test('e-Govの条・項の数と読み取った数が違う文書への引用は要確認。号の数と、本文を直した後は使わない', function () {
  const law = '第１条　あ。\n第２条　い。', src = function (n, o) { return { src: Object.assign({ n: n, mk: X.mark(law) }, o) }; };
  assert.deepStrictEqual(lv(ref(law, '法第９条による。', src([3, 3, 0]))), ['要確認 引用先なし 法第9条']);
  assert.deepStrictEqual(lv(ref(law, '法第９条による。', src([2, 3, 0]))), ['要確認 引用先なし 法第9条']);
  assert.deepStrictEqual(lv(ref(law, '法第９条による。', src([2, 2, 5]))), ['誤り 引用先なし 法第9条']);
  assert.deepStrictEqual(lv(ref(law, '法第９条による。', src([3, 3, 0], { mk: '古い' }))), ['誤り 引用先なし 法第9条']);
  assert.deepStrictEqual(lv(ref(law, '法第９条による。', src(undefined))), ['誤り 引用先なし 法第9条']);          // 数を持たない古い保存データ
});
test('読替えの語がないときも、引用先の読み取りが疑わしければ要確認', function () {
  const t = '法第１条中「丙」とあるのは「丁」と読み替える。';
  assert.deepStrictEqual(lv(ref('第１条　あ。\n第２条　い。', t)), ['誤り 読替え 法第1条']);
  assert.deepStrictEqual(lv(ref('第１条　あ。\n第３条　い。', t)), ['要確認 読替え 法第1条']);
});
test('この文書の条の欠番による「前条」「次の条」も要確認', function () {
  only(run(doc('第３条　前条による。\n第４条　あ。')), ['要確認 / A / 第3条 / 条番号 / 第3条', '要確認 / A / 第3条 / 引用先なし / 前条']);
  only(run(doc('第１条　あ。\n第３条　第２条による。')), ['要確認 / A / 第3条 / 条番号 / 第3条', '要確認 / A / 第3条 / 引用先なし / 第2条']);
});
test('参照だけの文書の欠番は、文書ごとに1件だけ知らせる', function () {
  const law = '第１条　あ。\n第３条　い。\n第７条　う。', f = function (o) { return Array.from(ref(law, 'あ。', o).findings).filter(function (x) { return x.doc === '法'; }); };
  const a = f(); assert.deepStrictEqual(a.map(line), ['要確認 / 法 / 全体 / 条番号 / 条番号の飛び']);
  assert.strictEqual(a[0].reason, '参照だけの甲法に、番号の飛びが2か所あります（第1条の次が第3条 など）。抜粋や貼り漏れなら、そこへの引用は確かめられません');
  assert.strictEqual(f({ src: { n: [3, 3, 0], mk: X.mark(law) } }).length, 0);          // e-Gov と数が合っている
  assert.strictEqual(f({ src: { n: [4, 4, 0], mk: X.mark(law) } }).length, 1);
  assert.ok(/最初の条が第3条/.test(Array.from(ref('第３条　あ。\n第４条　い。', 'あ。').findings)[0].reason));
});
test('「第何項の号か」は、2つ以上の項にある号だけ要確認', function () {
  const t = '第１条　次のとおり。\n一　あ\n２　次のとおり。\n一　い\n二　う\n第２条　';
  only(run(doc(t + '第１条第１号による。')), ['要確認 / A / 第2条 / 項番号 / 第1条第1号']);
  only(run(doc(t + '第１条第２号による。')), ['字句 / A / 第2条 / 項番号 / 第1条第2号']);
});
test('同じ番号の別表は要確認', function () { assert.deepStrictEqual(found(run(doc('第１条　別表第１による。\n別表第１\nあ\n別表第１\nい'))), ['要確認 / A / 別表1 / 別表・様式 / 別表1']); });

console.log('照合の内訳');
test('未登録の法令は、引用の直前の名前ごとに、多い順に数える', function () {
  const r = run(doc('第１条　乙の適正化に関する法律（平成3年法律第1号。以下「乙法」という。）の施行。\n第２条　乙法第９条及び第10条による。同法第11条による。\n第３条　市長はがん対策丙法第２条による。丁条例（平成4年条例第2号）第5条による。\n第４条　令第３条による。第１条による。\n第５条　同規則第２条による。'));
  const c = X.tally(r.every);
  assert.deepStrictEqual(plain(c.names), [['乙の適正化に関する法律', 3], ['がん対策丙法', 1], ['丁条例', 1], ['名前の分からないもの', 1]]);
  assert.deepStrictEqual([c.total, c.ok, c.none, c.unknown], [8, 1, 6, 1]);
  assert.strictEqual(c.line, '引用 8件のうち、照合 1件・未登録の法令 6件・行き先不明 1件。');
});
test('内訳の文は、引用がないときや全部照合できたときも変にならず、一括出力の始めに書く', function () {
  assert.strictEqual(X.tally([]).line, '引用は見つかりませんでした。');
  assert.strictEqual(X.tally(run(doc('第１条　あ。\n第２条　第１条による。')).every).line, '引用 1件は、すべて照合しました。');
  const report = function (text) { const src = [doc(text)]; return X.buildReport({ ver: 'v', name: '', at: '', docs: src, res: X.totsugo(src), tables: [] }); }, NOTE = '未登録・行き先不明の引用は、正しいとも誤りとも確かめていません。';
  const t = report('第１条　乙法第２条及び丙法第３条による。\n第２条　丙法第１条による。');
  ['引用 3件のうち、照合 0件・未登録の法令 3件・行き先不明 0件。', NOTE, '未登録の法令（件数の多い順）：丙法 2件、乙法 1件'].forEach(function (w) { assert.ok(t.indexOf(w) > 0 && t.indexOf(w) < t.indexOf('## 読み取り'), w); });
  assert.ok(report('第１条　あ。').indexOf(NOTE) < 0);
});

console.log('e-Govの数と、AIに渡す引用先の文');
test('出典の行に、e-Govと読み取った数が合うかを書く。数のない古いデータと、本文を直した後は書かない', function () {
  const text = '第１条　あ。\n２　い。\n第２条　う。', s = { num: '令和元年法律第一号', date: '2020-04-01', url: 'u', got: '2026-01-02', mk: X.mark(text) };
  const note = function (n, t) { return X.egovNote(doc(t || text, { src: Object.assign({}, s, n ? { n: n } : {}) })); };
  assert.ok(note([2, 3, 0]).indexOf('e-Gov と条・項・号の数が一致') > 0);
  assert.ok(note([2, 5, 0]).indexOf('項が2つ少ない（e-Gov 5、読み取り 3）') > 0);
  [note(), note([2, 3, 0], text + 'え')].forEach(function (x) { assert.ok(x.indexOf('出典：') === 0 && x.indexOf('数が') < 0, x); });
});
const toFull = function (law, cite) { return run(doc(law, { id: '法', title: '甲法', check: false }), doc('第１条　甲法（以下「法」という。）の施行。\n第２条　' + cite + 'による。', { id: 'A' })).every.filter(function (e) { return e.raw.indexOf('第') === 0; }).pop().toFull; };
test('引用先の文は、項と号の番号を付けて渡す', function () {
  assert.strictEqual(toFull('（定義）\n第１条　次のとおり。\n(1)　い\n(2)　う\n２　え。', '法第１条'), '（定義）\n第1項 次のとおり。\n第1号 い\n第2号 う\n第2項 え。');
  assert.strictEqual(toFull('第１条　あ。', '法第１条'), 'あ。');
});
test('長い条は、引用された項・号と前後を残し、見出しと第1項の柱書の頭は残す', function () {
  const F = function (w) { return new Array(61).join(w); }, law = '（長い条）\n第１条　柱書の頭' + F('あ') + '\n' + [2, 3, 4, 5, 6, 7, 8, 9].map(function (p) { return '０１２３４５６７８９'[p] + '　項' + p + F('い') + '\n' + [1, 2, 3, 4].map(function (k) { return '(' + k + ')　号' + p + 'の' + k + F('う'); }).join('\n'); }).join('\n');
  const t = toFull(law, '法第１条第７項第３号');
  assert.ok(t.length <= 1200, String(t.length));
  ['（長い条）', '第1項 柱書の頭', '第7項 項7', '第3号 号7の3', '第2号 号7の2', '第4号 号7の4', '…'].forEach(function (w) { assert.ok(t.indexOf(w) >= 0, w + '\n' + t); });
  assert.ok(t.indexOf('号2の1') < 0);
  const p = toFull(law, '法第１条第８項'); ['第8項 項8', '号8の1', '号8の4'].forEach(function (w) { assert.ok(p.indexOf(w) >= 0, w); });
});

test('引用された項が長くても、枝葉より先に入る所まで残す', function () {
  const F = function (w, n) { return new Array(n + 1).join(w); };
  assert.ok(toFull('第１条　' + F('あ', 1500), '法第１条').length > 1150);
  const t = toFull('第１条　' + F('あ', 500) + '\n２　' + F('い', 300) + 'ここまで。\n３　' + F('う', 900), '法第１条第２項');
  assert.ok(t.indexOf('ここまで。') > 0 && t.length <= 1200, t);
});
test('直前の文書の読み取りが疑わしいときは、条をこの文書に移さない', function () {
  const law = doc('第１条　あ。\n第５条　い。', { id: '法', title: '甲法', check: false }), self = function (c) { return run(law, doc('第１条　甲法（以下「法」という。）の施行。\n第３条　う。\n２　え。\n第４条　' + c + 'による。', { id: 'A' })); };
  assert.deepStrictEqual(Array.from(self('法第１条（第３条に限る。）').every, function (e) { return e.label; }), ['法第1条', '法第3条']);
});
test('文書全体についての指摘は、AIへの質問にしない', function () {
  const r = ref('第１条　あ。\n第３条　い。', 'う');
  assert.ok(r.findings.some(function (f) { return f.at === '全体' && f.level === '要確認'; })); assert.strictEqual(X.buildQuestions(r.docs, r).filter(function (q) { return q.at === '全体'; }).length, 0);
});

console.log('見落としと雑音');
const kindOnly = function (r, kind, list) { assert.deepStrictEqual(found(r).filter(function (x) { return x.indexOf('/ ' + kind + ' /') >= 0; }).sort(), list.slice().sort()); };
const nai = function (r) { return Array.from(r.findings).filter(function (f) { return f.kind === '内容不一致'; }); };
test('1つの号の中の範囲の上下逆転を出す', function () {
  const t = function (s) { return run(doc('第１条　次の区分による。\n(1)　' + s)); };
  ['500平方メートル以上100平方メートル未満のもの', '10万円を超え5万円以下のもの', '2メートル以上50センチメートル未満のもの', '1ヘクタール以上5,000平方メートル未満のもの', '100人以上100人未満のもの', '五百平方メートル以上百平方メートル未満のもの', '十万円を超え五万円以下のもの', '〇・五ヘクタール以上〇・一ヘクタール未満のもの', '二十年以上五年以下のもの', '20キロワット時を超え10キロワット時以下のもの'].forEach(function (s) { const f = Array.from(t(s).findings).filter(function (x) { return x.kind === '範囲の逆転'; }); assert.ok(f.length === 1 && f[0].level === '誤り' && f[0].at === '第1条第1号', s); });
  ['100平方メートル以上500平方メートル未満のもの', '10万円以上10万円以下のもの', '50センチメートル以上1メートル未満のもの', '5,000平方メートル以上1ヘクタール未満のもの', '高さが10メートル以上、幅が3メートル未満のもの', '百平方メートル以上五百平方メートル未満のもの', '床面積が一・五平方メートルを超え三平方メートル以下のもの', '五年以上二十年以下のもの', '〇・一ヘクタール以上〇・五ヘクタール未満のもの'].forEach(function (s) { kindOnly(t(s), '範囲の逆転', []); });
});
test('別表の行が分かれていれば、範囲の逆転としない', function () {
  kindOnly(run(doc('第１条　別表による。\n別表（第１条関係）\n500平方メートル以上\n100平方メートル未満')), '範囲の逆転', []);
  kindOnly(run(doc('第１条　別表による。\n別表（第１条関係）\n500平方メートル以上100平方メートル未満')), '範囲の逆転', ['誤り / A / 別表 / 範囲の逆転 / 「500平方メートル以上100平方メートル未満」']);
});
test('号を引く引用の語は、柱書とその号で確かめ、ある号を示す', function () {
  const t = function (s) { return nai(run(doc('第１条　甲の提出する書類は、次のとおりとする。\n(1)　申請書\n(2)　誓約書\n第２条　' + s + 'を保管する。'))); };
  const f = t('第１条第１号に規定する誓約書'); assert.strictEqual(f.length, 1); assert.ok(/第2号にあります/.test(f[0].reason), f[0].reason);
  assert.strictEqual(t('第１条第２号に規定する誓約書').length, 0); assert.strictEqual(t('第１条第１号の規定による申請と誓約書').length, 0); assert.strictEqual(t('第１条第１号に掲げる申請に係る誓約書').length, 0); assert.strictEqual(t('第１条第１号に規定する申請書').length, 0); assert.strictEqual(t('第１条第１号に規定する書類').length, 0);
});
test('「のの」は書き誤り、「もののの」は正しい', function () {
  kindOnly(run(doc('第１条　この要綱のの施行に関し、必要な事項を定める。')), '書き誤り', ['誤り / A / 第1条 / 書き誤り / のの']);
  kindOnly(run(doc('第１条　届出をしたもののの氏名を公表する。')), '書き誤り', []);
  kindOnly(run(doc('第１条　おのおのの壁の長さと、溶接継目ののど断面を測る。')), '書き誤り', []);
});
test('数値の食い違いは、引用で結ばれた条どうしだけを比べる', function () {
  const law = doc('第１条　区域の面積が100平方メートル以上の事業とする。\n第２条　あ。', { id: '条例', title: '甲市開発条例', check: false });
  const t = function (s) { return run(law, doc('第１条　甲市開発条例（以下「条例」という。）の施行。\n第２条　' + s, { id: '規則', title: '甲市開発条例施行規則' })); };
  kindOnly(t('条例第１条の事業は、区域の面積が200平方メートル以上のものとする。'), '数値の食い違い', ['要確認 / 規則 / 第2条 / 数値の食い違い / 面積 200平方メートル以上']);
  kindOnly(t('区域の面積が200平方メートル以上の場合は、届け出る。'), '数値の食い違い', []);
  kindOnly(t('条例第２条の届出は、区域の面積が200平方メートル以上の場合にする。'), '数値の食い違い', []);
});
test('引用される側の文書が引いている条とも、数値を比べる', function () {
  const law = doc('第１条　甲市開発条例施行規則第２条の区域は、面積が100平方メートル以上とする。', { id: '条例', title: '甲市開発条例', check: false });
  kindOnly(run(law, doc('第１条　甲市開発条例（以下「条例」という。）の施行。\n第２条　区域は、面積が200平方メートル以上とする。', { id: '規則', title: '甲市開発条例施行規則' })), '数値の食い違い', ['要確認 / 規則 / 第2条 / 数値の食い違い / 面積 200平方メートル以上']);
});
/** 引用先の条 law を「第１条の規定 + s」で引いたときの、内容不一致の件数 */
const miss = function (law, s) { return nai(run(doc('第１条　' + law + '\n第２条　' + s + 'を公表する。'))).length; };
test('行為の種類を表す語は、引用先になくても内容不一致としない', function () {
  ['権限', '事務', '部分', '処分'].forEach(function (w) { assert.strictEqual(miss('市長は、届出を受理する。', '第１条の規定による' + w), 0, w); });
  assert.strictEqual(miss('市長は、届出を受理する。', '第１条の規定による公聴会'), 1);
});
test('「命令」「認定」は、「命ずる」「認める」があれば合っている', function () {
  assert.strictEqual(miss('市長は、中止を命ずることができる。', '第１条の規定による命令'), 0);
  assert.strictEqual(miss('市長は、適当と認めるものとする。', '第１条の規定による認定'), 0);
  assert.strictEqual(miss('市長は、届出を受理する。', '第１条の規定による命令'), 1);
  assert.strictEqual(miss('市長は、届出を受理する。', '第１条の規定による認定'), 1);
});
test('引用した項が前の項を受けていれば、その項の語でもよい', function () {
  const t = function (p2) { return nai(run(doc('第１条　市民は、解散の請求をすることができる。\n２　' + p2 + '、投票に付さなければならない。\n第２条　第１条第２項の規定による解散の投票を行う。'))).length; };
  assert.strictEqual(t('前項の請求があったときは'), 0); assert.strictEqual(t('第１項の請求があったときは'), 0); assert.strictEqual(t('申出があったときは'), 1);
});
test('章などを指す語・文書の名前・行政庁の名前・次の欄は、引用先に求めない', function () {
  ['次章', '同等', '表中', '建築基準法令', '知事部局長官'].forEach(function (w) { assert.strictEqual(miss('市長は、届出を受理する。', '第１条に規定する' + w), 0, w); });
  assert.strictEqual(miss('市長は、事業を行う。', '第１条に掲げる事業 一万二千三百円'), 0);
  assert.strictEqual(miss('市長は、事業を行う。', '第１条に掲げる広場'), 1);
});
test('「等」「業」「証」の付いた語は、付く前の形でも引用先を確かめる', function () {
  assert.strictEqual(miss('市長は、開示をする旨の決定をする。', '第１条の規定による開示決定等'), 0);
  assert.strictEqual(miss('廃棄物の収集又は運搬を行う者は、許可を受ける。', '第１条の規定による収集運搬業'), 0);
  assert.strictEqual(miss('市長は、認定をする。', '第１条の規定による認定証'), 0);
  assert.strictEqual(miss('市長は、開示をする旨の決定をする。', '第１条の規定による停止決定等'), 1);
});
test('「別表第2の項」は、番号のない別表の行として照合する', function () {
  const law = doc('第１条　別表に掲げる事業。\n別表（第１条関係）\n1　あ\n2　い', { id: '条例', title: '甲市開発条例', check: false });
  const t = function (s) { return run(law, doc('第１条　甲市開発条例（以下「条例」という。）の施行。\n第２条　' + s + '掲げる事業とする。', { id: '規則', title: '甲市開発条例施行規則' })); };
  kindOnly(t('条例別表第２の項に'), '別表・様式', []);
  kindOnly(t('条例別表第２に'), '別表・様式', ['要確認 / 規則 / 第2条 / 別表・様式 / 条例別表2']);
});
test('番号のある別表の「第1の5の(1)」は、別表1の行', function () {
  kindOnly(run(doc('第１条　別表第１の５の(1)又は(2)の項に該当する事業。\n別表第１（第１条関係）\nあ')), '別表・様式', []);
  kindOnly(run(doc('第１条　別表第１の５に該当する事業。\n別表第１（第１条関係）\nあ')), '別表・様式', ['字句 / A / 別表1 / 別表・様式 / 別表1', '要確認 / A / 第1条 / 別表・様式 / 別表1の5']);
});
test('準用する元の条が様式を引いていれば、「引用していません」としない', function () {
  const t = function (s) { return run(doc('第１条　申請は、様式第１号による。\n第２条　' + s + '\n様式第１号（第１条、第２条関係）\nあ')); };
  kindOnly(t('第１条の規定は、変更の申請に準用する。'), '別表・様式', []);
  kindOnly(t('変更の申請は、前条の様式による。'), '別表・様式', []);
  kindOnly(t('変更の届出をする。'), '別表・様式', ['要確認 / A / 様式1 / 別表・様式 / 第2条関係']);
});
test('「様式第4号から様式第7号まで」の間の様式も、引用している', function () {
  kindOnly(run(doc('第１条　届出書（様式第１号から様式第３号まで）を出す。\n様式第１号（第１条関係）\nあ\n様式第２号（第１条関係）\nい\n様式第３号（第１条関係）\nう')), '別表・様式', []);
});
test('外部の法令の様式を並べて引くとき、後ろも同じ法令の様式', function () {
  const t = function (s) { return run(doc('第１条　甲法施行規則（昭和29年甲府令第１号。以下「施行規則」という。）' + s + 'による。\n第２条　様式第１号及び様式第３号による。\n様式第１号（第２条関係）\nあ')); };
  kindOnly(t('第34号の２様式又は第34号の２の２様式、第35号様式'), '別表・様式', ['要確認 / A / 第2条 / 別表・様式 / 様式3']);
  kindOnly(t('第34号様式又は様式第９号'), '別表・様式', ['要確認 / A / 第1条 / 別表・様式 / 様式9', '要確認 / A / 第2条 / 別表・様式 / 様式3']);
  kindOnly(t('第34号様式により行い、様式第９号を添えること'), '別表・様式', ['要確認 / A / 第1条 / 別表・様式 / 様式9', '要確認 / A / 第2条 / 別表・様式 / 様式3']);
});
test('桁違いの様式番号があっても、抜けを数え続けない', function () {
  kindOnly(run(doc('第１条　様式第１号、様式第２号及び様式第9999999999号による。')), '別表・様式', []);
});
test('番号のない「別表」は、番号のある別表のすべてを指すことがある', function () {
  const T = '\n別表第１（第２条関係）\nあ\n別表第２（第２条関係）\nい';
  kindOnly(run(doc('第１条　あ。\n第２条　文書の様式は、別表に定めるところによる。' + T)), '別表・様式', []);
  kindOnly(run(doc('第１条　あ。\n第２条　別表第２による。\n別表（第２条関係）\nあ')), '別表・様式', ['要確認 / A / 第2条 / 別表・様式 / 別表2', '字句 / A / 別表 / 別表・様式 / 別表']);
});
test('「第」のない漢数字の様式番号を読む', function () {
  kindOnly(run(doc('第１条　申請は、様式二十七による。\n様式第二十七（第１条関係）\nあ')), '別表・様式', []);
});
test('廃止する旧条例と「旧○○」は、文書名の誤りとしない', function () {
  const t = function (s) { return run(doc('第１条　あ。\n附　則\n' + s, { id: 'A', title: '甲野町職員の勤務時間、休暇等に関する条例' })); };
  kindOnly(t('次に掲げる条例は、廃止する。甲野町職員の勤務時間に関する条例（昭和47年条例第11号）'), '文書名', []);
  kindOnly(t('甲野町職員の勤務時間に関する条例（昭和47年条例第11号。以下「旧条例」という。）による。'), '文書名', []);
  kindOnly(t('甲野町職員の勤務時間に関する条例（昭和47年条例第11号）による。'), '文書名', ['要確認 / A / 附則 / 文書名 / 甲野町職員の勤務時間に関する条例']);
});
test('かなを含む市の名前を途中で切らず、画像の代替文字を名前に入れない', function () {
  const t = function (s, title) { return run(doc('第１条　' + s + 'の施行。', { title: title })); };
  kindOnly(t('あおぞら市市町村民税条例', 'あおぞら市市町村民税条例'), '文書名', []);
  kindOnly(t('あおぞら市市町村民税の条例', 'あおぞら市市町村民税条例'), '文書名', ['要確認 / A / 第1条 / 文書名 / あおぞら市市町村民税の条例']);
  kindOnly(t('画像甲野市火災予防条例', '甲野市火災予防条例'), '文書名', []);
  kindOnly(t('画像甲野市火災予条例', '甲野市火災予防条例'), '文書名', ['要確認 / A / 第1条 / 文書名 / 甲野市火災予条例']);
});
test('表の欄の番号と次の欄の数値を、つなげて読まない', function () {
  const d = X.parseDoc(doc('第１条　次の表のとおりとする。\n区分\n2\n100平方メートル\nに満たないもの'));
  assert.deepStrictEqual(Array.from(X.numbers(d.units[0].para.text), function (x) { return x.v; }), [100]);
  assert.strictEqual(d.units[0].para.text.indexOf('2 100') >= 0, true);
});
test('別表の項の号を読み飛ばしたら、続く「同項」もこの文書の条と読まない', function () {
  ['（い）項', '（ろ）項', 'の３の項'].forEach(function (k) {
    only(run(doc('第１条　次のとおり。\n(1)　あ\n２　い\n第２条　第１条第１項第１号の場合において、乙法別表第２' + k + '第１号及び第10号に掲げるもの（同項第２号から第９号までのものを除く。）を除く。')), []);
  });
  only(run(doc('第１条　次のとおり。\n(1)　あ\n２　い\n第２条　第１条第１項第１号の場合において、乙法別表第２に掲げるもの（同項第２号のものを除く。）を除く。')), ['誤り / A / 第2条 / 引用先なし / 第1条第1項第2号']);
});
test('附則に属する別表の引用は「要確認」にする', function () {
  const t = function (h) { return Array.from(run(doc('第１条　別表第１による。\n附　則\nこの要綱は、公布の日から施行する。\n' + h + '別表第１（第１条関係）\n第９条の額')).findings).filter(function (f) { return f.kind === '引用先なし'; }); };
  const a = t('附則'); assert.strictEqual(a.length, 1); assert.strictEqual(a[0].level, '要確認', a[0].at); assert.ok(/当時の番号/.test(a[0].reason), a[0].reason);
  const b = t(''); assert.strictEqual(b.length, 1); assert.strictEqual(b[0].level, '誤り', b[0].at);
});
test('「から前項まで」の範囲は、間に項が増えても項ずれとしない', function () {
  const P = ['甲は、申請書を市長に提出する。', '市長は、申請の内容を審査する。', '市長は、交付の可否を決定する。'], add = '申請者は、手数料を納付する。';
  const t = function (s, at) {
    const text = function (L) { return '第１条　' + L[0] + L.slice(1).map(function (x, i) { return '\n' + (i + 2) + '　' + x; }).join(''); };
    return Array.from(run(doc(text(P.concat(s + 'の手続は、電子情報処理組織により行うことができる。')), { id: '旧', check: false }), doc(text(P.slice(0, at || 3).concat(add, P.slice(at || 3), s + 'の手続は、電子情報処理組織により行うことができる。')), { prev: '旧' })).findings).filter(function (f) { return f.kind === '改正による項ずれ'; }).length;
  };
  assert.strictEqual(t('第２項から前項まで'), 0);
  assert.strictEqual(t('前項'), 1);
  assert.strictEqual(t('第２項から第３項まで', 2), 1);
  assert.strictEqual(t('第１項及び前項'), 1);
});
test('「の規則で定める」「の政令で定める」は、引用した項・号そのものにあるか確かめる', function () {
  ['規則', '政令', '国土交通省令'].forEach(function (w) {
    const law = '市長は、' + w + 'の定めにより事務を行う。\n２　前項の場合において、次の者は、届け出る。\n(1)　甲を営む者\n(2)　' + w + 'で定める乙の者';
    const t = function (s) { return nai(run(doc('第１条　' + law + '\n第２条　' + s + 'を公表する。'))).length; };
    assert.strictEqual(t('第１条第２項の' + w + 'で定める者'), 0, w);          // 第2号にある
    assert.strictEqual(t('第１条第２項第２号の' + w + 'で定める者'), 0, w);
    assert.strictEqual(t('第１条第２項第１号の' + w + 'で定める者'), 1, w);
    assert.strictEqual(nai(run(doc('第１条　' + w + 'により行う。\n２　次の者は、届け出る。\n(1)　甲を営む者\n第２条　第１条第２項第１号の' + w + 'で定める者を公表する。'))).length, 1, w);
    assert.strictEqual(nai(run(doc('第１条　' + w + 'により行う。\n２　前項の場合は、届け出る。\n第２条　第１条第２項の' + w + 'で定める者を公表する。'))).length, 1, w);
  });
});

test('別表に委ねた規定は、別表の語も引用先の語とする', function () {
  const t = function (w) { return nai(run(doc('第１条　手数料の額は、別表に掲げる額とする。\n第２条　第１条に規定する' + w + 'を納付する。\n別表（第１条関係）\n粗大ごみ処理手数料\t100円'))).length; };
  assert.deepStrictEqual([t('粗大ごみ処理手数料'), t('許可申請手数料')], [0, 1]);
});
test('交ぜ書きの語の切れ端、引用元が定義する正式名、「各」「旧」、元号、「表〜の項」は、そのまま引用先に求めない', function () {
  const t = function (law, s) { return nai(run(doc('第１条　' + law + '\n第２条　' + s))).length; };
  assert.strictEqual(t('工事のしゆん工の届出と検査をする。', '第１条に規定するしゅん工検査は、立会の上で行う。'), 0);
  assert.strictEqual(t('工事の届出をする。', '第１条に規定するしゅん工検査は、立会の上で行う。'), 1);
  assert.strictEqual(t('工事の検査を行う。', '第１条に規定する許可を取り消す。'), 1);
  assert.strictEqual(t('指定をすることができる。', '第１条の規定に基づき上下水道事業管理者（以下「管理者」という。）が指定する。'), 0);
  assert.strictEqual(t('納期は、次のとおりとする。', '第１条の各納期限の翌日から計算する。'), 0);
  assert.strictEqual(t('所在地を管轄する。', '第１条の旧所在地を管轄する市町村長に通知する。'), 0);
  assert.strictEqual(t('手当を支給する。', '第１条の規定により平成31年5月に支給する手当は、翌月に支給する。'), 0);
  assert.strictEqual(t('次の表の配置の欄による。', '第１条の表配置の項を読み替える。'), 0);
  assert.strictEqual(t('価格の調査をする。', '第１条に規定する調査制を採用する。'), 0);
  assert.strictEqual(t('価格の調査をする。', '第１条に規定する入札制を採用する。'), 1);
});
test('引用元だけの略称は、ほかの文書の引用先に求めない', function () {
  const r = function (w) { return nai(run(doc('第１条　申請があったときは、審査する。', { id: '条例', title: '甲市手数料条例' }),
    doc('第１条　甲市契約事務を担当する者（以下「契約担当者」という。）を置く。\n第２条　甲市手数料条例第１条の規定により' + w + 'が定める。', { id: '規則', title: '甲市手数料条例施行規則' }))).length; };
  assert.deepStrictEqual([r('契約担当者'), r('選定委員会')], [0, 1]);
  // 文書の略称（条例）は、下位の定めへの委任の確かめに使うので除かない
  assert.strictEqual(nai(run(doc('第１条　必要な事項は、政令で定める。', { id: '法', title: '甲法' }), doc('第１条　甲市甲法施行条例（以下「条例」という。）を定める。\n第２条　甲法第１条の条例で定める事項は、別に定める。', { id: '規則', title: '甲市甲法施行規則' }))).length, 1);
});
test('長い数字の並びで止まらない', function () {
  const s = '9'.repeat(40), t = Date.now();
  run(doc('第１条　' + s + 'とし、' + s + '以上' + s + '未満とする。'));
  assert.deepStrictEqual(nums('1万2,000円以下'), ['12000円以下']);
  assert.ok(Date.now() - t < 5000);
});
test('ない前条を「同条」「同項」で受けても、止まらない', function () {          // 条文の途中から貼ったとき
  only(run(doc('第７条　前条の規定による。同条第２項の届出、同項の書類及び同条の額とする。')), ['要確認 / A / 第7条 / 引用先なし / 前条', '要確認 / A / 第7条 / 条番号 / 第7条']);
  only(run(doc('第７条　前条同条の規定による。')), ['要確認 / A / 第7条 / 引用先なし / 前条', '要確認 / A / 第7条 / 条番号 / 第7条']);
});
test('小数の率（100分の0.7）を読む', function () {
  assert.deepStrictEqual(nums('税率は100分の０．７とし、100分の7.25を超えず、千分の五以上とする。'), ['0.007割合', '0.0725割合を超えず', '0.005割合以上']);
  only(run(doc('第１条　税率は、100分の０．７とする。')), []);          // 率を読めずに、点検全体が止まっていた
  assert.strictEqual(JSON.stringify(X.nparser('税額 = 課税標準 * 100分の0.7').cond(), function (k, v) { return typeof v === 'bigint' ? String(v) : v; }).indexOf('"n":"7","d":"1000"') > 0, true);
});
test('種別の欄が縦に結合された表でも、区分の抜けを見つける', function () {
  const t = function (s) { return run(doc('第１条　手数料は、別表のとおりとする。\n別表（第１条関係）\n種別\t面積\t手数料\n' + s)); };
  const kinds = function (r) { return Array.from(r.findings).filter(function (f) { return /区分/.test(f.kind); }).map(function (f) { return f.kind; }); };
  assert.deepStrictEqual(kinds(t('住宅\t100平方メートル以内\t5,000円\n150平方メートルを超え200平方メートル以内\t9,000円')), ['区分の抜け']);
  assert.deepStrictEqual(kinds(t('住宅\t100平方メートル以内\t5,000円\n100平方メートルを超えるもの\t7,000円\n倉庫\t50平方メートル以内\t9,000円\n50平方メートルを超えるもの\t9,500円')), []);          // 種別が変わる所は比べない
});
test('「に係る」より後の語、「により〜に」の語、引用の前に付く文書名は、引用先に求めない', function () {
  const t = function (s) { return nai(run(doc('第１条　市長は、認定及び届出に関する事務を行う。\n第２条　' + s))).length; };
  assert.strictEqual(t('第１条の認定に係る事業を廃止した者は、届け出る。'), 0);
  assert.strictEqual(t('第１条の規定により車両に表示するものは、届け出る。'), 0);
  assert.strictEqual(t('第１条の規定により条例第３条の適用を受ける者は、届け出る。'), 0);
  assert.strictEqual(t('第１条に規定する車両を使用する。'), 1);
  assert.strictEqual(t('第１条の規定による営業の停止を命ずる。'), 1);
  assert.strictEqual(t('第１条の規定により許可を受けた者は、届け出る。'), 1);
});
console.log('引用と条文の読み違い');
const refOf = function (r, at, raw) { return r.every.filter(function (e) { return e.at.indexOf(at) === 0 && e.raw === raw; }); };
test('別表の項ごとに定義し直した略称は、引用の直前の定義を使う', function () {
  const r = run(doc('第１条　別表のとおりとする。\n別表（第１条関係）\n１　甲法（昭和22年法律第1号。以下この項において「法」という。）に基づく事務\n(1)　法第10条の受理\n２　乙法（以下この項において「法」という。）及び乙法施行令（以下この項において「令」という。）に基づく事務\n(1)　法第103条第4項の措置\n(2)　法第6条の措置、令第2条の措置及び同法第3条の措置\n３　丙法施行令（以下この項において「令」という。）に基づく事務\n(1)　令第5条の措置'));
  assert.deepStrictEqual(['第10条', '第103条第4項', '第2条', '第3条', '第5条'].map(function (w) { return refOf(r, '別表', w)[0].law; }), ['甲法', '乙法', '乙法施行令', '乙法', '丙法施行令']);
});
test('別表の項ごとの略称が、登録した文書を指すときは照合する', function () {
  const r = run(doc('第１条　別表のとおりとする。\n別表（第１条関係）\n１　甲市手数料条例（以下この項において「条例」という。）に基づく事務\n(1)　条例第9条の受理\n２　乙法（以下この項において「条例」という。）に基づく事務\n(1)　条例第9条の措置'), { id: 'B', title: '甲市手数料条例', text: '第１条　あ。', check: false });
  only(r, ['誤り / A / 別表第1号 / 引用先なし / 条例第9条']);
});
test('例規集のリンク表示の行は本文にしない', function () {
  const d = X.parseDoc(doc('第１条　甲市手数料条例第３条（［注］を除く。）による。\n［甲市手数料条例（平成17年条例第1号。以下「条例」という。）第22条第1項］ ［第4項］\n[条例第39条] [第42条]\n第２条　あ。\n［注意事項］'));
  assert.deepStrictEqual(Array.from(d.units, function (u) { return u.para.text; }), ['甲市手数料条例第3条（［注］を除く。）による。', 'あ。［注意事項］']);
});
test('2行に分かれた「削除」の範囲を読む', function () {
  only(run(doc('第１条　あ。\n第２条から\n第４条の２まで　削除\n第５条　あ。')), []);
  only(run(doc('第１条　あ。\n第２条から\n第３条まで　削除\n第４条　第９条による。')), ['誤り / A / 第4条 / 引用先なし / 第9条']);
});
test('見出し語だけの行と定義の本文をつなげない', function () {
  const r = run(doc('第１条　この条例における用語の意義は、次のとおりとする。\n(1)　甲法　乙法をいう。\n(2)　特定施設\n法第12条に規定する施設をいう。'));
  assert.strictEqual(r.every[0].law !== '特定施設法', true, r.every[0].law);
  assert.ok(Array.from(r.docs[0].defs, function (x) { return x.term; }).indexOf('特定施設') >= 0);
  assert.strictEqual(X.parseDoc(doc('第１条　用語の意義は、次のとおりとする。\n(1)　印鑑　甲の印を\nいう。')).units[0].para.items[0].text, '印鑑 甲の印をいう。');
});
test('かな書きのつなぎ語でも、並んだ引用は前の文書', function () {
  ['または', 'もしくは', 'ならびに', 'および'].forEach(function (w) { only(run(doc('第１条　政令第3条' + w + '第4条の２に定める基準による。')), []); });
  only(run(doc('第１条　あ。\n第２条　第１条または第9条による。')), ['誤り / A / 第2条 / 引用先なし / 第9条']);
});
test('法律の条項を受けた「同項」の号の並びは、法律のもの', function () {
  kindOnly(run(doc('第１条　甲法（以下「法」という。）第9条第2項第10号から第10号の10までの物について同項本文の適用を受ける者は、土地は第１号及び第２号に掲げる事項を出す。この場合において、同項第10号から第10号の10までの事業を営む者は、次による。\n(1)　あ\n(2)　い')), '引用先なし', []);
  kindOnly(run(doc('第１条　次の第１号及び第２号による。この場合において、第２項の同項第３号による。\n(1)　あ\n(2)　い\n２　う')), '引用先なし', ['誤り / A / 第1条 / 引用先なし / 第1条第2項第3号']);
});
test('「同条例第2章（…を除く。）及び第3章（…を除く。）」の括弧の中の条は、その条例のもの', function () {
  only(run(doc('第１条　甲条例（昭和30年条例第1号）による。同条例第２章（第８条を除く。）及び第３章（第14条を除く。）の規定による。')), []);
  only(run(doc('第１条　甲条例（昭和30年条例第1号）による。同条例第２章（第８条を除く。）の規定による。\n第２条　第14条の規定による。')), ['誤り / A / 第2条 / 引用先なし / 第14条']);
});
test('「別表備考第2項」は別表の番号', function () {
  only(run(doc('第１条　条例別表備考第2項に規定する者による。')), []);
  only(run(doc('第１条　第2項に規定する者による。')), ['誤り / A / 第1条 / 引用先なし / 第1条第2項']);
  only(run(doc('第１条　表の備考第2項及び前項による。')), ['誤り / A / 第1条 / 引用先なし / 前項']);          // 「前項」は、備考の番号の続きではない
});
test('「…に関する条例施行規則」の末尾を、自分の規則と読まない', function () {
  const C = { id: 'C', title: '甲市育児条例', text: '第１条　あ。', check: false };
  const t = function (s) { return run(doc('第１条　甲市育児条例（以下「条例」という。）及び条例施行規則の定めによる。\n第２条　' + s + 'による。', { title: '甲市育児条例施行規則' }), C); };
  only(t('甲市職員の給与に関する条例施行規則（平成17年規則第37号）第37条'), []);
  only(t('条例施行規則第37条'), ['誤り / A / 第2条 / 引用先なし / 条例施行規則第37条']);
});
test('「以下本項において」は、その項だけの定義', function () {
  const t = function (w) { return run(doc('第１条　住所（以下' + w + '「住所等」という。）の住所等を書く。\n第２条　住所（以下' + w + '「住所等」という。）の住所等を書く。')); };
  ['本項において', '本条において', '本号において'].forEach(function (w) { kindOnly(t(w), '定義', []); });
  kindOnly(t('本条例において'), '定義', ['要確認 / A / 第2条 / 定義 / 「住所等」']);
});
test('法令名の前の「場合における」と、名前の中の読点', function () {
  const r = run(doc('第１条　通知を受けた場合における甲予防法第4条による。\n第２条　甲市職員の勤務時間、休日、休暇等に関する条例第15条による。\n第３条　乙、丙区域内における甲地法第5条による。\n第４条　この法律の規定、丁場等に関する法律第5条及びその月の日数から職員の勤務時間、休暇等に関する条例第5条による。'));
  assert.deepStrictEqual(plain(r.every.map(function (e) { return e.law; })), ['甲予防法', '甲市職員の勤務時間、休日、休暇等に関する条例', '丙区域内における甲地法', '丁場等に関する法律', '職員の勤務時間、休暇等に関する条例']);
});
test('「第」や「条」の脱字は、脱字として知らせる', function () {
  only(run(doc('第１条　あ。\n第２条　法三十九条の五第八項の規定による。')), ['誤り / A / 第2条 / 条番号 / 三十九条の五']);
  only(run(doc('第１条　あ。\n第２条　い。\n(1)　う\n第３条　第１条中「あ」とあるのは「ア」と、第２中「う」とあるのは「ウ」と、同条第１号中「う」とあるのは「エ」と読み替える。')), ['誤り / A / 第3条 / 条番号 / 第2']);
  only(run(doc('第１条　別表第２中「あ」とあるのは、令3条例27による。\n別表第２（第１条関係）\nあ')), []);
});

// ── 保存と段階 ──
const later = [], atest = function (name, fn) { later.push([name, fn]); };
const work = function (o) { return Object.assign({ v: 1, id: '', rev: '', hid: '', name: '', docs: [{ id: 'A', title: '甲市要綱', text: '第1条　あ。', check: true }], rules: [], prem: [], nums: [], nprem: [], notes: [], ans: {}, human: {}, hmk: {}, pasted: {}, done: {} }, o); };
const metaOf = function (w, o) { return Object.assign({ H: X.newHist(), kept: '', hn: false, rev: '', title: '', copied: '', herr: '' }, o); };
const MIN = 60000, stepLabels = function (H) { return Array.from(H.steps, function (s) { return s.label; }); };

console.log('現行の法令・条例で見つかった誤検出');
// 現行の法令・条例で「誤り」と出てしまった書き方。どれも正しい条文なので、何も知らせない
const PARENT = doc('第１条　あ。\n２　い。\n３　う。\n第２条　え。\n第３条　お。\n２　か。\n第４条　き。\n第５条　く。\n第６条　次のとおりとする。\n一　け\n二　こ', { id: 'L', title: '見本法', check: false });
const clean = function (t, why) { const r = run(doc('第１条　この規則は、見本法（平成１年法律第１号。以下「法」という。）を施行する。\n第２条　次のとおりとする。\n一　あ\n二　い\n三　う\n' + t, { title: '見本法施行規則' }), PARENT); assert.deepStrictEqual(found(r).filter(function (x) { return /^誤り/.test(x); }), why || []); };
test('同じ文で別の文書を引用した後の、この文書にない条は、その別の文書の条', function () {
  clean('第３条　法第１条の規定による届出（い。）並びに第５条及び第６条の規定による届出をする。');
  clean('第３条　民法（明治２９年法律第８９号）第９０条の規定による届出並びに第９５条及び第９６条の手続は省く。');
  only(run(doc('第１条　あ。\n第２条　民法（明治２９年法律第８９号）第９０条の規定の適用については、第９０条中「甲」とあるのは「乙」とする。')), []);
  clean('第３条　法第１条及び第２条の３の規定による。\n第２条の３　え。');
  clean('第３条　第９条の規定による。', ['誤り / A / 第3条 / 引用先なし / 第9条']);          // 手がかりがなければ、これまでどおり知らせる
  clean('第３条　法第１条の規定による。第９条の規定による。', ['誤り / A / 第3条 / 引用先なし / 第9条']);          // 文が変われば、別の文書の条とはみなさない
  clean('第３条　法第１条の規定による届出及び第９条の届出をする。', ['誤り / A / 第3条 / 引用先なし / 第9条']);          // その文書にもない
});
test('並びでも括弧の中でもない引用は、別の文書の条と決めつけず、確かめてもらう', function () {
  clean('第３条　法第１条の規定による公示は、第５条の定めるところによる。'); assert.deepStrictEqual(found(run(doc('第１条　この規則は、見本法（平成１年法律第１号。以下「法」という。）を施行する。\n第３条　法第１条の規定による公示は、第５条の定めるところによる。', { title: '見本法施行規則' }), PARENT)).filter(function (x) { return /引用先なし/.test(x); }), ['要確認 / A / 第3条 / 引用先なし / 第5条']);
  clean('第３条　法第１条に規定する営業者（以下この条及び第５条において「営業者」という。）とする。', ['誤り / A / 第3条 / 引用先なし / 第5条']);          // 「…において「X」という」は、必ずこの文書の条
});
test('「第2条第2項前段（第5条において…」の括弧の中は、括弧の直前の文書の条', function () {
  clean('第３条　法第１条ただし書（第３条第２項において準用する場合を含む。）に規定する届出をする。');
  clean('第３条　民法（明治２９年法律第８９号）第９０条から第９５条まで（第２条第３項各号を除く。）の規定を除く。');
});
test('号のない項で「第2号及び第4号」とあれば、直前に引用した項の号', function () {
  clean('第３条　次のとおりとする。\n一　あ\n二　い\n三　う\n２　前項各号の順位により、第２号及び第３号に掲げる者は、同号に掲げる順位による。');
  clean('第３条　次のとおりとする。\n一　あ\n２　前項各号の順位により、第４号に掲げる者とする。', ['誤り / A / 第3条第2項 / 引用先なし / 第3条第2項第4号']);
  clean('第３条　第２条第１号、第２号ア及び第３号の事由とする。');
});
test('「第6項症」「第3項変更」「第3号の一に該当する」「政令（番号）第8号」「政令の番号」を、この条の項・号と読まない', function () {
  clean('第３条　別表の特別項症から第６項症までとし、職員が第３項変更をしたときとする。');
  clean('第３条　第２条第１号又は第三号の一に該当するとき。');
  clean('第３条　派遣法施行令（平成１２年政令第５号）第１号及び第８号に掲げるものとする。');
});
test('「同法」「同条」は、閉じた括弧の中の語ではなく、外で直前に出たものを指す', function () {
  clean('第３条　民法（明治２９年法律第８９号）第９０条の規定による試験（法第１条の規定による試験を除く。）に係る同法第９５条の６の情報とする。');
  clean('第３条　子会社等（法第１条第２項に規定するものをいう。）又は親会社等（同条第３項に規定するものをいう。）で第２条第３号のものとする。');
  clean('第３条　派遣に関する法律（平成１年法律第９号）及び同法施行令の規定により処理する事務（同法第５３条の規定によるものをいう。）とする。');
  clean('第３条　第２条（法第４条において準用する場合を含む。）の規定による届出で、同条第３号のものとする。');
});
test('「行政不服審査法（第9条を除く。）」は、その法律の条', function () {
  clean('第３条　削除\n第４条　法第１条の規定による申立てについての行政不服審査法（第３条を除く。）の規定の適用については、いとする。');
});
test('範囲の端にある削除の条は、知らせない', function () {
  clean('第３条　第４条から第６条までの規定は、適用しない。\n第４条　削除\n第５条　あ。\n第６条　削除\n第７条　第２条から第４条まで及び第５条による。');
  clean('第３条　第４条の規定は、適用しない。\n第４条　削除', ['誤り / A / 第3条 / 引用先なし / 第4条']);
});
test('「表三の項（第70条第1項に係る部分」は、表が引いている条。別表の「前条第1項…同項第3号」は、別表の外の条と結び付けない', function () {
  clean('第３条　次の表のとおり読み替える。\n２　前項（同項の表三の項（第７０条第１項、第３項及び第９２条に係る部分に限る。）及び七の項に係る部分を除く。）の規定による。');
  clean('第３条　あ。\n附　則\nこの規則は、公布の日から施行する。\n別表（第３条関係）\n法第１条第１項 甲\n答申を受けたとき（前条第１項の規定による諮問を要しない場合（同項第３号に該当する場合を除く。）にあっては、乙） 丙');
});
test('一部改正の比較で、似た罰則の条や、別の号の引用と取り違えない', function () {
  const BATSU = '条第１項の規定による報告若しくは物件の提出をせず、若しくは虚偽の報告をし、又は質問に対して答弁をせず、若しくは虚偽の答弁をした者は、', go = function (a, b) { return found(run(doc(a, { title: '見本法', prev: 'O' }), doc(b, { id: 'O', title: '見本法', check: false }))).filter(function (x) { return /ずれ/.test(x); }); };
  assert.deepStrictEqual(go('第７条の２　第２' + BATSU + '５０万円以下の罰金に処する。\n第８条　第３条第１項若しくは第４' + BATSU + '３０万円以下の罰金に処する。\n第９条　法人の業務に関して前条の違反行為をしたときは、その法人に対しても、同条の刑を科する。',
    '第８条　第３' + BATSU + '３０万円以下の罰金に処する。\n第９条　法人の業務に関して前条の違反行為をしたときは、その法人に対しても、同条の刑を科する。'), []);
  // 旧第2号の「第2項」と、新しく書いた第1号の「第2項」を組にしない。直し忘れは、その号で知らせる
  const old = '第１条　建物の所有者は、市長に届け出る。\n２　工場の設置者は、市長の許可を受ける。\n３　次の各号に掲げる検査は、当該各号に定める方法で行う。\n(1)　書類の検査　書面を確認する方法\n(2)　設備の検査　第２項の規定による許可に係る設備を確認する方法';
  const now = function (k) { return '第１条　建物の所有者は、市長に届け出る。\n２　倉庫の管理者は、市長の登録を受ける。\n３　工場の設置者は、市長の許可を受ける。\n４　次の各号に掲げる検査は、当該各号に定める方法で行う。\n(1)　書類の検査　第２項の規定による登録に係る書面を確認する方法\n(2)　設備の検査　' + k + 'の規定による許可に係る設備を確認する方法'; };
  assert.deepStrictEqual(go(now('第３項'), old), []); assert.deepStrictEqual(go(now('前項'), old), []);
  assert.deepStrictEqual(go(now('第２項'), old), ['誤り / A / 第1条第4項第2号 / 改正による項ずれ / 第1条第2項']);
});
test('「付則」と書いた附則も、附則として読む', function () {
  const t = '第１条　この条例は、手当を定める。\n第２条　手当は、付則第２条の規定の適用を妨げない。\n付則\n第１条　この条例は、公布の日から施行する。\n第２条　当分の間、手当は支給しない。\n付則(昭和50年4月1日条例第1号)\n第１条　この条例は、公布の日から施行する。';
  assert.deepStrictEqual(found(run(doc(t))), []);
  assert.deepStrictEqual(found(run(doc(t.replace('\n付則\n', '\n')))).slice(0, 1), ['誤り / A / 第1条 / 条番号 / 第1条']);          // 本則の番号の重なりは、今までどおり知らせる
});
test('「医療法人」の中の「医療法」は、法令の名前ではない。「同法」は、その前に引用した法令', function () {
  const t = function (s) { return found(run(doc('第一条　この法律は、医療を定める。\n第二条　' + s, { title: '医療法' }))); };
  assert.deepStrictEqual(t('一般社団法人及び一般財団法人に関する法律（平成十八年法律第四十八号）第四十七条の三第一項の規定は、医療法人の社員総会について準用する。この場合において、同法第四十七条の三第一項中「定款」とあるのは「寄附行為」と読み替えるものとする。'), []);
  assert.deepStrictEqual(t('医療法の規定による許可は、同法第九条の規定によりなお効力を有する。'), ['誤り / A / 第2条 / 引用先なし / 医療法第9条']);
});
test('別表・様式：「別表第3の2欄」は別表第3の欄。「第2号様式から第4号様式まで」は、間の様式と枝番も引いている', function () {
  const t = function (s) { return found(run(doc(s))).filter(function (x) { return /別表・様式/.test(x); }); };
  const b = '\n別表第１（第１条関係）\n甲\n別表第２（第１条関係）\n乙\n別表第３（第１条関係）\n丙';
  assert.deepStrictEqual(t('第１条　高さは、別表第１及び別表第２に掲げる区分に応じ、別表第３の２欄に掲げるとおりとする。' + b), []);
  assert.deepStrictEqual(t('第１条　高さは、別表第１及び別表第２に掲げる区分に応じ、別表第３の２に掲げるとおりとする。' + b).slice(0, 1), ['要確認 / A / 第1条 / 別表・様式 / 別表3の2']);
  assert.deepStrictEqual(t('第１条　職員の給与の基準に関する規則（平成10年規則第5号）別表第１号から第９号までに定める理由による。'), []);          // 別の規則の別表
  const y = function (to) { return t('第１条　請求書は、別記第２号様式から別記第' + to + '号様式までの様式による。\n別記第２号様式（第１条関係）\n別記第３号様式（第１条関係）\n別記第３号の２様式（第１条関係）\n別記第４号様式（第１条関係）\n別記第４号の２様式（第１条関係）'); };
  assert.deepStrictEqual(y('４'), ['要確認 / A / 様式4の2 / 別表・様式 / 第1条関係', '字句 / A / 様式4の2 / 別表・様式 / 様式4の2']);          // 終わりの番号の枝番は、範囲の外
});
test('「第33条の2提供申出者」のように番号で始まる定義語は、条の引用ではない', function () {
  const t = function (s) { return found(run(doc('第一条　提供を依頼しようとする者（以下「第三十三条の二提供申出者」という。）は、書類を提出する。\n第二条　' + s))); };
  assert.deepStrictEqual(t('第三十三条の二提供申出者は、その氏名を記載する。'), []);
  assert.deepStrictEqual(t('第三十三条の二の規定による申出者は、その氏名を記載する。')[0], '誤り / A / 第2条 / 引用先なし / 第33条の2');
});
test('「第2項第2号若しくは前項の…又は同項第3号」の同項は、前項', function () {
  const t = function (k) { return found(run(doc('第１条　広告をしてはならない。\n２　前項の基準は、次のとおりとする。\n(1)　甲\n(2)　乙\n３　広告は、次に掲げる事項とする。\n(1)　甲\n(2)　乙\n(3)　丙\n４　市長は、第２項第２号若しくは前項の規則の制定の立案又は同項第' + k + '号の事項の案の作成をしようとするときは、意見を聴く。'))); };
  assert.deepStrictEqual(t('３'), []); assert.deepStrictEqual(t('４'), ['誤り / A / 第1条第4項 / 引用先なし / 第1条第3項第4号']);
});
test('準用の読替えで「同条第1項中…、第2項第1号中」と続く項は、準用する条の項', function () {
  const t = function (s) { return found(run(doc('第１条　約款は、次のとおりとする。\n２　約款には、次に掲げる事項を記載する。\n(1)　買主の氏名\n第２条　申請書を提出する。\n２　申請書には、書類を添える。\n３　第１条の規定は、申請書に準用する。この場合において、同条第１項中「約款」とあるのは「申請書」と、第２項' + s + '中「買主」とあるのは「相手方」と読み替えるものとする。'))); };
  assert.deepStrictEqual(t('第１号'), []); assert.strictEqual(t('第２号').length > 0, true);
});
test('「第1条、第2条及び第3条中「X」とあるのは」のXは、並べた条のどれか1つにあればよい', function () {
  const own = function (s) { return found(run(doc('第１条　申込日とする。\n第２条　申込みの当時とする。\n第３条　' + s))); };
  assert.deepStrictEqual(own('第１条及び第２条中「申込日」とあるのは「受付日」と、「申込みの当時」とあるのは「受付の当時」とする。'), []);
  assert.deepStrictEqual(own('第１条及び第２条中「申請日」とあるのは「受付日」とする。').length, 1);          // どの条にもなければ、1件だけ知らせる
  assert.deepStrictEqual(own('第１条中「申込みの当時」とあるのは「受付の当時」とする。'), ['誤り / A / 第3条 / 読替え / 第1条']);
});
test('「第一　同居の親族」の形の号を読む。別の法令の条を並べた後の条も、その法令の条', function () {
  clean('第３条　次の者は、その順序に従つて届出をする。\n第一　同居の親族\n第二　その他の同居者\n②　後見人もこれをすることができる。\n第４条　前条第１項第１号又は第２号に掲げる者とする。');
  clean('第３条　民法（明治２９年法律第８９号）第９０条第１項に規定する施設、第２条に掲げる施設並びに第９４条、第９６条及び第９７条に規定する施設とする。');
  clean('第３条　法第４条において準用する第３条第２項及び第４条の規定とする。\n第４条　い。');
});
const askOnly = function (r, k) { return found(r).filter(function (x) { return /^要確認/.test(x) && (!k || x.indexOf(' / ' + k + ' / ') > 0); }); };
test('内容不一致：後に続く名詞のどれかが引用先にあれば知らせない。一般語・団体名・「以内」だけの違いも知らせない', function () {
  const own = function (s, a) { return askOnly(run(doc('第１条　' + (a || '国民年金の給付を受ける権利は、受給権者の申込みを受けて厚生労働大臣が裁定する。') + '\n第２条　' + s)), '内容不一致'); };
  assert.deepStrictEqual(own('第１条の規定による老齢基礎年金についての裁定を求める。'), []);
  assert.deepStrictEqual(own('第１条に規定する業務に関し不正をした者'), []);
  assert.deepStrictEqual(askOnly(run(doc('第１条　あ。\n第２条　第１条の規定による甲市立の施設とする。', { title: '甲市見本条例' })), '内容不一致'), []);
  assert.deepStrictEqual(own('第１条の期間満了後に行う。', '期間が満了したときは、終わる。'), []);
  assert.deepStrictEqual(own('第１条の規定による開発許可を求める。').length, 1);          // どの名詞もなければ、これまでどおり知らせる
  assert.deepStrictEqual(askOnly(run(doc('第１条　改正前の見本法第９条の規定による見舞金は、なお従前の例による。', { title: '見本法施行令' }), PARENT)), []);          // 登録した現行の法律ではなく、改正前の法律の条
});
test('附則の古い番号の指摘は、文書ごとに1件にまとめる', function () {
  const r = askOnly(run(doc('第１条　あ。\n第２条　い。\n附　則\n１　この条例は、公布の日から施行する。ただし、第７条の規定は、別に定める日から施行する。\n２　第８条の規定による届出は、第９条の届出とみなす。')));
  assert.deepStrictEqual(r, ['要確認 / A / 附則第1項 / 引用先なし / 第7条、第8条、第9条']);
  assert.deepStrictEqual(found(run(doc('第１条　あ。\n附　則\n１　この条例は、公布の日から施行する。\n２　甲市見本条例の一部を次のように改正する。第１５条中「き損」を「損傷」に改める。'))).filter(function (x) { return /引用先なし/.test(x); }), []);          // 改正する相手の条例の条
});
test('数値：引用した項の数値だけと比べる。変え忘れは、変わった数値ごとに1件にまとめる', function () {
  const law = doc('第１条　住宅は、床面積が５０平方メートル以上のものとする。\n２　店舗は、床面積が２００平方メートル以上のものとする。', { id: 'L', title: '見本法', check: false }), t = function (s) { return askOnly(run(doc('第１条　見本法（平成１年法律第１号。以下「法」という。）の施行。\n第２条　' + s, { title: '見本法施行令' }), law), '数値の食い違い'); };
  assert.deepStrictEqual(t('法第１条第２項の店舗は、床面積が３００平方メートル以上のものとする。'), ['要確認 / A / 第2条 / 数値の食い違い / 床面積 300平方メートル以上']);
  assert.deepStrictEqual(t('法第１条第１項の届出をする。\n２　倉庫は、床面積が３００平方メートル以上のものとする。'), []);
  const v = function (n) { return '第１条　住宅は、床面積が' + n + '平方メートル以上のものとする。\n' + [2, 3, 4, 5, 6, 7].map(function (i) { return '第' + i + '条　' + '店倉工車畜温'.charAt(i - 2) + '舎は、高さが' + i + 'メートルで床面積が１００平方メートル以上のものとする。\n'; }).join(''); };
  assert.deepStrictEqual(askOnly(run(doc(v('２００'), { prev: 'O' }), doc(v('１００'), { id: 'O', check: false })), '数値の直し忘れ').length, 1);
});
test('「第2条第1項第4号の規定により、同条第1号から」は、同じ項の号', function () {
  assert.deepStrictEqual(found(run(doc('第１条　次の事項を登録する。\n一　氏名\n二　住所\n２　次の事項を届け出る。\n一　勤務先\n第２条　第１条第１項第２号の規定により、同条第１号に掲げる事項を登録する。'))).filter(function (x) { return /項番号/.test(x); }), []);
});
test('読替えの「 」の中と別表の中の定義は、2か所の定義と数えない。見出しの語がほかの条にもあれば、書き誤りとしない', function () {
  const two = function (t) { return askOnly(run(doc(t)), '定義'); };
  assert.deepStrictEqual(two('第１条　市長（以下「管理者」という。）が行う。管理者は、公告する。\n第２条　前条の規定を準用する。この場合において、同条中「市長（以下「管理者」という。）」とあるのは「町長（以下「管理者」という。）」と読み替える。'), []);
  assert.deepStrictEqual(two('第１条　市長（以下「管理者」という。）が行う。管理者は、公告する。\n第２条　別表による。\n別表（第２条関係）\n町長（以下「管理者」という。）が行う。'), []);
  assert.deepStrictEqual(two('第１条　市長（以下「管理者」という。）が行う。\n第２条　町長（以下「管理者」という。）が行う。管理者は、公告する。').length, 1);
  const cap = function (s) { return askOnly(run(doc('（廃棄物処理業）\n第１条　廃棄物処分業を行う者は、許可を受ける。\n第２条　廃棄物処分業の許可は、市長が行う。' + s)), '見出し'); };
  assert.deepStrictEqual(cap('').length, 1); assert.deepStrictEqual(cap('\n（廃棄物処理業の休止）\n第３条　休止は、届け出る。\n（廃棄物処理業の廃止）\n第４条　廃止は、届け出る。'), []);
});
test('別表・様式：「令第29条の別表第5」は令の別表。「別表第9号」は別表の号。同じ不足は1件だけ', function () {
  const t = function (s, z) { return askOnly(run(doc('第１条　この規則は、見本法施行令（平成１年政令第１号。以下「令」という。）を施行する。\n第２条　' + s + '\n' + z, { title: '見本法施行規則' })), '別表・様式'); };
  assert.deepStrictEqual(t('令第２９条の別表第５に掲げるもの及び別表第１とする。', '別表第１（第２条関係）\nあ'), []);
  assert.deepStrictEqual(t('別表第９号に掲げる事業とする。', '別表（第２条関係）\n九　い'), []);
  assert.deepStrictEqual(t('別表第１の８の２の項に掲げる施設とする。', '別表第１（第２条関係）\n八の二　い'), []);
  assert.deepStrictEqual(t('別表第３による。\n２　別表第３に準ずる。\n３　別表第１による。', '別表第１（第２条関係）\nあ'), ['要確認 / A / 第2条 / 別表・様式 / 別表3']);
});
test('読み替えて適用される条の読替えは、読み替えた後の語でもよい。区分ごとに値の違う数値は比べない', function () {
  assert.deepStrictEqual(found(run(doc('第１条　氏名を記載する。\n第２条　前条中「氏名」とあるのは「氏名並びに通称」とする。\n第３条　第２条の規定により読み替えて適用される第１条の規定の適用については、第２条の規定により読み替えて適用される第１条中「並びに通称」とあるのは「及び旧氏」とする。'))).filter(function (x) { return /読替え/.test(x); }), []);
  const law = doc('第１条　床面積が５０平方メートル以上の住宅又は床面積が２００平方メートル以上の店舗とする。', { id: 'L', title: '見本法', check: false });
  assert.deepStrictEqual(askOnly(run(doc('第１条　見本法（平成１年法律第１号。以下「法」という。）の施行。\n第２条　法第１条の届出は、床面積が３００平方メートル以上のものとする。', { title: '見本法施行令' }), law), '数値の食い違い'), []);
});
test('短い原文でも、数を含んでいて、その箇所にあれば認める', function () {
  const D = run(doc('第１条　検査は、毎年一回行う。\n第２条　記録は、三年間保存する。')).docs, v = function (at, q) { return X.verifyRule(row({ 箇所: at, 原文: q }), D); };
  assert.strictEqual(v('第1条', '毎年一回'), 'OK'); assert.strictEqual(v('第2条', '三年'), 'OK');
  assert.match(v('第2条', '毎年一回'), /その箇所にない/); assert.match(v('第1条', '検査'), /その箇所にない/); assert.match(v('第1条', ''), /その箇所にない/);
});
test('条件表の行と原文の突き合わせ：見落としていた境目と、正しい行の知らせ', function () {
  const see = function (text, o, more) { const D = run(doc(text)).docs, r = nrow(Object.assign({ 箇所: '第1条', 区分: '基準' }, o)); assert.strictEqual(X.verifyNum(r, D, {}), 'OK'); return Array.from(X.misread(r, D, [r].concat(more || []), [])).join(); };
  const both = function (text, q, at, good, bad) { assert.strictEqual(see(text, { 箇所: at, 原文: q, 式: good }), '', good); assert.match(see(text, { 箇所: at, 原文: q, 式: bad }), /なのに、式は/, bad); };
  both('第１条　請負代金の額が５００万円（建築一式工事である場合にあっては、１，５００万円）に満たない工事とする。', '請負代金の額が５００万円', '第1条', '代金 < 5000000', '代金 <= 5000000');
  both('第１条　請負代金の額が５００万円（建築一式工事である場合にあっては、１，５００万円）に満たない工事とする。', '建築一式工事である場合にあっては、１，５００万円', '第1条', '代金 < 15000000', '代金 <= 15000000');
  both('第１条　引き揚げた日から起算して５年を経過していない者とする。', '引き揚げた日から起算して５年を経過していない者', '第1条', '経過年数 < 5', '経過年数 <= 5');
  both('第１条　取得した後２年を経過したものとする。', '取得した後２年を経過したもの', '第1条', '経過年数 >= 2', '経過年数 > 2');
  both('第１条　議決権の過半を占めていることとする。', '議決権の過半を占めていること', '第1条', '割合 > 1/2', '割合 >= 1/2');
  both('第１条　幹の周囲の和に５０パーセントを乗じた数が１．２メートル以上であることとする。', '幹の周囲の和に５０パーセントを乗じた数が１．２メートル以上であること', '第1条', '幹の周囲 * 1/2 >= 1.2', '幹の周囲 * 1/2 > 1.2');
  both('第１条　次の各号に掲げる区域に応じ、その面積が当該各号に定める面積未満の土地には、適用しない。\n(1)　市街化区域　２，０００平方メートル\n(2)　その他の区域　５，０００平方メートル', '市街化区域　２，０００平方メートル', '第1条第1号', '土地面積 < 2000', '土地面積 <= 2000');
  // 上限の額や、引いている号の数字は、同じ条の別の所にあってよい
  const cap = '第１条　補助金の額は、次のとおりとする。\n(1)　処理容器　購入費の２分の１\n２　前項の額は、４万円を限度とする。';
  assert.strictEqual(see(cap, { 箇所: '第1条第1号', 区分: '算定', 原文: '処理容器　購入費の２分の１', 式: '小さい方(購入費 * 1/2, 40000)' }), '');
  assert.match(see(cap, { 箇所: '第1条第1号', 区分: '算定', 原文: '処理容器　購入費の２分の１', 式: '小さい方(購入費 * 1/2, 50000)' }), /「50000」/);
  const pre = '第１条　平均賃金は、次のとおりとする。\n(1)　賃金が時間で定められた場合　総額を日数で除した金額の100分の60\n(2)　賃金の一部が月で定められた場合　その部分の総額を総日数で除した金額と前号の金額の合算額';
  assert.strictEqual(see(pre, { 箇所: '第1条第2号', 区分: '下限', 原文: 'その部分の総額を総日数で除した金額と前号の金額の合算額', 式: '月分 + 時間分 * 60/100' }), '');
  // 別の区分の数字との取り違えは、知らせる
  const two = '第１条　補助金の額は、次のとおりとする。\n(1)　処理容器　購入費の２分の１\n(2)　処理機　購入費の３分の２。ただし、３万円以上の機器に限る。\n(3)　その他のもの　前号の金額に５千円を加えた額\n２　前項の額は、４万円を限度とする。';
  assert.match(see(two, { 箇所: '第1条第1号', 区分: '算定', 原文: '処理容器　購入費の２分の１', 式: '小さい方(購入費 * 1/2, 30000)' }), /「30000」/);
  assert.strictEqual(see(two, { 箇所: '第1条第3号', 区分: '算定', 原文: '前号の金額に５千円を加えた額', 式: '購入費 * 2/3 + 5000' }), ''); assert.match(see(two, { 箇所: '第1条第3号', 区分: '算定', 原文: '前号の金額に５千円を加えた額', 式: '購入費 * 1/2 + 5000' }), /「1\/2」/);
  assert.strictEqual(see('第１条　表示面は、表裏各１面以内とする。', { 原文: '表示面は、表裏各１面以内とする', 式: '表示面の数 <= 2' }), '');
});
test('条件表の行と原文の突き合わせ：続けて掛けた率と、「1年6月」', function () {
  const see = function (text, o) { const D = run(doc(text)).docs, r = nrow(Object.assign({ 箇所: '第1条', 区分: '算定' }, o)); assert.strictEqual(X.verifyNum(r, D, {}), 'OK'); return Array.from(X.misread(r, D, [r], [])).join(); };
  const t = '第１条　一時金の額は、補償基礎額の４００倍に相当する額に、次の各号に掲げる率を乗じて得た額とする。\n(1)　第１号の親族　１００分の１７５', q = { 箇所: '第1条第1号', 原文: '第１号の親族　１００分の１７５' };
  assert.strictEqual(see(t, Object.assign({ 式: '補償基礎額 * 400 * 175/100' }, q)), '');
  assert.strictEqual(see(t, Object.assign({ 式: '既支給額 - 補償基礎額 * 400 * 175/100' }, q)), '');
  assert.match(see(t, Object.assign({ 式: '補償基礎額 * 400 * 250/100' }, q)), /原文の欄にない/); assert.match(see(t, Object.assign({ 式: '補償基礎額 * 300 * 175/100' }, q)), /原文の欄にない/);
  const y = function (s, f) { return see('第１条　実務に従事した経験は、' + s + 'とする。', { 区分: '基準', 原文: '経験は、' + s, 式: f }); };
  assert.strictEqual(y('一年六月以上', '経験年数 >= 1.5'), ''); assert.strictEqual(y('１年６か月以上', '経験月数 >= 18'), ''); assert.strictEqual(y('六月以上', '経験年数 >= 0.5'), '');
  assert.match(y('一年六月以上', '経験年数 >= 2.5'), /原文の欄にない/); assert.match(y('六月以上', '経験年数 >= 1.5'), /原文の欄にない/); assert.match(y('千万月以上', '経験年数 >= 1.5'), /原文の欄にない/);
});
test('条件表の行と原文の突き合わせ：月・年を起算日から数えるか、文末と区分', function () {
  const see = function (text, o) { const D = run(doc('第１条　' + text)).docs, r = row(Object.assign({ 原文: text.replace(/。$/, '') }, o)); assert.strictEqual(X.verifyRule(r, D), 'OK'); return Array.from(X.misread(r, D, [r], [])).join(); };
  const a = '提出した日から起算して１年以内に申請しなければならない。';
  assert.strictEqual(see(a, { 区分: '義務', 開始: '提出日', 終了: '提出日+1年-1' }), ''); assert.match(see(a, { 区分: '義務', 開始: '提出日', 終了: '提出日+1年' }), /起算する日を1日目と数えると「\+1年-1」/);
  const b = '提出した日から１年以内に申請しなければならない。';
  assert.strictEqual(see(b, { 区分: '義務', 開始: '提出日', 終了: '提出日+1年' }), ''); assert.match(see(b, { 区分: '義務', 開始: '提出日', 終了: '提出日+1年+1' }), /「\+1年」/);
  // 「できない」の裏返しと、請求できることの行
  assert.strictEqual(see('申請は、受療日から起算して１年を経過したときは、することができない。', { 区分: '権限', 開始: '', 終了: '受療日+1年-1' }), '');
  assert.match(see('申請は、することができない。', { 区分: '権限', 開始: '', 終了: '受療日' }), /「禁止」の書き方/);
  const c = '労働者が、退職の日までの間に証明書を請求した場合には、使用者は、これを交付しなければならない。';
  assert.strictEqual(see(c, { 区分: '権限', 終了: '退職日' }), ''); assert.match(see(c, { 区分: '禁止', 終了: '退職日' }), /「義務」の書き方/);
});
console.log('段階の記録');
test('同じ中身は増やさず、見出しは意味のある方にする', function () {
  const H = X.newHist(), w = work();
  assert.strictEqual(X.stepAdd(H, w, '作業中', 0), true);
  assert.strictEqual(X.stepAdd(H, w, '条文を点検した', 10 * MIN), true);
  assert.strictEqual(X.stepAdd(H, w, '行を消す前', 20 * MIN), false);
  assert.strictEqual(X.stepAdd(H, w, '作業中', 30 * MIN), false);
  assert.deepStrictEqual(stepLabels(H), ['条文を点検した']);
});
test('本文は1つだけ持ち、id・rev・hid は記録しない', function () {
  const H = X.newHist(), w = work({ id: 'ID-1', rev: 'REV-1', hid: 'HID-1' });
  X.stepAdd(H, w, '作業中', 0); w.notes.push('注'); X.stepAdd(H, w, '作業中', 10 * MIN);
  assert.strictEqual(H.steps.length, 2);
  assert.strictEqual(JSON.stringify(H).split('第1条').length - 1, 1);
  assert.ok(!/ID-1|REV-1|HID-1/.test(JSON.stringify(H)));
  assert.deepStrictEqual(Array.from(H.steps[1].sum), [1, 0, 0]);
});
test('戻した中身は元と同じで、id・rev・hid はいまのまま', function () {
  const H = X.newHist(), w = work({ ans: { k: { answer: 'あ' } }, pasted: { 0: '回答' } }), was = plain(w);
  X.stepAdd(H, w, '作業中', 0); w.docs[0].text = '変えた'; w.ans = {}; w.id = 'I'; w.rev = 'R'; w.hid = 'H';
  const got = X.stepGet(X.histRead(JSON.stringify(H)), 0);
  assert.ok(!('id' in got) && !('rev' in got) && !('hid' in got));
  X.rewind(w, got);
  assert.deepStrictEqual(plain(w), Object.assign(was, { id: 'I', rev: 'R', hid: 'H' }));
  assert.throws(function () { X.histRead('{"v":2}'); });
});
test('2分以内の同じ見出し：「…前」は最初を残し、ほかは置き換える。「戻す前」はどれも残す', function () {
  const H = X.newHist(), w = work(), add = function (label, t, note) { w.notes = [note]; X.stepAdd(H, w, label, t); };
  add('行を消す前', 0, 'a'); add('行を消す前', MIN, 'b'); add('矛盾を検査した', 2 * MIN, 'c'); add('矛盾を検査した', 3 * MIN, 'd'); add('戻す前', 3 * MIN, 'e'); add('戻す前', 3 * MIN, 'f');
  assert.deepStrictEqual(Array.from(H.steps, function (s, i) { return s.label + X.stepGet(H, i).notes[0]; }), ['行を消す前a', '矛盾を検査したd', '戻す前e', '戻す前f']);
});
test('「開いたとき」は、続けて開いてもまとめない。中身が同じなら増やさず、前の見出しも変えない', function () {
  const H = X.newHist(), w = work();
  X.stepAdd(H, w, '開いたとき', 0); w.notes = ['うっかり']; X.stepAdd(H, w, '開いたとき', MIN);
  assert.deepStrictEqual(Array.from(H.steps, function (s, i) { return X.stepGet(H, i).notes.length; }), [0, 1]);
  assert.strictEqual(X.stepAdd(H, w, '開いたとき', 2 * MIN), false);
  w.notes = []; X.stepAdd(H, w, '行を消す前', 3 * MIN);
  assert.strictEqual(X.stepAdd(H, w, '開いたとき', 60 * MIN), false);
  assert.deepStrictEqual(stepLabels(H), ['開いたとき', '開いたとき', '行を消す前']);
});
test('50段階・500万字を超えたら古い方から外し、使わない中身も捨てる', function () {
  const H = X.newHist(), w = work();
  for (let i = 0; i < 60; i++) { w.docs[0].text = '本文' + i; X.stepAdd(H, w, '作業中', i * 10 * MIN); }
  assert.strictEqual(H.steps.length, 50);
  assert.strictEqual(X.stepGet(H, 0).docs[0].text, '本文10');
  assert.ok(JSON.stringify(H).indexOf('"\\"本文9\\""') < 0);
  const G = X.newHist();
  ['a', 'b', 'c'].forEach(function (c, i) { w.docs[0].text = c.repeat(2000000); X.stepAdd(G, w, '作業中', i * 10 * MIN); });
  assert.strictEqual(G.steps.length, 2);
  assert.ok(JSON.stringify(G).length <= 5000000);
  w.docs[0].text = 'd'.repeat(6000000); X.stepAdd(G, w, '作業中', 100 * MIN);
  assert.strictEqual(G.steps.length, 1);
});

console.log('保存の順番待ち');
/** 書込みの代役。hold の間は、release() まで終わらない */
const fake = function () {
  const st = { calls: [], steps: [], files: {}, n: 0, fail: 0, hold: false, waiting: [], running: 0, max: 0, stepErr: null };
  st.release = function () { st.hold = false; st.waiting.splice(0).forEach(function (f) { f(); }); };
  st.save = async function (id, name, json, rev, base) {
    st.calls.push({ id: id, name: name, json: JSON.parse(json), rev: rev, base: base });
    st.max = Math.max(st.max, ++st.running);
    try {
      if (st.hold) await new Promise(function (ok) { st.waiting.push(ok); });
      if (st.fail) { st.fail--; throw new Error('通信できません'); }
      if (id && st.files[id] && st.files[id].rev !== base && st.files[id].rev !== rev) return '';
      const key = id || 'F' + (++st.n); st.files[key] = { name: name, rev: rev, json: json }; return key;
    } finally { st.running--; }
  };
  st.saveSteps = async function (id, name, text) { if (st.stepErr) throw st.stepErr; st.steps.push({ id: id, name: name, text: text }); return id || 'H' + st.steps.length; };
  return st;
};
const tick = function () { return new Promise(function (ok) { setImmediate(ok); }); };
atest('同時に1つだけ書き、書込み中の変更は終わってから1回だけ書く。新しいファイルは1つ', async function () {
  const st = fake(), w = work(), m = metaOf(w), go = X.queue(function () { return X.writeWork(w, m, st); });
  st.hold = true; const a = go(); await tick();
  w.notes.push('1'); const b = go(); w.notes.push('2'); const c = go(); await tick();
  assert.strictEqual(st.calls.length, 1);
  st.release(); await Promise.all([a, b, c]);
  assert.strictEqual(st.calls.length, 2);
  assert.strictEqual(st.max, 1);
  assert.deepStrictEqual([st.calls[0].id, st.calls[1].id], ['', 'F1']);
  assert.deepStrictEqual(Array.from(st.calls[1].json.notes), ['1', '2']);
  assert.strictEqual(st.calls[1].base, st.calls[0].rev);
  assert.strictEqual(X.needs(w, m), false);
});
atest('失敗した後は、もう一度書ける。返事がなかった書込みと同じ rev でやり直す', async function () {
  const st = fake(), w = work(), m = metaOf(w), go = X.queue(function () { return X.writeWork(w, m, st); });
  st.fail = 1; await assert.rejects(go(), /通信できません/);
  assert.strictEqual(X.needs(w, m), true); await go();
  assert.strictEqual(st.calls[1].rev, st.calls[0].rev);
  assert.strictEqual(w.id, 'F1');
});
atest('書込みの途中で作業が切り替わっても混ざらない', async function () {
  const st = fake(), one = work(), two = work({ name: '二' }), m = new Map([[one, metaOf(one)], [two, metaOf(two)]]);
  let S = one; const go = X.queue(function () { return X.writeWork(S, m.get(S), st); });
  st.hold = true; const a = go(); await tick(); S = two; const b = go(); st.release(); await Promise.all([a, b]);
  assert.deepStrictEqual([one.id, two.id], ['F1', 'F2']);
  assert.strictEqual(st.calls[1].id, '');
  assert.strictEqual(m.get(one).kept, X.snapOf(one));
  assert.notStrictEqual(one.rev, two.rev);
});
atest('空の作業と、変えていない見本は書かない。押したときは書く。名前が空なら正式名称', async function () {
  const st = fake(), empty = work({ docs: [] }), sample = work();
  assert.strictEqual(await X.writeWork(empty, metaOf(empty), st), null);
  assert.strictEqual(await X.writeWork(sample, metaOf(sample, { kept: X.snapOf(sample) }), st), null);
  assert.strictEqual(st.calls.length, 0);
  const emptied = work({ docs: [], id: 'F9' }); await X.writeWork(emptied, metaOf(emptied), st);
  assert.strictEqual(st.calls.length, 1);                                  // 保存済みの作業を空にした変更は残す
  await X.writeWork(sample, metaOf(sample, { kept: X.snapOf(sample) }), st, true);
  assert.strictEqual(st.calls[1].name, '甲市要綱'); assert.strictEqual(sample.name, '');
  assert.strictEqual(X.titleOf(work({ docs: [] })), '無題');
});
atest('食い違ったら上書きせず、「（控え）」として別に保存する', async function () {
  const st = fake(), w = work({ name: '甲', id: 'F1', rev: 'old', hid: 'H0' }), m = metaOf(w);
  st.files.F1 = { rev: 'other', json: '{}' }; st.n = 1;
  await X.writeWork(w, m, st);
  assert.strictEqual(st.files.F1.json, '{}');
  assert.deepStrictEqual([w.id, w.name, w.hid, m.copied], ['F2', '甲（控え）', '', '甲（控え）']);
});
atest('段階の記録は作業の後に書き、その id を作業に入れ直す', async function () {
  const st = fake(), w = work(), m = metaOf(w, { hn: true }); X.stepAdd(m.H, w, '作業中', 0);
  await X.writeWork(w, m, st);
  assert.strictEqual(w.hid, 'H1');
  assert.strictEqual(st.calls[st.calls.length - 1].json.hid, 'H1');
  assert.strictEqual(X.needs(w, m), false);
  m.hn = true; const n = st.calls.length; await X.writeWork(w, m, st);
  assert.strictEqual(st.calls.length, n + 1); assert.strictEqual(st.steps[1].id, 'H1');
});
atest('段階の記録に失敗しても作業は保存する。容量不足なら古い段階を捨てて書き直す', async function () {
  const st = fake(), w = work(), m = metaOf(w, { hn: true });
  X.stepAdd(m.H, w, '作業中', 0); w.notes.push('1'); X.stepAdd(m.H, w, '作業中', 10 * MIN);
  st.stepErr = new Error('だめ'); await X.writeWork(w, m, st);
  assert.deepStrictEqual([w.id, m.herr, m.hn, m.H.steps.length], ['F1', 'だめ', true, 2]);
  assert.strictEqual(X.needs(w, m), false);                                // 失敗が続いても、操作のたびに作業を書き直さない
  m.herr = '';                                                              // 段階が増えたら、もう一度書く
  st.stepErr = null; st.full = function () { return true; };
  const real = st.saveSteps; st.saveSteps = async function (id, name, text) { if (JSON.parse(text).steps.length > 1) throw new Error('容量'); return real(id, name, text); };
  await X.writeWork(w, m, st);
  assert.deepStrictEqual([m.herr, m.hn, m.H.steps.length, w.hid], ['', false, 1, 'H1']);
});

console.log('サーバー側の保存（code.gs）');
const server = function () {
  const files = {}; let n = 0;
  const make = function (name, text, type) {
    const f = { id: 'f' + (++n), name: name, text: text, type: type, desc: null, trashed: false, getId: function () { return f.id; }, getName: function () { return f.name; }, setName: function (v) { f.name = v; }, setContent: function (v) { f.text = v; },
      getDescription: function () { return f.desc; }, setDescription: function (v) { f.desc = v; }, isTrashed: function () { return f.trashed; }, getLastUpdated: function () { return new Date(0); } };
    files[f.id] = f; return f;
  };
  const folder = { getId: function () { return 'dir'; }, isTrashed: function () { return false; }, createFile: make,
    getFilesByType: function (t) { const L = Object.keys(files).map(function (k) { return files[k]; }).filter(function (f) { return f.type === t; }); return { hasNext: function () { return L.length > 0; }, next: function () { return L.shift(); } }; } };
  const g = vm.createContext({
    DriveApp: { getFolderById: function () { return folder; }, getFileById: function (id) { if (!files[id]) throw new Error('ない'); return files[id]; } },
    PropertiesService: { getUserProperties: function () { return { getProperty: function () { return 'dir'; }, setProperty: function () { } }; } } });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'code.gs'), 'utf8'), g);
  return { g: g, files: files };
};
test('新規・上書き・名前の変更・消されたファイル', function () {
  const s = server(), id = s.g.saveProject('', '甲/乙', '1', 'r1', '');
  assert.deepStrictEqual([id, s.files[id].name, s.files[id].desc], ['f1', '甲_乙.json', 'r1']);
  assert.strictEqual(s.g.saveProject(id, '丙', '2', 'r2', 'r1'), id);
  assert.deepStrictEqual([s.files[id].name, s.files[id].text, s.files[id].desc], ['丙.json', '2', 'r2']);
  s.files[id].trashed = true;
  assert.strictEqual(s.g.saveProject(id, '丙', '3', 'r3', 'r2'), 'f2');
});
test('食い違いは \'\' を返し、何も変えない。同じ rev のやり直しは通す', function () {
  const s = server(), id = s.g.saveProject('', '甲', '1', 'r1', '');
  assert.strictEqual(s.g.saveProject(id, '丁', '2', 'r9', 'r0'), '');
  assert.deepStrictEqual([s.files[id].name, s.files[id].text, s.files[id].desc], ['甲.json', '1', 'r1']);
  assert.strictEqual(s.g.saveProject(id, '甲', '2', 'r1', 'r0'), id);
});
test('古い画面（引数3つ）は確かめずに書き、後から開いた新しい画面は食い違いを分かる', function () {
  const s = server(), id = s.g.saveProject('', '甲', '{"a":1}', 'r1', '');
  assert.strictEqual(s.g.saveProject(id, '甲', '{"a":2,"rev":"r1"}'), id);
  assert.deepStrictEqual([s.files[id].text, s.files[id].desc], ['{"a":2}', '']);
  assert.strictEqual(s.g.saveProject(id, '甲', '3', 'r3', 'r1'), '');          // 古い画面が書く前から開いていた画面
  assert.strictEqual(s.g.saveProject(id, '甲', '3', 'r3', ''), id);            // 書いた後に開いた画面
  const t = server(), old = t.g.saveProject('', '乙', '{}');
  assert.deepStrictEqual([old, t.files[old].desc], ['f1', null]);
});
test('段階の記録は一覧に出ない。消されていたら作り直す', function () {
  const s = server(), id = s.g.saveProject('', '甲', '{}', 'r', ''), h = s.g.saveSteps('', '甲', 'x');
  assert.strictEqual(s.files[h].name, '甲_段階の記録.txt');
  assert.deepStrictEqual(Array.from(s.g.listProjects(), function (p) { return p.id; }), [id]);
  assert.strictEqual(s.g.saveSteps(h, '乙', 'y'), h);
  assert.strictEqual(s.files[h].name, '乙_段階の記録.txt');
  s.files[h].trashed = true;
  assert.notStrictEqual(s.g.saveSteps(h, '乙', 'z'), h);
});

console.log('条文の貼り直し');
/** 画面の側も含めて動かす。画面の部品は作らず、計算と取込みだけを試す */
const app = function () {
  const c = vm.createContext({ TextDecoder, console, setTimeout, clearTimeout, document: {}, window: {} });
  vm.runInContext(all.replace('"use strict";', '').replace(/\nstart\(\);\s*$/, '\n') + '\n;globalThis.T = { fresh, restore, analyze, touched, take, askAgain, unanswered, answered, waiting, cur, inspect, renamed, reread, clearWork, dropOut, todo, sheets: tables, navNums: typeof navNums === "undefined" ? null : navNums, peek: typeof peek === "undefined" ? null : peek, matome, verdictOf, decide, memo, memoOf, setHuman, gone, sift, nonav: function () { nav = function () { }; record = function () { }; }, get S() { return S; }, set S(x) { S = x; }, get A() { return A; }, get V() { return V; } };', c);
  const T = c.T; T.nonav(); T.S = T.fresh(); T.S.docs = [{ id: '要綱', title: '甲市要綱', text: '', prev: '', check: true }];
  T.put = function (t) { T.S.docs[0].text = t; T.touched(); T.analyze(); };
  T.answer = function (k) { return JSON.stringify(T.A.Q.map(function (q) { return { id: q.id, answer: q.options[k || 0], quote: q.material.replace(/\s/g, '').slice(0, 15), reason: '理由' }; })); };
  T.judge = function () { T.A.Q.forEach(function (q) { T.S.human[q.key] = q.options[0]; }); };
  T.ends = function () { return Array.from(T.cur().rules, function (r) { return r.ID + ' ' + r.箇所 + ' ' + r.終了; }); };
  T.Q = function () { return Array.from(T.A.Q).filter(function (q) { return q.kind !== '言葉の確認'; }); };      // 言葉の確認は5条をまとめて聞くので、引き継ぎは別の試験で見る
  T.q = function () { return T.Q().map(function (q) { const a = T.S.ans[q.key]; return q.at + ' ' + (a ? a.answer + '/' + a.check : 'なし') + ' ' + (T.S.human[q.key] || 'なし'); }); };
  T.tables = function () { return T.A.P.filter(function (p) { return p.at; }); };
  T.reply = function (rows, more) { const p = T.tables()[0]; return JSON.stringify(Object.assign({ 印: p && p.mk, 条件: rows }, more)); };
  return T;
};
const jo = function (n, t) { return '第' + n + '条　' + t + '\n'; }, MOKU = jo(1, 'この要綱は、必要な事項を定める。');
const TODOKE = function (n, d) { return jo(n, '申請者は、受理日から' + d + '日以内に市長に届け出なければならない。'); }, JURAN = function (n) { return jo(n, '市長は、公告の日から起算して30日間縦覧に供しなければならない。'); };
const rTodoke = function (d, n) { return { ID: 'R1', 文書: '要綱', 箇所: '第' + (n || 2) + '条', 主体: '申請者', 行為: '届出', 区分: '義務', 開始: '受理日', 終了: '受理日+' + d, 原文: '受理日から' + d + '日以内に市長に届け出なければならない' }; };
const rJuran = { ID: 'R2', 文書: '要綱', 箇所: '第3条', 主体: '市長', 行為: '縦覧', 区分: '義務', 開始: '公告日', 終了: '公告日+29', 原文: '公告の日から起算して30日間縦覧に供しなければならない' };
const OLD = MOKU + TODOKE(2, 14) + JURAN(3), NEW = MOKU + TODOKE(2, 21) + jo(3, '市長は、図書を縦覧に供するものとする。');
const ready = function () { const T = app(); T.put(OLD); T.take(T.reply([rTodoke(14), rJuran], { 前提: [{ 式: '縦覧満了日 = 公告日+29', 説明: '30日間' }], 注: ['前の注'] }) + T.answer()); return T; };
test('質問が同じなら、条文を貼り直しても答えと人の判断を残す', function () {
  const T = ready(); T.judge(); const was = T.q(); assert.strictEqual(was.length, 2);
  T.put(OLD.replace('必要な事項を定める', '必要な事項を定めるものとする')); assert.deepStrictEqual(T.q(), was); assert.ok(!T.Q().some(T.unanswered));
});
test('言葉の確認は、範囲の条が1つでも変われば聞き直し、変わらなければ答えを残す', function () {
  const six = function (t) { return [1, 2, 3, 4, 5].map(function (n) { return '（購入する柵）\n' + jo(n, '申請者は、柵' + n + 'を買う。'); }).join('') + '（柵の確認）\n' + jo(6, t); }, T = app(), q = function () { return Array.from(T.A.Q).filter(function (x) { return x.kind === '言葉の確認'; }).map(function (x) { return x.note + (T.unanswered(x) ? ' まだ' : ' 済み'); }); };
  T.put(six('市長は、柵を見る。')); T.take(T.answer()); assert.ok(T.sheets().some(function (t) { return t.rows.some(function (r) { return r[1] === '第1条〜第5条' && /^【言葉】/.test(r[2]); }); })); assert.deepStrictEqual(q(), ['第1条〜第5条 済み', '第6条 済み']); T.put(six('市長は、柵を調べる。')); assert.deepStrictEqual(q(), ['第1条〜第5条 済み', '第6条 まだ']);
});
test('条番号がずれただけの質問は、答えと人の判断を引き継ぐ', function () {
  const T = ready(); T.judge(); T.put(MOKU + jo(2, '用語は、規則の例による。') + TODOKE(3, 14) + JURAN(4)); assert.deepStrictEqual(T.q(), ['第3条 定まる/OK 定まる', '第4条 定まる/OK 定まる']);
});
test('質問が変わったら聞き直し、消えた・変わった質問が元に戻ったら、答えも戻す', function () {
  const T = ready(); T.judge(); const was = T.q();
  T.put(NEW); assert.deepStrictEqual(T.q(), ['第2条 なし なし']); assert.ok(T.unanswered(T.A.Q[0]));
  T.take(T.answer(1)); T.A.Q.forEach(function (q) { T.S.human[q.key] = '判断できない'; }); assert.deepStrictEqual(T.q(), ['第2条 定まらない場合がある/OK 判断できない']);
  T.put(MOKU); assert.deepStrictEqual(T.q(), []);
  T.put(OLD); assert.deepStrictEqual(T.q(), was); T.put(NEW); assert.deepStrictEqual(T.q(), ['第2条 定まらない場合がある/OK 判断できない']);
});
test('AIに見せた同じ条の別の項が変わったら、聞き直す', function () {
  const T = app(), t = function (x) { return MOKU + jo(2, '市長は、公告の日から完了の日まで図書を縦覧に供しなければならない。') + '２　' + x + '\n'; };
  T.put(t('廃止したときは、その日に縦覧を終える。')); T.take(T.answer()); assert.ok(!T.A.Q.some(T.unanswered)); T.put(t('廃止したときの取扱いは、別に定める。')); assert.ok(T.unanswered(T.A.Q[0]));
});
test('前の版で保存した答えを引き継ぐ。条文が変わって外れた印も、質問が同じなら戻す', function () {
  const T = app(); T.put(OLD); const Q = T.Q(), S = T.S, k = function (q) { return q.kind + '|' + q.doc + '|' + q.at + '|' + q.ask; };
  Q.forEach(function (q) { S.ans[k(q)] = { answer: '定まる', quote: q.material.slice(0, 15), reason: '', check: '要再確認：回答の後に条文が変わりました', mk: q.mk }; S.human[k(q)] = '定まる'; S.hmk[k(q)] = q.mk; });
  S.ans[k(Q[1])].mk = '別'; S.hmk[k(Q[1])] = '別';
  T.put(OLD); assert.deepStrictEqual(T.q(), ['第2条 定まる/OK 定まる', '第3条 なし なし']);
  T.put(MOKU + jo(2, '用語。') + TODOKE(3, 14)); assert.deepStrictEqual(T.q(), ['第3条 定まる/OK 定まる']);
});
test('前の条文の行・前提・注を、表と検査から外す。条文が戻れば戻す', function () {
  const T = ready(); assert.deepStrictEqual(T.ends(), ['R1 第2条 受理日+14', 'R2 第3条 公告日+29']);
  T.put(NEW); let c = T.cur(); assert.deepStrictEqual([c.rules.length, c.prem.length, c.notes.length, c.out.rows.length, c.out.prem.length, c.out.notes.length], [0, 0, 0, 2, 1, 1]);
  T.take(T.reply([rTodoke(21)])); assert.deepStrictEqual(T.ends(), ['R1 第2条 受理日+21']); assert.ok(!T.tables().some(T.waiting));
  T.put(OLD); c = T.cur(); assert.deepStrictEqual(T.ends(), ['R1 第2条 受理日+14', 'R2 第3条 公告日+29']); assert.deepStrictEqual([c.prem.length, c.notes.length], [1, 1]); assert.ok(!T.tables().some(T.waiting));
});
test('束の一部だけが変わったときは、原文が残る行を、新しい下書きが来るまで使う。来たら二重にしない', function () {
  const T = ready(), half = MOKU + TODOKE(2, 14) + JURAN(3).replace('30', '40'); T.put(half); assert.deepStrictEqual(T.ends(), ['R1 第2条 受理日+14']);
  T.take(T.reply([rTodoke(14)])); assert.deepStrictEqual(T.ends(), ['R1 第2条 受理日+14']); T.put(OLD); assert.deepStrictEqual(T.ends(), ['R1 第2条 受理日+14', 'R2 第3条 公告日+29']);
});
test('何度も貼り直して取り込んでも、同じ箇所の行は新しいものだけを使う', function () {
  const T = ready(), third = function (d) { return MOKU + TODOKE(2, 14) + JURAN(3).replace('30', d); };
  T.put(third('40')); T.take(T.reply([Object.assign(rTodoke(14), { 主体: '新しい方' })])); T.put(third('50')); assert.deepStrictEqual(T.ends(), ['R1 第2条 受理日+14']); assert.strictEqual(T.cur().rules[0].主体, '新しい方');
  T.put(OLD); assert.deepStrictEqual(T.ends(), ['R1 第2条 受理日+14', 'R2 第3条 公告日+29']); assert.strictEqual(T.cur().rules[0].主体, '申請者');
});
test('自動で送った依頼の回答は、印が違っても取り込む。別の種類の印を使い回した表は、箇所で見分ける', function () {
  const T = app(); T.put(OLD); const p = T.tables()[0]; T.take(JSON.stringify({ 印: 'ちがう', 条件: [rTodoke(14)] }), p, true); assert.strictEqual(T.ends().length, 1);
  const U = app(); U.put(OLD + jo(4, '手数料は、500円以上とする。')); const n = U.tables().filter(function (x) { return x.kind === '数値化'; })[0]; U.take(JSON.stringify({ 印: n.mk, 条件: [rTodoke(14)] })); assert.strictEqual(U.ends().length, 1);
});
test('確認済みの行は、原文がいまの条文にあれば残す。なければ外し、新しい下書きを止めない', function () {
  const T = ready(); T.S.rules[0].済 = true; T.put(NEW); T.take(T.reply([rTodoke(21)])); assert.deepStrictEqual(T.ends(), ['R1 第2条 受理日+21']);
  const U = ready(); U.S.rules[0].済 = true; U.put(MOKU + TODOKE(2, 14) + JURAN(3).replace('30', '40')); U.take(U.reply([rTodoke(99)])); assert.deepStrictEqual(U.ends(), ['R1 第2条 受理日+14']);
});
test('手で足した行は、書きかけの間は外さない。合っていた原文が条文から消えたら外す', function () {
  const T = app(); T.put(OLD); T.S.rules.push(Object.assign(rTodoke(14), { 手: true, 合: true }), Object.assign(rTodoke(14), { ID: 'R9', 原文: '書きかけ', 手: true, 合: false }));
  T.put(OLD); assert.strictEqual(T.ends().length, 2); T.put(NEW); assert.deepStrictEqual(Array.from(T.cur().rules, function (r) { return r.ID; }), ['R9']);
});
test('前の条文への下書きは、印があってもなくても取り込まない', function () {
  const T = app(); T.put(OLD); const old = T.reply([rTodoke(14)]); T.put(NEW); assert.throws(function () { T.take(old); }, /前の条文/); assert.throws(function () { T.take(old, T.tables()[0]); }, /前の条文/);
  assert.throws(function () { T.take(JSON.stringify({ 条件: [rTodoke(14)] })); }, /前の条文/); assert.strictEqual(T.S.rules.length, 0); assert.ok(T.waiting(T.tables()[0]));
  T.take(JSON.stringify({ 条件: [rTodoke(21)] })); assert.deepStrictEqual(T.ends(), ['R1 第2条 受理日+21']);      // 前の版の渡す文には印がない
});
test('済んだ下書きの続きを取り込んでも、先に取り込んだ行を消さない。同じ箇所は入れ替える', function () {
  const T = app(); T.put(OLD); T.take(T.reply([rTodoke(14)])); T.take(T.reply([rJuran])); assert.strictEqual(T.ends().length, 2); T.take(T.reply([rTodoke(15)])); assert.deepStrictEqual(T.ends().sort(), ['R1 第2条 受理日+15', 'R2 第3条 公告日+29']);
});
test('同じ前提が2つの依頼から来たら、両方がなくなるまで使う。人が直した前提は外さない', function () {
  const o = function (mk) { return { L: [], prem: P, notes: [], nfrom: {}, docs: run(doc('第１条　あ。')).docs, K: ['ID', '文書', '箇所', '原文'], key: '条件', at: [], mk: [mk] }; }, P = [], t = [{ 条件: [], 前提: [{ 式: 'A = B+1' }] }];
  X.mergeRows(o('m1'), t); X.mergeRows(o('m2'), t); assert.deepStrictEqual(plain(P).map(function (p) { return p.元; }), [['m1', 'm2']]);
  const w = { rules: [], nums: [], prem: P.concat([{ 式: 'C = D', 手: true }]), nprem: [], notes: [], nfrom: {}, done: {} }, n = function (mk) { return X.splitTable(w, [], mk.map(function (k) { return { mk: k, at: [], on: {} }; })).prem.length; }; assert.deepStrictEqual([n(['m2']), n(['m3'])], [2, 1]);
});
test('済んだAI確認を、もう一度全部渡せる。取り込むまで前の回答を残し、下書きは二重にせず入れ替える', function () {
  const T = ready(), S = T.S, k = T.A.Q[0].key; T.judge(); T.askAgain(); assert.ok(T.A.P.every(T.waiting)); assert.strictEqual(S.ans[k].answer, '定まる'); assert.strictEqual(T.ends().length, 2);
  T.take(T.reply([rTodoke(15)], { 前提: [{ 式: '縦覧満了日 = 公告日+30' }] }) + T.answer(1)); assert.deepStrictEqual(T.ends(), ['R1 第2条 受理日+15']); assert.deepStrictEqual(Array.from(T.cur().prem, function (p) { return p.式; }), ['縦覧満了日 = 公告日+30']); assert.strictEqual(T.cur().notes.length, 0);
  assert.strictEqual(S.ans[k].answer, '定まらない場合がある'); assert.strictEqual(S.human[k], '定まる'); assert.ok(!T.A.P.some(T.waiting)); assert.deepStrictEqual(Object.keys(S.again), []);
});
test('旧版として選ばれている文書の略称を変えても、答えと条件表を失わない', function () {
  const T = app(); T.S.docs.push({ id: '旧', title: '', text: MOKU + TODOKE(2, 10), prev: '', check: false }); T.S.docs[0].prev = '旧'; T.put(OLD); T.take(T.reply([rTodoke(14), rJuran]) + T.answer()); const was = T.q();
  T.S.docs[1].id = '旧要綱'; T.renamed(T.S.docs[1], '旧'); T.analyze(); assert.strictEqual(T.S.docs[0].prev, '旧要綱'); assert.deepStrictEqual(T.q(), was); assert.strictEqual(T.ends().length, 2); assert.ok(!T.tables().some(T.waiting));
});
test('保存して開き直しても、残した答えと、外した行・前提・注の区別が変わらない', function () {
  const T = ready(); T.judge(); const was = T.q(); T.put(NEW); T.S = T.restore(JSON.parse(JSON.stringify(T.S)), 'x'); T.touched(); T.analyze();
  const x = T.cur().out; assert.deepStrictEqual([x.rows.length, x.prem.length, x.notes.length], [2, 1, 1]); T.put(OLD); assert.deepStrictEqual(T.q(), was); assert.strictEqual(T.cur().out.rows.length, 0);
});
test('略称を変えても、答えと条件表を失わない', function () {
  const T = ready(); T.judge(); const was = T.q(), ends = T.ends(); T.S.docs[0].id = '新要綱'; T.renamed(T.S.docs[0], '要綱'); T.analyze();
  assert.deepStrictEqual(T.q(), was); assert.deepStrictEqual(T.ends(), ends); assert.strictEqual(T.cur().prem.length, 1); assert.ok(!T.tables().some(T.waiting));
});
test('すべて消すと、条文だけが残り、条文を変えても戻しても、消した答えは出ない', function () {
  const T = ready(); T.judge(); T.put(NEW); T.clearWork(T.S); T.put(OLD); assert.deepStrictEqual(T.q(), ['第2条 なし なし', '第3条 なし なし']); assert.strictEqual(T.ends().length, 0); assert.ok(T.waiting(T.tables()[0])); assert.strictEqual(T.S.docs.length, 1);
  const k = T.fresh(); Object.keys(k).forEach(function (x) { if (['docs', 'pasted'].indexOf(x) < 0) assert.deepStrictEqual(plain(T.S[x]), plain(k[x]), x); });
});
test('外したものだけを消すと、条文が戻ったときに、もう一度渡せる', function () {
  const T = ready(); T.put(NEW); T.dropOut(T.S, T.cur().out); assert.deepStrictEqual([T.S.rules.length, T.S.prem.length, T.S.notes.length], [0, 0, 0]); T.put(OLD); assert.ok(T.waiting(T.tables()[0]));
});
test('貼り直した後に、残した数と外した数を知らせる。略称がないときは、そのことを知らせる', function () {
  const T = ready(); T.S.docs[0].text = NEW; T.touched(); const m = T.reread(); assert.match(m, /質問2問（0問は前の答えのまま、2問は/); assert.match(m, /2行は前の条文/); T.S.docs[0].id = ''; T.touched(); assert.match(T.reread(), /略称/);
});

console.log('条の番号を付けて見せる');
const TWICE = '（目的）\n第１条　この要綱は、外周に電線を張る設備（以下「電気柵」という。）の設置に要する費用の補助について定める。\n（定義）\n第２条　この要綱において、次の各号に掲げる用語の意義は、当該各号に定めるところによる。\n(1)　家庭菜園　営利を目的とせず野菜を作る畑をいう。\n(2)　電気柵　電流を流して獣の侵入を防ぐ設備をいう。\n２　前項の電気柵は、新品に限る。\n（申請）\n第３条　電気柵を家庭菜園に設ける者は、申請書を提出しなければならない。\n';
test('二重の定義の指摘に、条・項・号の番号と、もう一方の条を付けて見せる', function () {
  const r = run(doc(TWICE)), f = Array.from(r.findings).filter(function (x) { return x.kind === '定義' && x.level === '要確認'; })[0];
  const B = Array.from(X.blocks(X.unitsFor(r.docs, r, f)));
  assert.deepStrictEqual(B.map(function (b) { return b.doc + ' ' + b.at + '（' + b.caption + '）'; }), ['A 第2条（定義）', 'A 第1条（目的）']);
  assert.match(B[0].text, /\n\(1\) 家庭菜園[^\n]*\n\(2\) 電気柵[^\n]*\n2　前項の電気柵/); assert.match(B[1].text, /以下「電気柵」という/);
});
test('引用の指摘に、引用先の条も付けて見せる', function () {
  const r = run(doc('第１条　目的は、あ。\n第２条　次に掲げるものとする。\n(1)　い\n(2)　う\n第３条　第２条第１項第２号に掲げるものを除く。\n')), f = Array.from(r.findings).filter(function (x) { return x.at === '第3条'; })[0];
  assert.deepStrictEqual(Array.from(X.blocks(X.unitsFor(r.docs, r, f)), function (b) { return b.at; }), ['第3条', '第2条']);
});
test('1回ずつ渡す文にも、質問に関係する条を、番号を付けて全部載せる', function () {
  const r = run(doc(TWICE)), Q = Array.from(X.buildQuestions(r.docs, r)), q = Q.filter(function (x) { return x.kind === '指摘の確認'; })[0];
  const p = Array.from(X.buildPrompts(r.docs, Q, [])).filter(function (x) { return x.ids.indexOf(q.id) >= 0; })[0];
  assert.match(p.text, /\[A 第1条\]（目的）[^\n]*以下「電気柵」という/); assert.match(p.text, /\[A 第2条\]（定義）[\s\S]*\(2\) 電気柵/);
});
test('一括出力の指摘にも、条の番号と、関係する条を書く', function () {
  const r = run(doc(TWICE)), t = X.buildReport({ name: '', at: '', ver: '', docs: [doc(TWICE)], res: r, tables: [], smt: [], off: {} });
  assert.match(t, /条文：A 第2条（定義）\n[\s\S]*A 第1条（目的）\n/);
});
test('画面を開かなくても、左の件数を計算する。作業の中身は変えない', function () {
  const T = app(); T.S.docs[0].text = OLD; T.S.pasted = { 前の欄: '貼りかけ' }; T.touched(); const was = JSON.stringify(T.S), of = function () { return plain(T.navNums().cnt); };
  assert.strictEqual(of().AI確認, ''); T.peek(); assert.strictEqual(T.A, null); assert.strictEqual(JSON.stringify(T.S), was);
  assert.strictEqual(of().AI確認, '0/3'); assert.strictEqual(of().指摘, 0);
  T.analyze(); T.take(T.answer()); assert.strictEqual(of().AI確認, '3/3');
  T.S.docs[0].text = ''; T.touched(); T.peek(); assert.strictEqual(of().AI確認, '');
});

console.log('まとめ');
const MT = '（目的）\n第１条　この要綱は、柵の購入に対する補助について定める。\n（対象）\n第２条　補助の対象は、交付決定の後に購入し、第９条の指導を受けた柵に限る。\n（購入する資材）\n第３条　資材は、次に掲げるものとする。\n(1)　電線\n(2)　回路\n（期間の適正化）\n第４条　申請者は、受理日から14日以内に市長に届け出なければならない。\n';
/** 言葉の問には2か所の疑い、【順番】には問題あり、ほかは問題なしと答えた作業 */
const mt = function (t) {
  const T = app(); T.put(t || MT); T.take(JSON.stringify(T.A.Q.map(function (q) {
    const w = q.kind === '言葉の確認', j = /^【順番】/.test(q.ask) && q.at === '第2条';
    return { id: q.id, answer: w || j ? '問題あり' : q.options.filter(function (o) { return !/^問題あり/.test(o); })[0], quote: w ? '（購入する資材）' : q.units[0].u.para.text.slice(0, 12), reason: w ? '第3条第2号の「回路」は「回路計」の誤りの疑い。第4条の見出し「適正化」は「適正」の誤りの疑い。' : j ? '購入前には指導を受けられない。' : '' };
  })));
  T.list = function () { return Array.from(T.matome()); }; T.of = function (re) { return T.list().filter(function (x) { return re.test(x.head); })[0]; }; T.word = function () { return T.A.Q.filter(function (q) { return q.kind === '言葉の確認'; })[0]; };
  return T;
};
const judged = function (T) { return T.list().map(function (x) { return x.art + ' ' + x.lv + ' ' + x.src + ' ' + (T.verdictOf(x) || 'まだ'); }); };
test('機械の指摘、AIの答えを、条ごとに1つの一覧に集める。言葉の疑いは、書いてある条に分ける', function () {
  const T = mt(), L = judged(T); assert.ok(L.indexOf('第2条 誤り 引用先なし まだ') >= 0, L.join()); assert.ok(L.indexOf('第2条 AIの疑い 順番 まだ') >= 0);
  assert.deepStrictEqual(T.list().filter(function (x) { return x.src === '言葉'; }).map(function (x) { return x.art + x.cap + '：' + x.head; }), ['第3条購入する資材：第3条第2号の「回路」は「回路計」の誤りの疑い。', '第4条期間の適正化：第4条の見出し「適正化」は「適正」の誤りの疑い。']);
  assert.strictEqual(T.navNums().cnt.まとめ, '残り' + L.length);
});
test('1つの文に続けて書かれた、いくつかの条の言葉の疑いも分ける。条の番号がなければ、聞いた箇所に置く', function () {
  const f = function (s) { return Array.from(X.wordParts(s, '第1条'), function (x) { return x.at + '：' + x.text; }); };
  assert.deepStrictEqual(f('7条見出し「廃止」は「停止」、第９条第１項「出張」は「主張」、同条第5項「延べる」は「述べる」の誤り。'), ['第7条：7条見出し「廃止」は「停止」', '第9条：第9条第1項「出張」は「主張」、同条第5項「延べる」は「述べる」の誤り。']);
  assert.deepStrictEqual(f('「柵上」は「柵状」の疑い'), ['第1条：「柵上」は「柵状」の疑い']); assert.deepStrictEqual(f('第2条、第3条の「柵」は「棚」の疑い。'), ['第2条：第2条、第3条の「柵」は「棚」の疑い。']);
});
test('まとめで決めると「人の判断」にも入る。保留は入れない。逆に、人の判断を変えるとまとめも変わる', function () {
  const T = mt(), x = T.of(/購入前には/), h = function () { return T.S.human[x.q.key] || ''; };
  T.decide(x, '直す'); assert.strictEqual(h(), '問題あり'); assert.ok(!T.todo().some(function (y) { return y.q === x.q; }));
  T.decide(x, '直さない'); assert.strictEqual(h(), '問題なし'); assert.strictEqual(T.verdictOf(T.of(/購入前には/)), '直さない');
  T.decide(x, '保留'); assert.strictEqual(h(), ''); assert.strictEqual(T.verdictOf(x), '保留'); assert.ok(T.todo().some(function (y) { return y.q === x.q; }));
  T.setHuman(x.q, '問題あり'); assert.strictEqual(T.verdictOf(x), '直す'); T.setHuman(x.q, ''); assert.strictEqual(T.verdictOf(x), '');
  T.memo(x, '改める'); T.decide(x, '直す'); T.decide(x, ''); assert.strictEqual(h(), ''); assert.strictEqual(T.memoOf(x), '改める');
});
test('言葉の問は、疑いを全部決めたときに、元の質問も判断済みにする', function () {
  const T = mt(), a = T.of(/回路計/), b = T.of(/適正化/), h = function () { return T.S.human[T.word().key] || ''; };
  T.decide(a, '直さない'); assert.strictEqual(h(), ''); T.decide(b, '直す'); assert.strictEqual(h(), '問題あり'); assert.strictEqual(T.verdictOf(a), '直さない');
  T.decide(b, '直さない'); assert.strictEqual(h(), '問題なし'); T.decide(b, '保留'); assert.strictEqual(h(), ''); assert.strictEqual(T.verdictOf(a), '直さない');
  T.setHuman(T.word(), '問題あり'); assert.deepStrictEqual([a, b].map(T.verdictOf), ['直す', '直す']); T.decide(a, '直さない'); assert.strictEqual(T.verdictOf(b), '直す'); assert.strictEqual(h(), '問題あり');
});
test('直すと決めた指摘が、条文を直して出なくなったら、メモと一緒に残す。条がずれただけなら決めたまま', function () {
  const T = mt(), x = T.of(/第9条/), y = T.of(/購入前には/), g = function () { return Array.from(T.gone(), function (e) { return e.art + ' ' + e.src + ' ' + e.memo + ' ' + e.now; }).sort(); };
  T.decide(x, '直す'); T.memo(x, '４条に'); T.decide(y, '直す'); assert.deepStrictEqual(g(), []);
  T.put('（定義）\n第１条　用語は、規則の例による。\n' + MT.replace(/第([１-４])条　/g, function (m, d) { return '第' + String.fromCharCode(d.charCodeAt(0) + 1) + '条　'; })); assert.strictEqual(T.verdictOf(T.of(/第9条/)), '直す'); assert.strictEqual(T.of(/第9条/).art, '第3条'); assert.deepStrictEqual(g(), []);
  T.put(MT.replace('第９条の指導', '第４条の指導')); assert.deepStrictEqual(g(), ['第3条 引用先なし ４条に 指摘が出なくなりました', '第3条 順番  AIにまだ聞き直していません']);
});
later.push(['矛盾検査の結果も、関係する条に入る。検査し直す前は、直したかどうかを決めつけない', async function () {
  const T = app(); T.put(OLD); T.take(T.reply([rTodoke(14), Object.assign({}, rTodoke(14), { ID: 'R3', 行為: '取下げ', 終了: '別に定める日' })]) + T.answer()); await T.inspect();
  const x = Array.from(T.matome()).filter(function (y) { return y.k === '矛盾'; })[0]; assert.ok(x, '矛盾がない'); assert.strictEqual(x.art, '第2条'); assert.strictEqual(x.lv, '矛盾のおそれ');
  T.decide(x, '直す'); assert.strictEqual(T.verdictOf(x), '直す'); T.put(NEW); assert.deepStrictEqual(Array.from(T.gone(), function (e) { return e.now; }), ['矛盾検査をもう一度すると分かります']);
}]);
/** 矛盾検査を済ませた作業。日付のほか、金額の行と、読めない行も入れる */
const tested = async function () {
  const T = app(); T.put(OLD); T.take(T.reply([rTodoke(14), Object.assign({}, rTodoke(14), { ID: 'R3', 行為: '取下げ', 終了: '別に定める日' }), Object.assign({}, rTodoke(14), { ID: 'R4', 終了: '受理日++' })]) + T.answer());
  T.S.nums.push({ ID: 'N1', 文書: '要綱', 箇所: '第2条', 項目: '補助額', 単位: '円', 区分: '算定', 条件: '', 式: '購入額 - 14', 原文: '受理日から14日以内', 手: true }); await T.inspect(); return T;
};
const seen = function (T) { return !T.V ? null : JSON.stringify([T.sheets().filter(function (t) { return /矛盾検査|調べ方の注|まとめ/.test(t.name); }), T.V.rows.map(function (r) { return [r.level, r.kind, r.ids, r.msg, r.ex, r.fix || [], r.m || null, (r.rules || []).map(function (x) { return x.id; })]; }), T.V.smt, T.V.checked, T.V.skipped, T.V.R.length]); };
const reopen = function (T, edit) { const j = JSON.parse(JSON.stringify(T.S)); if (edit) edit(j); T.S = T.restore(j, ''); T.touched(); T.analyze(); };
later.push(['矛盾検査の結果は、保存して開き直しても、検査したときのまま残る', async function () {
  const T = await tested(), was = seen(T); assert.ok(T.V.rows.some(function (r) { return r.m; }) && T.V.rows.some(function (r) { return r.num; }) && T.V.rows.some(function (r) { return r.level === '表の直し'; }), was);
  reopen(T); assert.strictEqual(seen(T), was); T.take(T.answer(1)); T.touched(); T.analyze(); assert.ok(T.V, 'AIの答えを取り込んでも残る');
}]);
later.push(['条件表や前提、条文が変わると矛盾検査の結果を出さず、元に戻すと戻る。確認の印だけなら消さない', async function () {
  const T = await tested(), was = seen(T), again = function () { T.touched(); T.analyze(); return T.V; };
  T.S.rules[0].終了 = '受理日+13'; assert.ok(!again()); T.S.rules[0].終了 = '受理日+14'; assert.ok(again()); assert.strictEqual(seen(T), was);
  T.S.prem.push({ 式: '受理日 <= 別に定める日', 手: true }); assert.ok(!again()); T.S.prem.pop(); assert.ok(again());
  T.put(NEW); assert.ok(!T.V); T.put(OLD); assert.strictEqual(seen(T), was); T.S.rules[1].済 = true; assert.ok(again());
  T.clearWork(T.S); assert.ok(!again());
}]);
later.push(['結果の記録がない前の保存や、壊れた記録でも開ける。別の版で検査した結果は、その版を残す', async function () {
  const T = await tested(); T.S.chk.ver = '前の版'; reopen(T); assert.strictEqual(T.V.ver, '前の版');
  reopen(T, function (j) { j.chk.rows[0].i = 999; }); assert.ok(!T.V);
  const U = await tested(); reopen(U, function (j) { j.chk = 'x'; }); assert.ok(!U.V); const W = await tested(); reopen(W, function (j) { delete j.chk; }); assert.ok(!W.V);
}]);
test('条番号・言葉・メモで探し、文書・種類・判断で絞り込む', function () {
  const T = mt(), n = function (o) { return Array.from(T.sift(T.matome(), Object.assign({ t: '', doc: '', lv: '', v: '' }, o)), function (x) { return x.src; }); }; T.memo(T.of(/回路計/), '原本を見る'); T.decide(T.of(/回路計/), '直す');
  assert.strictEqual(n({}).length, T.matome().length); assert.deepStrictEqual(n({ t: '第４条　適正' }), ['言葉']); assert.deepStrictEqual(n({ t: '原本' }), ['言葉']); assert.deepStrictEqual(n({ t: 'ない言葉' }), []);
  assert.deepStrictEqual(n({ lv: '誤り' }), ['引用先なし']); assert.deepStrictEqual(n({ v: '直す' }), ['言葉']); assert.strictEqual(n({ v: 'まだ決めていない' }).length, T.matome().length - 1); assert.deepStrictEqual(n({ doc: 'ない文書' }), []);
});
test('ほかのAIに頼む文は、「条文だけ」には指摘を入れず、「指摘と条文」には指摘と本文だけを入れる', function () {
  const src = [doc('第１条　あ。\n第２条　第９条による。'), doc('第１条　う。', { id: 'B', title: '乙', check: false })], o = { ver: 'v', name: '', at: '', docs: src, res: X.totsugo(src), tables: [{ name: '引用一覧', rows: [['箇所'], ['表の中身']] }], smt: ['(assert true)'] };
  const a = X.buildReview(o, false), b = X.buildReview(o, true);
  [a, b].forEach(function (t) { assert.ok(t.indexOf('第２条　第９条による。') > 0 && t.indexOf('・A（甲市補助金交付要綱）：審査する') > 0 && t.indexOf('・B（乙）：参照だけ') > 0); assert.ok(t.indexOf('表の中身') < 0 && t.indexOf('(assert') < 0 && t.indexOf('## 読み取り') < 0); });
  assert.ok(a.indexOf('引用先なし') < 0 && a.indexOf('機械の指摘') < 0); assert.ok(b.indexOf('引用先なし') > 0 && b.indexOf('機械の指摘の扱い') > 0);
});
test('項が1つの条の「第1項」は、条の取り違えの疑いも知らせる', function () {
  const f = run(doc('第１条　あ。\n第２条　第１条第１項による。')).findings; assert.strictEqual(f.length, 1); assert.ok(f[0].kind === '項番号' && /引用先の条が違います/.test(f[0].reason));
});
test('略称を変えても、全部保存して開き直しても、まとめの判断とメモが残る。一括出力にも入る', function () {
  const T = mt(); [/第9条/, /回路計/, /適正化/, /購入前には/].forEach(function (re) { T.decide(T.of(re), '直す'); T.memo(T.of(re), 'メモ' + re.source); }); const was = judged(T);
  const d = T.S.docs[0]; d.id = '新要綱'; T.renamed(d, '要綱'); T.analyze(); assert.deepStrictEqual(judged(T), was); assert.deepStrictEqual(Array.from(T.gone()), []); assert.strictEqual(T.memoOf(T.of(/回路計/)), 'メモ回路計');
  T.S = T.restore(JSON.parse(JSON.stringify(T.S)), ''); T.touched(); T.analyze(); assert.deepStrictEqual(judged(T), was);
  const t = T.sheets().filter(function (x) { return x.name === 'まとめ'; })[0]; assert.ok(t.rows.some(function (r) { return r.indexOf('メモ回路計') >= 0 && r.indexOf('直す') >= 0; }));
  const old = JSON.parse(JSON.stringify(T.S)); delete old.fix; assert.deepStrictEqual(plain(T.restore(old, '').fix), {});
});

test('2か所で定義した語は、両方の文を並べ、もう一方の条にも知らせを出す。判断するのは1件だけ', function () {
  const T = mt('（目的）\n第１条　この要綱は、市民が購入する家庭用の柵（以下「防護柵」という。）の補助について定める。防護柵は市が確かめる。\n（定義）\n第２条　この要綱における用語の意義は、次のとおりとする。\n(1)　防護柵　電線を張った設備をいう。\n（補助）\n第３条　防護柵の購入費を補助する。\n');
  const L = T.list().filter(function (x) { return x.src === '定義' && /2か所/.test(x.head); }); assert.strictEqual(L.length, 1); const x = L[0]; assert.strictEqual(x.at, '第2条第1号');
  assert.deepStrictEqual(Array.from(x.pair, function (p) { return p.at + '：' + p.text; }), ['第1条：この要綱は、市民が購入する家庭用の柵（以下「防護柵」という。）の補助について定める。', '第2条第1号：防護柵　電線を張った設備をいう。']);
  assert.deepStrictEqual(Array.from(x.also, function (p) { return p.art + p.cap; }), ['第1条目的']);
  assert.strictEqual(T.sift(T.list(), { t: '家庭用の柵', doc: '', lv: '要確認', v: '' }).length, 1, '一方の文の言葉でも探せる');
  const row = T.sheets().filter(function (t) { return t.name === 'まとめ'; })[0].rows.filter(function (r) { return r[4] === '定義' && /2か所/.test(r[5]); })[0]; assert.ok(/第1条：この要綱は.*第2条第1号：防護柵/.test(row[6]), row[6]);
});
test('ほかの条への知らせだけの条も、条の順に並べる', function () {
  const g = function (doc, art, no) { return { doc: doc, art: art, no: no }; };
  assert.deepStrictEqual(Array.from(X.inOrder([g('乙', '第1条', 0), g('甲', '第2条', 3), g('甲', '第1条', 0), g('甲', '全体', -1)], ['甲', '乙']), function (x) { return x.doc + x.art; }), ['甲全体', '甲第1条', '甲第2条', '乙第1条']);
});
console.log('条件表の式を直す');
const KI = '第８条　申請者は、交付決定の内容に不服があるときは、通知を受領した日から起算して７日を経過する日までに、申請の取下げをすることができる。\n';
const rKi = function (o) { return Object.assign({ ID: 'R5', 文書: 'A', 箇所: '第8条', 主体: '申請者', 行為: '取下げ', 対象: '', 区分: '権限', 条件: '不服あり', 開始: '通知受領日', 終了: '通知受領日+6', 覆う規定: '', 原文: '通知を受領した日から起算して7日を経過する日までに' }, o); };
const errs = function (L) { return Array.from(L, function (e) { return Array.from(e.k).join('・') + '：' + e.t; }); }, mend = function (s, fn) { return Array.from(X.mends(s, fn || X.parseCond), function (m) { return m.v; }); };
test('行の誤りが、どの欄のものかを示す', function () {
  const d = run(doc(KI)).docs, e = function (o) { return errs(X.ruleErrors(rKi(o), d)); };
  assert.deepStrictEqual(e({}), []);
  assert.match(e({ 条件: '修正または条件付きの決定 かつ 不服あり' }).join(), /^条件：式の誤り: 「または」の前後/);
  assert.match(e({ 終了: '通知受領日+' }).join(), /^終了：式の誤り/);
  assert.deepStrictEqual(e({ 開始: '', 終了: '' }), ['開始・終了：開始も終了も空']);
  assert.match(e({ 文書: 'B' }).join(), /^文書：/); assert.match(e({ 原文: '通知を受けた日から起算して10日以内に' }).join(), /^箇所・原文：原文がその箇所にない/);
  assert.strictEqual(e({ 条件: 'あかつい', 開始: 'うまたは' }).length, 2);
});
test('金額の行の誤りも、どの欄のものかを示す', function () {
  const d = run(doc('第２条　補助額は、設置費の２分の１とする。\n')).docs, r = { ID: 'N1', 文書: 'A', 箇所: '第2条', 項目: '', 単位: '円', 区分: '算定', 条件: '', 式: '設置費の2分の1', 原文: '設置費の2分の1とする' };
  assert.deepStrictEqual(errs(X.numErrors(r, d, {})).map(function (x) { return x.split('：')[0]; }), ['項目', '式']);
});
test('「または」がつながった条件は、2つの条件と1つの名前の、両方の候補を出す。意味のまとまりは変えない', function () {
  assert.deepStrictEqual(mend('修正または条件付きの決定 かつ 不服あり かつ 市長特認期日 でない'), ['(修正 または 条件付きの決定) かつ 不服あり かつ 市長特認期日 でない', '修正又は条件付きの決定 かつ 不服あり かつ 市長特認期日 でない']);
  assert.deepStrictEqual(mend('中止または廃止'), ['中止 または 廃止', '中止又は廃止']);
  assert.deepStrictEqual(mend('調査ありかつ廃止 かつ 届出あり'), ['調査あり かつ 廃止 かつ 届出あり']);
});
test('つながった条件の後に「でない」があるときは、どちらにかかる読み方も候補にする', function () {
  assert.deepStrictEqual(mend('調査ありかつ廃止でない'), ['(調査あり かつ 廃止) でない', '調査あり かつ 廃止 でない']);
});
test('割合と、閉じ忘れた括弧の候補を出す。日付に「または」は使えないので、名前だけを候補にする', function () {
  const num = function (s) { return X.nparser(s, {}).num(); };
  assert.deepStrictEqual(mend('設置費の2分の1', num), ['設置費 * 1/2']); assert.deepStrictEqual(mend('小さい方(設置費の3割, 40000', num), ['小さい方(設置費 * 3/10, 40000)']); assert.deepStrictEqual(mend('設置費の80%', num), ['設置費 * 80/100']);
  assert.deepStrictEqual(mend('(中止 または 廃止'), ['(中止 または 廃止)']); assert.deepStrictEqual(mend('修正または変更の通知日+6', X.parseDate), ['修正又は変更の通知日+6']);
});
test('上限・下限に比較の式を書いた行は、何が違うかを言葉で示し、数だけの候補を出す', function () {
  const d = run(doc('第２条　審議会の委員は、15人以内とする。\n')).docs, r = function (o) { return Object.assign({ ID: 'N1', 文書: 'A', 箇所: '第2条', 項目: '審議会の委員数', 単位: '人', 区分: '上限', 条件: '', 式: '委員数 <= 15', 原文: '審議会の委員は、15人以内とする' }, o); };
  const e = function (o) { return errs(X.numErrors(r(o), d, {})).join(); }, m = function (o) { const x = r(o); return mend(x.式, X.numReads(x, {}).式); };
  assert.strictEqual(e({}), '式：式の誤り: 区分が「上限」のときは、比べる記号「<=」を書かず、数か計算の式だけにします（委員数 <= 15）。範囲を定める規定なら、区分を「基準」にしてください');
  assert.deepStrictEqual([m({}), m({ 式: '15 >= 委員数' }), m({ 区分: '下限', 式: '委員数 ≧ 3' }), m({ 式: '補助額 <= 設置費の2分の1' }), m({ 区分: '算定', 式: '補助額 = 設置費 * 1/2' })], [['15'], ['15'], ['3'], ['設置費 * 1/2'], ['設置費 * 1/2']]);
  assert.deepStrictEqual([m({ 式: '委員数 < 15' }), m({ 式: '委員数 >= 15' }), m({ 式: '3 <= 委員数 <= 15' }), m({ 式: '委員数 <= 15 かつ 会長あり' })], [[], [], [], []]);      // 向きや境目が区分と合わないときは、数だけにすると意味が変わる
  assert.match(e({ 区分: '基準', 式: '15' }), /区分が「基準」のときは、比べる記号のある式にします（例: 容量 >= 200）/); assert.strictEqual(e({ 区分: '基準' }), ''); assert.strictEqual(e({ 式: '15' }), ''); ['対象事業', '対象事業 かつ 許可済み', '届出済み でない', '(甲 または 乙)'].forEach(function (x) { assert.strictEqual(e({ 区分: '基準', 式: x }), '', x); });          // 比べる記号のない条件も、基準に書ける
  assert.match(e({ 式: '15 20' }), /余分な「20」があります（15 20）/); assert.match(e({ 式: '設置費 設備費' }), /余分な「設備費」/);
});
test('条件表の検索は、全部の言葉を含む行だけを残す。数字は途中で切らない', function () {
  const h = function (q) { return X.hasWords('R1\n要綱\n第4条\n委員数 <= 15\n要修正：式が空', q); };
  assert.deepStrictEqual(['', 'r1', '第４条　委員', '委員数<=15', '要修正', '<= 15', 'R', '第'].map(h), [true, true, true, true, true, true, true, true]);
  assert.deepStrictEqual(['委員 廃止', '1 条文', '5', 'R15'].map(h), [false, false, false, false]); assert.strictEqual(X.hasWords('第46条', '第4'), false); assert.strictEqual(X.hasWords('a(b', '(b'), true);
});
test('「別の物」と決めた名前の組は、直すところに出さない', function () {
  const T = ready(), D = T.A.res.docs, r = function (o) { return Object.assign(rTodoke(14), o); }, R = [r({ 開始: '縦覧満了日', 終了: '縦覧満了日+14' }), r({ ID: 'R2', 開始: '縦覧期間満了日', 終了: '縦覧期間満了日+14' })];
  const near = function (apart) { const x = X.tableFixes(D, R, [], [], [], apart); return [Array.from(x.near), Array.from(x.rows).filter(function (y) { return y.kind === '名前のゆれ'; }).length]; };
  assert.deepStrictEqual(near(), [['縦覧満了日 / 縦覧期間満了日'], 1]); assert.deepStrictEqual(near({ '縦覧満了日 / 縦覧期間満了日': 1 }), [[], 0]);
  assert.deepStrictEqual(Object.keys(T.restore({ docs: [] }, '').apart), []); T.S.apart = { a: 1 }; T.clearWork(T.S); assert.deepStrictEqual(Object.keys(T.S.apart), []);
});
test('読める式と、直し方の分からない式には、候補を出さない', function () {
  assert.deepStrictEqual(mend('中止 または 廃止'), []); assert.deepStrictEqual(mend('かつ 廃止'), []); assert.deepStrictEqual(mend(''), []);
});
test('式が読めない行は、確認済みと書き出さない', function () {
  const T = ready(), last = function () { const t = T.sheets().filter(function (x) { return x.name === '条件表'; })[0].rows[1]; return t[t.length - 1]; };
  T.S.rules[0].済 = true; assert.strictEqual(last(), '確認済'); T.S.rules[0].条件 = '中止または廃止'; assert.strictEqual(last(), '');
});

(async function () {
  for (const t of later) { n++; try { await t[1](); console.log('  ok  ' + t[0]); } catch (e) { ng++; console.log('  NG  ' + t[0] + '\n      ' + String(e.message).split('\n').join('\n      ')); } }
  console.log('\n' + n + '件中 ' + (n - ng) + '件成功' + (ng ? '、' + ng + '件失敗' : '')); process.exit(ng ? 1 : 0);
})();
