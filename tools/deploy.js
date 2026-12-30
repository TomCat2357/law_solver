// clasp で Apps Script に反映する。
//   最初に1回: npm run setup -- "<エディターのURL>" "<ウェブアプリのURL>"
//   反映:      npm run deploy
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const ROOT = path.join(__dirname, '..'), CONF = path.join(ROOT, '.clasp.json'), BACKUP = path.join(ROOT, '.clasp-backup');
const FILES = ['code.gs', 'index.html'], KNOWN = FILES.concat(['コード.gs', 'Code.gs', 'appsscript.json']);   // コード.gs は以前の名前。送ると code.gs に替わる
const WHO = { MYSELF: '自分だけ', DOMAIN: '組織内の全員', ANYONE: 'Googleアカウントを持つ全員', ANYONE_ANONYMOUS: '全員（ログイン不要）' }, AS = { USER_ACCESSING: 'アクセスしているユーザー', USER_DEPLOYING: '自分（デプロイした人）' };

function stop(t) { console.error('\n中止しました。' + t); process.exit(1); }
/** clasp を動かす。Windows でも同じに動くよう、node で直接呼ぶ */
function clasp(args, cwd, why) {
  const dir = path.join(ROOT, 'node_modules', '@google', 'clasp'), pk = path.join(dir, 'package.json');
  if (!fs.existsSync(pk)) stop('clasp が入っていません。先に npm install を実行してください。');
  const r = spawnSync(process.execPath, [path.join(dir, JSON.parse(fs.readFileSync(pk, 'utf8')).bin.clasp)].concat(args), { cwd: cwd, encoding: 'utf8' }), out = (r.stdout || '') + (r.stderr || '');
  if (r.status !== 0) { console.error(out.trim()); stop(why + (/credentials|login/i.test(out) ? ' npm run login でGoogleにログインしてください。' : '')); }
  return out;
}
/** Apps Script にある今の内容を、別の場所に取り寄せる */
function remote(scriptId) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'reiki-'));
  fs.writeFileSync(path.join(tmp, '.clasp.json'), JSON.stringify({ scriptId: scriptId, scriptExtensions: ['.gs'] }));
  clasp(['pull'], tmp, 'Apps Script の今の内容を取り寄せられませんでした。');
  const names = fs.readdirSync(tmp, { recursive: true }).map(String).filter(function (f) { return f !== '.clasp.json' && fs.statSync(path.join(tmp, f)).isFile(); });
  const other = names.filter(function (f) { return KNOWN.indexOf(f.normalize('NFC')) < 0; });
  if (names.indexOf('appsscript.json') < 0) stop('Apps Script の設定（appsscript.json）が見つかりません。エディターのURLを確かめてください。');
  if (other.length) stop('Apps Script に、このリポジトリにないファイルがあります：' + other.join('、') + '\n反映すると消えます。別の場所に移すか、エディターで削除してから、もう一度実行してください。');
  return { dir: tmp, names: names };
}
/** ウェブアプリの設定。Apps Script 側の設定をそのまま使い、なければ一番狭い範囲にする */
function manifest(dir) {
  const m = JSON.parse(fs.readFileSync(path.join(dir, 'appsscript.json'), 'utf8')), none = !m.webapp;
  if (none) m.webapp = { executeAs: 'USER_ACCESSING', access: 'MYSELF' };
  console.log('公開の設定：実行するのは「' + (AS[m.webapp.executeAs] || m.webapp.executeAs) + '」、使えるのは「' + (WHO[m.webapp.access] || m.webapp.access) + '」' + (none ? '\n（Apps Script 側に設定がなかったため、一番狭い範囲にしました。広げるときは、エディターの「デプロイを管理」で直してください）' : ''));
  return m;
}
function setup(a) {
  const s = ((a[0] || '').match(/\/(?:projects|d)\/([\w-]{20,})/) || [])[1], w = (a[1] || '').match(/\/s\/([\w-]{20,})\/(exec|dev)/);
  if (!s || !w) stop('次の形で、2つのURLを渡してください。\n  npm run setup -- "https://script.google.com/home/projects/…/edit" "https://script.google.com/macros/s/…/exec"');
  if (w[2] === 'dev') stop('テスト用のURL（末尾が /dev）です。「デプロイを管理」に出る、末尾が /exec のURLを渡してください。');
  const r = remote(s); manifest(r.dir);
  if (clasp(['list-deployments'], r.dir, 'デプロイの一覧を取り寄せられませんでした。').indexOf(w[1]) < 0) stop('そのウェブアプリは、このプロジェクトのデプロイにありません。2つのURLの組合せを確かめてください。');
  fs.writeFileSync(CONF, JSON.stringify({ scriptId: s, deploymentId: w[1], scriptExtensions: ['.gs'] }, null, 2) + '\n');
  console.log('\n設定しました。npm run deploy で反映できます。');
}
function deploy() {
  if (!fs.existsSync(CONF)) stop('設定がまだです。最初に npm run setup を実行してください（README の「clasp で反映する」）。');
  const c = JSON.parse(fs.readFileSync(CONF, 'utf8')); if (!c.scriptId || !c.deploymentId) stop('.clasp.json に scriptId か deploymentId がありません。npm run setup をやり直してください。');
  const t = spawnSync(process.execPath, [path.join(ROOT, 'test', 'test.js')], { encoding: 'utf8' });
  if (t.status !== 0) { console.error(t.stdout + t.stderr); stop('テストに失敗したため、反映していません。'); }
  console.log('テスト：' + t.stdout.trim().split('\n').pop());
  const r = remote(c.scriptId), m = manifest(r.dir);
  fs.rmSync(BACKUP, { recursive: true, force: true }); fs.mkdirSync(BACKUP); r.names.forEach(function (f) { fs.copyFileSync(path.join(r.dir, f), path.join(BACKUP, f)); });
  fs.writeFileSync(path.join(ROOT, 'appsscript.json'), JSON.stringify(m, null, 2) + '\n');
  const git = function (a) { const g = spawnSync('git', a, { cwd: ROOT, encoding: 'utf8' }); return g.status === 0 ? g.stdout.trim() : ''; };
  const note = 'law_solver ' + (git(['rev-parse', '--short', 'HEAD']) || '') + (git(['status', '--porcelain', '--'].concat(FILES)) ? '（未コミットの変更あり）' : '');
  console.log(clasp(['push', '--force'], ROOT, 'ファイルを送れませんでした。ウェブアプリは前の版のままです。').trim());
  console.log(clasp(['update-deployment', c.deploymentId, '--description', note], ROOT, 'ファイルは送りましたが、ウェブアプリは前の版のままです。もう一度 npm run deploy を実行してください。').trim());
  console.log('\n反映しました：https://script.google.com/macros/s/' + c.deploymentId + '/exec\n反映する前の内容は .clasp-backup に残してあります。');
}
if (process.argv[2] === 'setup') setup(process.argv.slice(3)); else deploy();
