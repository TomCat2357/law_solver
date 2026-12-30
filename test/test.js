// 判定部分の試験。実行: node test/test.js
// index.html の「画面」より前（判定ロジック）だけを取り出して動かす。追加のインストールは要らない。
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const all = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8').match(/<script>([\s\S]*)<\/script>/)[1];
new vm.Script(all); new vm.Script(fs.readFileSync(path.join(__dirname, '..', 'code.gs'), 'utf8'));          // 画面とサーバーも、文法の誤りだけは調べる
const src = all.split('// ═════════ 画面 ═════════')[0];
const box = vm.createContext({});
vm.runInContext(src.replace('"use strict";', '') + '\n;globalThis.X = { norm, parseDoc, totsugo, numbers, parseCond, parseDate, nparser, solve, buildModel, buildNumModel, buildQuestions, buildPrompts, buildNumPrompts, buildBatch, readAnswers, verifyAnswer, verifyRule, verifyNum, consts, probe, nearNames, buildReport: typeof buildReport === "undefined" ? null : buildReport, SAMPLE, SAMPLE2 };', box);
const X = box.X;

const doc = function (text, o) { return Object.assign({ id: 'A', title: '甲市補助金交付要綱', text: text, prev: '', check: true }, o); };
const run = function () { return X.totsugo([].slice.call(arguments)); };
const line = function (f) { return [f.level, f.doc, f.at, f.kind, f.target].join(' / '); };
const found = function (r) { return Array.from(r.findings, line); };
/** 指摘が、ちょうどこの一覧と同じであること */
const only = function (r, list) { assert.deepStrictEqual(found(r).sort(), list.slice().sort()); };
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
test('章の見出しが前の条に混ざらない', function () { assert.strictEqual(X.parseDoc(doc('第１条　あ。\n第２章　雑則\n第２条　い。')).units[0].para.text, 'あ。'); });
test('まとめて削除された条を欠番にしない', function () {
  only(run(doc('第１条　あ。\n第２条から第４条まで　削除\n第５条　第１条による。')), []);
  only(run(doc('第１条　あ。\n第２条及び第３条　削除\n第４条　第３条による。')), ['誤り / A / 第4条 / 引用先なし / 第3条']);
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
  only(r, ['誤り / A / 第1条 / 文書名 / 架空市雨水タンク設置補助交付要綱']);
});
test('様式・別表の枝番と、別表の中の項を区別する', function () {
  only(run(doc('第１条　様式第１号及び様式第１号の２並びに別表第１の２の項による。\n別表第１（第１条関係）\nあ\n様式第１号（第１条関係）\n様式第１号の２（第１条関係）')), []);
});

console.log('数値');
const nums = function (s) { return Array.from(X.numbers(X.norm(s)), function (x) { return x.v + x.u + x.c; }); };
test('全角のカンマと小数点を読む', function () { assert.deepStrictEqual(nums('１０，０００円以下とし、１．５倍とする。'), ['10000円以下', '1.5倍']); });
test('漢数字の数量を読み、「第3回」は読まない', function () { assert.deepStrictEqual(nums('第３回及び第三回は、三十日以内、二分の一、十八歳以上とする。'), ['30日以内', '0.5割合', '18歳以上']); });
test('別の物の寸法を、区分の重なりとしない', function () { only(run(doc('第１条　次に掲げるもの\n(1)　高さが10メートル以下のもの\n(2)　幅が３メートル以上のもの')), []); });
test('区分の抜けを見つける', function () { assert.deepStrictEqual(found(run(doc('第１条　次の区分による。\n(1)　設置費が５万円未満の場合\n(2)　設置費が５万円を超える場合'))), ['誤り / A / 第1条第1号 / 区分の抜け / 「5万円未満」と「5万円を超える」']); });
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
test('名前のゆれを見つける', function () { assert.deepStrictEqual(Array.from(X.nearNames(['縦覧満了日', '縦覧期間満了日', '公告日'])), ['縦覧満了日 / 縦覧期間満了日']); });

console.log('AIへの質問');
test('条文が変わると、質問の番号も変わる（古い回答を別の質問に結びつけない）', function () {
  const ids = function (t) { const r = run(doc(t)); return Array.from(X.buildQuestions(r.docs, r), function (q) { return q.id; }); };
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
test('1回に渡す量を決めると、入る分だけを渡す。残りは次に渡せる', function () {
  const o = ask(); let left = o.Q, n = 0; while (left.length) { const b = X.buildBatch(o.r.docs, [], left, 10); assert.strictEqual(b.qs, 1); left = left.slice(b.qs); n++; } assert.strictEqual(n, o.Q.length);
  assert.ok(X.buildBatch(o.r.docs, [], o.Q, 1e6).qs === o.Q.length);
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

console.log('一括出力');
test('指摘・読み取り・引用・本文を、1つの文にまとめる', function () {
  const src = [doc('（趣旨）\n第１条　あ。\n第２条　次のとおり。\n(1)　い\n第３条　前項による。第９条による。')], r = X.totsugo(src);
  const o = { ver: 'v1', name: '試し', at: '2026-01-02 03:04', docs: src, res: r, tables: [{ name: '引用一覧', rows: [['箇所', '引用'], ['第3条', 'あ\tい\nう']] }], smt: ['(assert true)'] }, t = X.buildReport(o);
  ['試し', 'v1', '2026-01-02 03:04', '誤り 2件', '[誤り] A 第3条 ／ 引用先なし ／ 第9条', '第2条\t1\t1\t', '第3条\tあ い う', '(assert true)', '第１条　あ。'].forEach(function (w) { assert.ok(t.indexOf(w) >= 0, 'ない: ' + w + '\n' + t); });
  const u = X.buildReport(Object.assign({}, o, { off: { 条文の本文: true, 引用一覧: true } })); assert.ok(u.indexOf('第１条　あ。') < 0 && u.indexOf('あ い う') < 0 && u.indexOf('第9条') > 0);
});

console.log('見本');
test('見本（期間）の指摘と矛盾', function () {
  const S = X.SAMPLE, r = X.totsugo(S.docs);
  assert.ok(found(r).indexOf('要確認 / 新要綱 / 第1条 / 定義の変更 / 「図書等」') >= 0);
  assert.deepStrictEqual(Array.from(S.rules, function (x) { return X.verifyRule(x, r.docs); }), ['OK', 'OK', 'OK', 'OK']);
  assert.deepStrictEqual(kinds(S.rules, S.prem), ['終わりなし R1', '終わりなし R2', '期間の空白 R4 ← R2,R3']);
});
test('見本（金額）の指摘と矛盾', function () {
  const S = X.SAMPLE2, r = X.totsugo(S.docs), N = X.buildNumModel(S.nums, S.nprem || []);
  assert.strictEqual(r.findings.length, 7);
  assert.deepStrictEqual(Array.from(S.nums, function (x) { return X.verifyNum(x, r.docs, {}); }), Array.from(S.nums, function () { return 'OK'; }));
  assert.deepStrictEqual(Array.from(N.jobs).filter(function (j) { return !j.ok && X.probe(j.f, N.units); }).map(function (j) { return j.kind + ' ' + j.ids; }),
    ['額の逆転 N1 と N2', '上限を超える N2 と N4', '上限を超える N3 と N4', '区分の空白 N1 と N2 と N3', '基準の食い違い N5 と N6']);
});
console.log('\n' + n + '件中 ' + (n - ng) + '件成功' + (ng ? '、' + ng + '件失敗' : '')); process.exit(ng ? 1 : 0);
