// tools/deploy.js の試験。偽の clasp に置き換えて、何を・どの順で送るかを確かめる（Google には接続しない）
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert'), { spawnSync } = require('child_process');
const SRC = path.join(__dirname, '..'), S = 'S'.repeat(30), D = 'D'.repeat(30), EDIT = 'https://script.google.com/home/projects/' + S + '/edit', EXEC = 'https://script.google.com/macros/s/' + D + '/exec';
const FAKE = `const fs=require('fs'),path=require('path'),R=${'process.env.FAKE'},a=process.argv.slice(2),st=JSON.parse(fs.readFileSync(R+'/state.json'));
fs.appendFileSync(R+'/log',a.join(' ')+'\\n');if(st.fail===a[0]){console.error(st.msg||'error');process.exit(1)}
if(a[0]==='pull')for(const k in st.files)fs.writeFileSync(k,st.files[k]);if(a[0]==='list-deployments')console.log('- '+st.dep+' @3');
if(a[0]==='push')fs.writeFileSync(R+'/pushed.json',JSON.stringify({m:JSON.parse(fs.readFileSync('appsscript.json')),c:JSON.parse(fs.readFileSync('.clasp.json'))}));`;
let n = 0, ng = 0;
function test(name, state, fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reiki-test-')), W = path.join(dir, 'repo'), C = path.join(W, 'node_modules/@google/clasp');
  ['tools', 'test', 'node_modules/@google/clasp'].forEach(function (x) { fs.mkdirSync(path.join(W, x), { recursive: true }); });
  ['code.gs', 'index.html', 'tools/deploy.js'].forEach(function (f) { fs.copyFileSync(path.join(SRC, f), path.join(W, f)); });
  fs.writeFileSync(path.join(W, 'test/test.js'), state.badTest ? 'process.exit(1)' : "console.log('全件成功')"); fs.writeFileSync(path.join(C, 'package.json'), '{"bin":{"clasp":"fake.js"}}'); fs.writeFileSync(path.join(C, 'fake.js'), FAKE);
  fs.writeFileSync(path.join(dir, 'state.json'), JSON.stringify(Object.assign({ dep: D, files: { 'コード.gs': '//旧', 'index.html': '旧', 'appsscript.json': '{"timeZone":"Asia/Tokyo","webapp":{"executeAs":"USER_ACCESSING","access":"DOMAIN"}}' } }, state)));
  const run = function () { const r = spawnSync(process.execPath, [path.join(W, 'tools/deploy.js')].concat([].slice.call(arguments)), { encoding: 'utf8', env: Object.assign({}, process.env, { FAKE: dir }) }); return { code: r.status, out: r.stdout + r.stderr }; };
  const log = function () { try { return fs.readFileSync(path.join(dir, 'log'), 'utf8').trim().split('\n').map(function (l) { return l.split(' ')[0]; }); } catch (e) { return []; } };
  n++; try { fn({ run: run, log: log, W: W, pushed: function () { return JSON.parse(fs.readFileSync(path.join(dir, 'pushed.json'), 'utf8')); } }); console.log('  ok  ' + name); } catch (e) { ng++; console.log('  NG  ' + name + '\n      ' + e.message); }
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log('clasp での反映');
test('設定してから反映すると、公開の設定を保ち、同じデプロイを更新する', {}, function (t) {
  let r = t.run('setup', EDIT, EXEC); assert.strictEqual(r.code, 0, r.out); assert.deepStrictEqual(t.log(), ['pull', 'list-deployments']);
  r = t.run(); assert.strictEqual(r.code, 0, r.out); assert.deepStrictEqual(t.log().slice(2), ['pull', 'push', 'update-deployment']);
  assert.strictEqual(t.pushed().m.webapp.access, 'DOMAIN'); assert.strictEqual(t.pushed().c.scriptId, S); assert.ok(r.out.indexOf(EXEC) > 0 && /組織内の全員/.test(r.out)); assert.strictEqual(fs.readFileSync(path.join(t.W, '.clasp-backup/index.html'), 'utf8'), '旧');
});
test('設定の前・URLの誤り・別のプロジェクトのURLでは、何も送らない', {}, function (t) {
  assert.ok(/npm run setup/.test(t.run().out)); assert.strictEqual(t.run('setup', EDIT).code, 1); assert.ok(/\/exec/.test(t.run('setup', EDIT, EXEC.replace('exec', 'dev')).out)); assert.deepStrictEqual(t.log(), []);
  assert.ok(/組合せ/.test(t.run('setup', EDIT, EXEC.replace(D, 'E'.repeat(30))).out)); assert.ok(!fs.existsSync(path.join(t.W, '.clasp.json')));
});
const conf = function (t) { fs.writeFileSync(path.join(t.W, '.clasp.json'), JSON.stringify({ scriptId: S, deploymentId: D })); };
test('テストに失敗したら反映しない', { badTest: true }, function (t) { conf(t); assert.strictEqual(t.run().code, 1); assert.deepStrictEqual(t.log(), []); });
test('Apps Script にだけあるファイルを、黙って消さない', { files: { 'code.gs': '', 'メモ.gs': '', 'appsscript.json': '{}' } }, function (t) { conf(t); const r = t.run(); assert.strictEqual(r.code, 1); assert.ok(/メモ\.gs/.test(r.out)); assert.deepStrictEqual(t.log(), ['pull']); });
test('公開の設定がなければ、一番狭い範囲にして知らせる', { files: { 'Code.gs': '', 'index.html': '', 'appsscript.json': '{}' } }, function (t) { conf(t); const r = t.run(); assert.strictEqual(r.code, 0, r.out); assert.strictEqual(t.pushed().m.webapp.access, 'MYSELF'); assert.ok(/一番狭い範囲/.test(r.out)); });
test('ログインしていないとき・送信に失敗したときに、状態を知らせて止まる', { fail: 'push', msg: 'No credentials found.' }, function (t) { conf(t); const r = t.run(); assert.strictEqual(r.code, 1); assert.ok(/前の版のまま/.test(r.out) && /npm run login/.test(r.out)); assert.deepStrictEqual(t.log(), ['pull', 'push']); });
console.log('\n' + n + '件中 ' + (n - ng) + '件成功'); process.exit(ng ? 1 : 0);
