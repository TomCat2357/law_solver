/**
 * 例規チェック（Webアプリ）サーバー側
 * 役割は、ドライブへの保存、Googleドキュメントの読込み、Z3本体の保管、Gemini呼出し（任意）だけ。
 * 判定はすべて画面側（index.html）で行う。
 * デプロイ: 種類「ウェブアプリ」／次のユーザーとして実行「ウェブアプリにアクセスしているユーザー」
 */
const FOLDER = '例規チェック';
const Z3_URL = 'https://github.com/regionstockholm/z3-wasm-singlethread/releases/download/v0.1.0/z3-wasm-singlethread-v0.1.0.tar.gz';
const PART = 2000000;                                   // Z3 を分割して保管する1個あたりの文字数

function doGet() {
  return HtmlService.createHtmlOutputFromFile('index').setTitle('例規チェック')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}
function props_() { return PropertiesService.getScriptProperties(); }
/** 使っている人のマイドライブ直下の保存先。一度決めたら、名前や場所を変えても同じフォルダーを使う */
function folder_() {
  const u = PropertiesService.getUserProperties(), id = u.getProperty('FOLDER_ID');
  if (id) { try { const f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) { } }      // 消された場合は作り直す
  let f = null; const it = DriveApp.getRootFolder().getFoldersByName(FOLDER);
  while (!f && it.hasNext()) { const x = it.next(); if (!x.isTrashed()) f = x; }
  f = f || DriveApp.createFolder(FOLDER); u.setProperty('FOLDER_ID', f.getId()); return f;
}

/** 画面を開いたときの状態 */
function boot() {
  const p = props_();
  return { z3Parts: JSON.parse(p.getProperty('Z3_PARTS') || '[]').length, gemini: !!(p.getProperty('GEMINI_API_KEY') && p.getProperty('GEMINI_MODEL')), projects: listProjects() };
}

// ── 作業の保存（使っている人自身のマイドライブ「例規チェック」フォルダー） ──
function listProjects() {
  const out = [], it = folder_().getFilesByType('application/json');
  while (it.hasNext()) { const f = it.next(); if (!f.isTrashed()) out.push({ id: f.getId(), name: f.getName().replace(/\.json$/, ''), at: f.getLastUpdated().getTime() }); }
  return out.sort(function (a, b) { return b.at - a.at; }).slice(0, 100);
}
function loadProject(id) { return DriveApp.getFileById(id).getBlob().getDataAsString('UTF-8'); }
/** rev は保存のたびの新しい値で、ファイルの説明に書く。base（画面が開いたときの rev）と違えば、何も書かずに '' を返す */
function saveProject(id, name, json, rev, base) {
  const f = file_(id);
  // shortcut: 確かめてから書くまでの間は守れない、同時の保存が実際に起きたら LockService を使う
  if (f && base != null) { const d = f.getDescription() || ''; if (d !== base && !(rev && d === rev)) return ''; }
  if (rev == null) { try { const o = JSON.parse(json); delete o.rev; json = JSON.stringify(o); } catch (e) { } }      // 反映の前から開いていた画面。中の rev と説明を、どちらも空にそろえる
  const out = put_(f, safe_(name) + '.json', json, 'application/json');
  if (rev || out.getDescription()) out.setDescription(rev || '');
  return out.getId();
}
/** 段階の記録。作業の一覧に出ないように、テキストにする */
function saveSteps(id, name, text) { return put_(file_(id), safe_(name) + '_段階の記録.txt', text, 'text/plain').getId(); }
function safe_(name) { return name.replace(/[\\/:*?"<>|]/g, '_'); }
/** 消されていないファイル。なければ null */
function file_(id) { if (!id) return null; try { const f = DriveApp.getFileById(id); return f.isTrashed() ? null : f; } catch (e) { return null; } }
/** 上書きする。ファイルがなければ（消されていたら）、新しく作る */
function put_(f, name, text, type) {
  if (!f) return folder_().createFile(name, text, type);
  f.setContent(text); if (f.getName() !== name) f.setName(name);
  return f;
}
function importDoc(url) {
  if (!/^https:\/\/docs\.google\.com\/document\//.test(url)) throw new Error('GoogleドキュメントのURLを入れてください。');
  const d = DocumentApp.openByUrl(url), b = d.getBody(), n = (b.getListItems() || []).length, tabs = d.getTabs().length, note = [];
  if (n) note.push('自動の箇条書き番号が' + n + '行あります。番号は文字として読み込めないので、「(1)」などを本文に入力してください。');
  if (tabs > 1) note.push('タブが' + tabs + '個あります。読み込んだのは1つだけです。');
  return { title: d.getName(), text: b.getText(), note: note.join('') };
}
/** 結果をスプレッドシートに書き出す。tables = [{name, rows:[[…]]}] */
function exportSheet(name, tables) {
  const ss = SpreadsheetApp.create(name);
  tables.forEach(function (t, i) {
    const sh = i ? ss.insertSheet(t.name) : ss.getSheets()[0].setName(t.name), w = Math.max.apply(null, t.rows.map(function (r) { return r.length; }));
    const rows = t.rows.map(function (r) { const o = r.map(function (v) { v = v === null || v === undefined ? '' : v; return typeof v === 'string' ? (/^[=+\-@]/.test(v) ? "'" + v : v).slice(0, 49000) : v; }); while (o.length < w) o.push(''); return o; });
    sh.getRange(1, 1, rows.length, w).setValues(rows); sh.setFrozenRows(1);
  });
  return ss.getUrl();
}

// ── Z3 本体（約6MB）。初回に1度だけ取得し、文字に直して分割保管する ──
function installZ3() {
  const res = UrlFetchApp.fetch(Z3_URL, { muteHttpExceptions: true, followRedirects: true });
  if (res.getResponseCode() !== 200) throw new Error('Z3を取得できませんでした（' + res.getResponseCode() + '）。ファイルから入れてください。');
  const s = Utilities.base64Encode(res.getContent()), ids = [];
  for (let i = 0; i < s.length; i += PART) ids.push(saveZ3Part(ids.length, s.slice(i, i + PART)));
  return commitZ3(ids);
}
/** 1個分を保管して、ファイルのIDを返す */
function saveZ3Part(i, s) {
  const f = folder_().createFile('z3-part-' + i + '.txt', s, 'text/plain');
  try { f.setSharing(DriveApp.Access.DOMAIN_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) { }   // 組織の設定で禁止なら、手動で共有する
  return f.getId();
}
/** 全部を保管し終えてから登録する。途中で失敗しても、前のものが使える */
function commitZ3(ids) { props_().setProperty('Z3_PARTS', JSON.stringify(ids)); return ids.length; }
function z3Part(i) { return DriveApp.getFileById(JSON.parse(props_().getProperty('Z3_PARTS'))[i]).getBlob().getDataAsString('UTF-8'); }

// ── Gemini 自動呼出し（スクリプト プロパティ GEMINI_API_KEY と GEMINI_MODEL がある場合だけ） ──
function askGemini(text) {
  if (typeof text !== 'string' || !text || text.length > 200000) throw new Error('Geminiに渡す文が空か、長すぎます。');
  const p = props_(), res = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(p.getProperty('GEMINI_MODEL')) + ':generateContent', {
    method: 'post', contentType: 'application/json', headers: { 'x-goog-api-key': p.getProperty('GEMINI_API_KEY') }, muteHttpExceptions: true,
    payload: JSON.stringify({ contents: [{ parts: [{ text: text }] }], generationConfig: { responseMimeType: 'application/json' } }) });
  if (res.getResponseCode() !== 200) {
    const code = res.getResponseCode(), why = { 400: 'モデル名か渡す文に問題があります', 403: 'APIキーが使えません', 404: 'モデル名が見つかりません', 429: '回数の上限です。しばらく待ってください', 503: '混み合っています。しばらく待ってください' }[code];
    throw new Error('Geminiの呼出しに失敗しました（' + code + (why ? '：' + why : '') + '）');
  }
  const c = (JSON.parse(res.getContentText()).candidates || [])[0];
  if (!c) throw new Error('Geminiから回答がありませんでした。もう一度試すか、手で貼り付けてください。');
  if (c.finishReason === 'MAX_TOKENS') throw new Error('Geminiの回答が途中で切れました。文書を分けて試してください。');
  return c && c.content && c.content.parts ? c.content.parts.map(function (x) { return x.text || ''; }).join('') : '';
}
