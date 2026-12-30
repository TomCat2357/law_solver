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
function folder_() { const it = DriveApp.getFoldersByName(FOLDER); return it.hasNext() ? it.next() : DriveApp.createFolder(FOLDER); }

/** 画面を開いたときの状態 */
function boot() {
  const p = props_();
  return { z3Parts: JSON.parse(p.getProperty('Z3_PARTS') || '[]').length, gemini: !!(p.getProperty('GEMINI_API_KEY') && p.getProperty('GEMINI_MODEL')), projects: listProjects() };
}

// ── 作業の保存（使っている人自身のマイドライブ「例規チェック」フォルダー） ──
function listProjects() {
  const out = [], it = folder_().getFilesByType('application/json');
  while (it.hasNext() && out.length < 100) { const f = it.next(); out.push({ id: f.getId(), name: f.getName().replace(/\.json$/, ''), at: f.getLastUpdated().getTime() }); }
  return out.sort(function (a, b) { return b.at - a.at; });
}
function loadProject(id) { return DriveApp.getFileById(id).getBlob().getDataAsString('UTF-8'); }
function saveProject(id, name, json) {
  const file = name.replace(/[\\/:*?"<>|]/g, '_') + '.json';
  if (id) { const f = DriveApp.getFileById(id); f.setContent(json); f.setName(file); return id; }
  return folder_().createFile(file, json, 'application/json').getId();
}
function importDoc(url) {
  if (!/^https:\/\/docs\.google\.com\/document\//.test(url)) throw new Error('GoogleドキュメントのURLを入れてください。');
  const d = DocumentApp.openByUrl(url); return { title: d.getName(), text: d.getBody().getText() };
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
  const s = Utilities.base64Encode(res.getContent()); let n = 0;
  for (let i = 0; i < s.length; i += PART) saveZ3Part(n++, s.slice(i, i + PART));
  return n;
}
function saveZ3Part(i, s) {
  const p = props_(), ids = i ? JSON.parse(p.getProperty('Z3_PARTS') || '[]') : [];
  const f = folder_().createFile('z3-part-' + i + '.txt', s, 'text/plain');
  try { f.setSharing(DriveApp.Access.DOMAIN_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) { }   // 組織の設定で禁止なら、手動で共有する
  ids[i] = f.getId(); p.setProperty('Z3_PARTS', JSON.stringify(ids)); return ids.length;
}
function z3Part(i) { return DriveApp.getFileById(JSON.parse(props_().getProperty('Z3_PARTS'))[i]).getBlob().getDataAsString('UTF-8'); }

// ── Gemini 自動呼出し（スクリプト プロパティ GEMINI_API_KEY と GEMINI_MODEL がある場合だけ） ──
function askGemini(text) {
  const p = props_(), res = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(p.getProperty('GEMINI_MODEL')) + ':generateContent', {
    method: 'post', contentType: 'application/json', headers: { 'x-goog-api-key': p.getProperty('GEMINI_API_KEY') }, muteHttpExceptions: true,
    payload: JSON.stringify({ contents: [{ parts: [{ text: text }] }], generationConfig: { responseMimeType: 'application/json' } }) });
  if (res.getResponseCode() !== 200) throw new Error('Geminiの呼出しに失敗しました（' + res.getResponseCode() + '）');
  const c = (JSON.parse(res.getContentText()).candidates || [])[0];
  return c && c.content && c.content.parts ? c.content.parts.map(function (x) { return x.text || ''; }).join('') : '';
}
