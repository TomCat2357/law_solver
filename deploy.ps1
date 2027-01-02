# 例規チェック デプロイスクリプト (PowerShell版)
#
# code.gs と index.html を clasp で Apps Script に送り、いまの Web アプリを新しい版に替えます（URL は変わりません）。
#   dist/           … 送るファイル一式（毎回作り直す。git 管理外）
#   .clasp-backup/  … 反映する直前に Apps Script にあった内容（1回分。git 管理外）
# 公開の設定（appsscript.json）は Apps Script 側のものを毎回取り寄せて使うので、-ExecuteAs / -Access を付けない限り変わりません。
# -Fast のときだけは取り寄せず、前回送ったときの設定（dist/last-push.txt）を使います。
#
# Usage: .\deploy.ps1 [-Stage <push|deploy>] [-ScriptId <ID または URL>] [-WebAppUrl <URL>]
#                      [-ExecuteAs <deploying|accessing>] [-Access <domain|anyone|anonymous|myself>]
#                      [-Copy <code|index>] [-Open] [-Fast] [-ForcePush] [-WhatIf] [-h]

[CmdletBinding(PositionalBinding=$false)]
param(
    [Parameter()][ValidateSet("push", "deploy")]
    [string]$Stage = "deploy",
    [Parameter()][string]$ScriptId = "",
    [Parameter()][string]$WebAppUrl = "",
    [Parameter()][ValidateSet("deploying", "accessing")]
    [string]$ExecuteAs,
    [Parameter()][ValidateSet("domain", "anyone", "anonymous", "myself")]
    [string]$Access,
    [Parameter()][ValidateSet("code", "index")]
    [string]$Copy,
    [Parameter()][switch]$Open,
    [Parameter()][switch]$Fast,
    [Parameter()][switch]$ForcePush,
    [Parameter()][switch]$WhatIf,
    [Parameter()][Alias("h")][switch]$Help
)

$ErrorActionPreference = "Stop"
$Utf8NoBom = New-Object System.Text.UTF8Encoding($false)
$DeployStartTime = Get-Date
$RepoRoot = $PSScriptRoot
$DistDir = Join-Path $RepoRoot "dist"
$BackupDir = Join-Path $RepoRoot ".clasp-backup"
$ClaspJsonPath = Join-Path $RepoRoot ".clasp.json"   # 送り先（scriptId）と更新する Web アプリ（deploymentId）。npm run deploy と共用
$LocalClasp = Join-Path $RepoRoot "node_modules/@google/clasp/build/src/index.js"   # npm install で入れた clasp
$UseLocalClasp = -not (Get-Command clasp -ErrorAction SilentlyContinue)
$SourceFiles = @("code.gs", "index.html")
$KnownFiles = @("code.gs", "コード.gs", "index.html", "appsscript.json")   # コード.gs は以前の名前。送ると code.gs に替わる

function Show-Help {
    @"
Usage: .\deploy.ps1 [options]

code.gs と index.html を clasp で Apps Script に送り、いまの Web アプリを新しい版に替えます（URL は変わりません）。
テスト（test/test.js）に失敗したときは、何も送りません。

最初の1回だけ:
  npm install -g @google/clasp          clasp を入れる（要 Node.js）
  clasp login                           Google にログインする
  .\deploy.ps1 -ScriptId "<エディターの URL>"   送り先を覚えさせて、そのまま反映する

Options:
  -Stage <push|deploy>          どこまで進めるかを指定します（既定: deploy）。
                                push   = ファイルを送るだけ（Web アプリは前の版のまま。末尾が /dev のテスト用 URL で確かめられます）。
                                deploy = push + いまの Web アプリを新しい版に替える。
  -ScriptId <ID または URL>     送り先のプロジェクト。エディターの URL（https://script.google.com/home/projects/…/edit）のままで指定できます。
                                .clasp.json に保存するので、次からは要りません。
  -WebAppUrl <URL>              更新する Web アプリの URL（末尾が /exec）。デプロイが2つ以上あるときだけ必要です。
                                .clasp.json に保存するので、次からは要りません。
  -ExecuteAs <deploying|accessing>
                                指定したときだけ、実行するユーザーを変えます（deploying=USER_DEPLOYING / accessing=USER_ACCESSING）。
                                ※ deploying にすると、全員の作業がデプロイした人のドライブに保存されます。
  -Access <domain|anyone|anonymous|myself>
                                指定したときだけ、使える人の範囲を変えます
                                （domain=DOMAIN / anyone=ANYONE / anonymous=ANYONE_ANONYMOUS / myself=MYSELF）。
  -Copy <code|index>            ファイルの内容をクリップボードへコピーして終わります（手で貼り付けるとき用。clasp は使いません）。
  -Open                         終わった後に、Apps Script のエディターをブラウザーで開きます。
  -Fast                         Apps Script のいまの内容の確認（2/4）を省いて、早く終わらせます。公開の設定は、前回送ったときのものを使います。
                                ※ Apps Script の画面で変えた設定は前回のものに戻り、画面で足したファイルは知らせずに消えます。控えも作りません。
                                前回の記録がないとき、送り先や Web アプリを変えたときは、いつもどおり確認します。
  -ForcePush                    Apps Script にだけあるファイルが見つかっても止まらずに送ります（そのファイルは Apps Script から消えます）。
  -WhatIf                       実行内容を表示するだけで、ファイルの変更や外部コマンドの実行は行いません。
  -h, -Help                     このヘルプを表示します。

例:
  .\deploy.ps1                          テスト → 送信 → Web アプリの更新
  .\deploy.ps1 -Fast                    確認を省いて反映する（Apps Script の画面で何も変えていないとき）
  .\deploy.ps1 -Stage push -Open        送るだけにして、エディターを開く
  .\deploy.ps1 -Copy index              index.html の中身をクリップボードへ
  .\deploy.ps1 -WhatIf                  ドライラン
"@
}

if ($Help) { Show-Help; exit 0 }

function Stop-Deploy {
    param([string]$Message, [string]$Detail = "")
    if ($Detail -ne "") { Write-Host $Detail }
    Write-Host "[NG] $Message" -ForegroundColor Red
    exit 1
}

function Write-Text {
    param([string]$Path, [string]$Content)
    [System.IO.File]::WriteAllText($Path, $Content, $Utf8NoBom)
}

function Read-Json {
    param([string]$Path)
    try { return ([System.IO.File]::ReadAllText($Path, [System.Text.Encoding]::UTF8) | ConvertFrom-Json) }
    catch { Stop-Deploy "$(Split-Path $Path -Leaf) を読めません。中身を直すか、消してからやり直してください。" }
}

# 指定したフォルダーで clasp を動かし、成否と出力を返す（日本語のファイル名が化けないように UTF-8 で受け取る）
function Invoke-Clasp {
    param([string]$Dir, [string[]]$Arguments)
    if ($UseLocalClasp) { $exe = "node"; $Arguments = @($LocalClasp) + $Arguments } else { $exe = "clasp" }
    $prevEnc = [Console]::OutputEncoding
    Push-Location -LiteralPath $Dir
    try {
        [Console]::OutputEncoding = $Utf8NoBom
        $ErrorActionPreference = "Continue"   # Windows PowerShell 5.1 は、標準エラーへの出力だけで止まってしまうため
        $text = & $exe @Arguments 2>&1 | ForEach-Object { "$_" } | Out-String
        return [PSCustomObject]@{ Ok = ($LASTEXITCODE -eq 0); Text = $text.Trim() }
    } finally {
        [Console]::OutputEncoding = $prevEnc
        Pop-Location
    }
}

# clasp が読む設定。拡張子は、clasp 2 系（fileExtension）と 3 系（scriptExtensions）の両方に .gs と伝える
function Write-ClaspSettings {
    param([string]$Dir, [string]$Id)
    Write-Text (Join-Path $Dir ".clasp.json") ([ordered]@{ scriptId = $Id; rootDir = "."; fileExtension = "gs"; scriptExtensions = @(".gs") } | ConvertTo-Json)
}

# 送るファイルを dist にそろえる
function Reset-Dist {
    param([string]$Manifest)
    if (-not (Test-Path -LiteralPath $DistDir)) { New-Item -ItemType Directory -Path $DistDir | Out-Null }
    Get-ChildItem -LiteralPath $DistDir -File | Where-Object { $_.Extension -in @(".gs", ".js", ".html", ".json") } | Remove-Item -Force
    foreach ($f in $SourceFiles) { Copy-Item -LiteralPath (Join-Path $RepoRoot $f) -Destination (Join-Path $DistDir $f) }
    Write-Text (Join-Path $DistDir "appsscript.json") $Manifest
}

# 送り先を覚える（次からは引数なしで動く）
function Save-Target {
    $target = [ordered]@{ scriptId = $TargetScriptId }
    if ($TargetDeploymentId -ne "") { $target.deploymentId = $TargetDeploymentId }
    $target.scriptExtensions = @(".gs")
    Write-Text $ClaspJsonPath ($target | ConvertTo-Json)
}

$ManifestExecuteAs = switch ($ExecuteAs) { "deploying" { "USER_DEPLOYING" } "accessing" { "USER_ACCESSING" } default { "" } }
$ManifestAccess = switch ($Access) { "domain" { "DOMAIN" } "anyone" { "ANYONE" } "anonymous" { "ANYONE_ANONYMOUS" } "myself" { "MYSELF" } default { "" } }

if ($ManifestExecuteAs -eq "USER_DEPLOYING") {
    Write-Host "[警告] -ExecuteAs deploying: 使う人全員の作業が、デプロイした人のドライブに保存され、互いに見えるようになります。" -ForegroundColor Yellow
}
if ($ManifestAccess -eq "ANYONE" -or $ManifestAccess -eq "ANYONE_ANONYMOUS") {
    Write-Host "[警告] -Access ${Access}: 組織の外の人も Web アプリを開けます。Gemini のキーを設定していると、その人たちも使えます。" -ForegroundColor Yellow
}

# ---- 送り先（引数 > .clasp.json）----
$SavedScriptId = ""; $SavedDeploymentId = ""
if (Test-Path -LiteralPath $ClaspJsonPath) {
    $saved = Read-Json $ClaspJsonPath
    $SavedScriptId = [string]$saved.scriptId; $SavedDeploymentId = [string]$saved.deploymentId
}
$TargetScriptId = $SavedScriptId
if ($ScriptId -ne "") {
    if ($ScriptId -match '/(?:projects|d)/([\w-]{20,})') { $TargetScriptId = $Matches[1] }
    elseif ($ScriptId -match '^[\w-]{20,}$') { $TargetScriptId = $ScriptId }
    else { Stop-Deploy "-ScriptId には、エディターの URL（https://script.google.com/home/projects/…/edit）か、スクリプト ID を指定してください。" }
}
$TargetDeploymentId = ""
if ($WebAppUrl -ne "") {
    if ($WebAppUrl -match '/s/([\w-]{20,})/exec') { $TargetDeploymentId = $Matches[1] }
    else { Stop-Deploy "-WebAppUrl には、「デプロイを管理」に出る、末尾が /exec の URL を指定してください。" }
} elseif ($TargetScriptId -eq $SavedScriptId) {
    $TargetDeploymentId = $SavedDeploymentId   # 送り先を変えたときは、前の送り先の Web アプリを引き継がない
}

# ---- -Fast で確認を省けるか（前回と同じ送り先・同じ Web アプリに、前回の設定で送れるときだけ）----
$LastPushPath = Join-Path $DistDir "last-push.txt"   # 最後に送れたときの送り先と公開の設定。送信（.claspignore）には含まれない
$LastManifest = ""; $SkipCheck = $false; $FastNote = ""
if ($Fast) {
    try {
        $last = [System.IO.File]::ReadAllText($LastPushPath, [System.Text.Encoding]::UTF8) | ConvertFrom-Json
        if ([string]$last.scriptId -eq $TargetScriptId -and ([string]$last.manifest | ConvertFrom-Json).webapp) { $LastManifest = [string]$last.manifest }
    } catch { $LastManifest = "" }
    if ($LastManifest -eq "") { $FastNote = "この送り先に前回送った記録がない" }
    elseif ($Stage -eq "deploy" -and ($TargetDeploymentId -eq "" -or $TargetDeploymentId -ne $SavedDeploymentId)) { $FastNote = "更新する Web アプリが前回と同じか分からない" }
    else { $SkipCheck = $true }
}

# ---- -WhatIf ----
if ($WhatIf) {
    Write-Host "[WhatIf] ドライラン（ファイルの変更・外部コマンドの実行は一切行いません）" -ForegroundColor Yellow
    if ($Copy) { Write-Host "  1. $(if ($Copy -eq 'code') { $SourceFiles[0] } else { $SourceFiles[1] }) の内容をクリップボードへコピーして終了"; exit 0 }
    Write-Host "実行予定（-Stage $Stage）:" -ForegroundColor Cyan
    $steps = @("node test/test.js を実行（失敗したら中止）")
    $steps += "送り先: $(if ($TargetScriptId) { $TargetScriptId } else { '未設定（-ScriptId で指定してください）' })"
    if ($SkipCheck) { $steps += "-Fast: Apps Script のいまの内容の確認と控えを省く" }
    else { $steps += "$(if ($FastNote) { "（${FastNote}ため、-Fast でも確認します）" })clasp pull で、いまの Apps Script の内容を .clasp-backup/ に保存（リポジトリにないファイルがあれば$(if ($ForcePush) { '知らせて続行' } else { '中止' })）" }
    $change = @(); if ($ManifestExecuteAs) { $change += "executeAs=$ManifestExecuteAs" }; if ($ManifestAccess) { $change += "access=$ManifestAccess" }
    $steps += "公開の設定: $(if ($change.Count) { ($change -join ' / ') + ' に変更' } elseif ($SkipCheck) { '前回送ったときのまま' } else { 'Apps Script 側のまま' })"
    $steps += "dist/ から clasp push --force"
    if ($Stage -eq "deploy") { $steps += "clasp deploy で Web アプリを更新: $(if ($TargetDeploymentId) { $TargetDeploymentId } else { 'デプロイの一覧から探す（なければ新しく作る）' })" }
    if ($Open) { $steps += "Apps Script のエディターを開く" }
    for ($i = 0; $i -lt $steps.Count; $i++) { Write-Host "  $($i + 1). $($steps[$i])" }
    exit 0
}

# ---- 手で貼り付けるとき用 ----
if ($Copy) {
    $copyName = if ($Copy -eq "code") { $SourceFiles[0] } else { $SourceFiles[1] }
    Set-Clipboard -Value ([System.IO.File]::ReadAllText((Join-Path $RepoRoot $copyName), [System.Text.Encoding]::UTF8))
    Write-Host "[OK] $copyName の内容をクリップボードへコピーしました。code.gs と index.html は、必ず両方を貼り替えてください" -ForegroundColor Green
    exit 0
}

# ---- 準備ができているか ----
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { Stop-Deploy "node が見つかりません。Node.js をインストールしてください（https://nodejs.org/）。" }
if ($UseLocalClasp -and -not (Test-Path -LiteralPath $LocalClasp)) { Stop-Deploy "clasp が見つかりません。npm install -g @google/clasp を実行してください。" }
if (-not (Test-Path -LiteralPath (Join-Path $HOME ".clasprc.json"))) { Stop-Deploy "clasp にログインしていません。clasp login を実行してから、もう一度お試しください。" }
if ($TargetScriptId -eq "") { Stop-Deploy "送り先が決まっていません。最初の1回だけ、エディターの URL を付けてください。`n     .\deploy.ps1 -ScriptId `"https://script.google.com/home/projects/…/edit`"" }

# ---- テスト ----
Write-Host "[1/4] テストを実行中..." -ForegroundColor Yellow
$prevEnc = [Console]::OutputEncoding
try {
    [Console]::OutputEncoding = $Utf8NoBom
    $testOutput = & node (Join-Path $RepoRoot "test/test.js") | Out-String
    $testExit = $LASTEXITCODE
} finally { [Console]::OutputEncoding = $prevEnc }
if ($testExit -ne 0) { Stop-Deploy "テストに失敗したため、中止しました（何も送っていません）" $testOutput }
Write-Host "[OK] $(($testOutput.Trim() -split "`n")[-1].Trim())" -ForegroundColor Green

# ---- いまの Apps Script の内容を取り寄せる ----
if ($SkipCheck) {
    Write-Host "[2/4] Apps Script のいまの内容の確認を省きます（-Fast）。公開の設定は前回送ったときのものを使い、控えは作りません" -ForegroundColor Yellow
    Reset-Dist $LastManifest
} else {
    if ($FastNote) { Write-Host "[注意] ${FastNote}ため、-Fast でも確認します" -ForegroundColor Yellow }
    Write-Host "[2/4] Apps Script のいまの内容を確認中..." -ForegroundColor Yellow
    $PullDir = Join-Path ([System.IO.Path]::GetTempPath()) ("reiki-" + [guid]::NewGuid().ToString("N"))
    New-Item -ItemType Directory -Path $PullDir | Out-Null
    try {
        Write-ClaspSettings $PullDir $TargetScriptId
        $pull = Invoke-Clasp $PullDir @("pull")
        if (-not $pull.Ok) { Stop-Deploy "Apps Script の内容を取り寄せられませんでした（何も送っていません）。ログイン（clasp login）、送り先、Apps Script API の設定（https://script.google.com/home/usersettings）を確かめてください。" $pull.Text }
        Remove-Item -LiteralPath (Join-Path $PullDir ".clasp.json") -Force
        $remoteManifest = Join-Path $PullDir "appsscript.json"
        if (-not (Test-Path -LiteralPath $remoteManifest)) { Stop-Deploy "Apps Script の設定（appsscript.json）を取り寄せられませんでした（何も送っていません）。" $pull.Text }

        Push-Location -LiteralPath $PullDir
        $remoteNames = @(Get-ChildItem -Recurse -File | Resolve-Path -Relative | ForEach-Object { $_.Substring(2).Replace("\", "/") })
        Pop-Location
        $others = @($remoteNames | Where-Object { $KnownFiles -notcontains ($_ -replace '\.js$', '.gs') })
        if ($others.Count -gt 0) {
            if (-not $ForcePush) { Stop-Deploy "Apps Script に、このリポジトリにないファイルがあります: $($others -join '、')`n     送ると消えるため、中止しました。要らないファイルなら -ForcePush を付けて再実行してください。" }
            Write-Host "[警告] Apps Script から消えるファイル: $($others -join '、')（.clasp-backup に残しますが、次の反映で置き換わります）" -ForegroundColor Yellow
        }

        # ---- 更新する Web アプリを決める（送る前に確かめる）----
        if ($Stage -eq "deploy") {
            Write-ClaspSettings $PullDir $TargetScriptId
            $list = Invoke-Clasp $PullDir @("deployments")
            Remove-Item -LiteralPath (Join-Path $PullDir ".clasp.json") -Force
            if (-not $list.Ok) { Stop-Deploy "デプロイの一覧を取り寄せられませんでした（何も送っていません）。" $list.Text }
            $ids = @([regex]::Matches($list.Text, '(?m)^- ([\w-]+) @\d+') | ForEach-Object { $_.Groups[1].Value })
            if ($TargetDeploymentId -ne "") {
                if ($ids -notcontains $TargetDeploymentId) { Stop-Deploy "更新する Web アプリが、このプロジェクトのデプロイにありません（何も送っていません）。-WebAppUrl で、いまの URL を指定してください。" $list.Text }
            } elseif ($ids.Count -eq 1) {
                $TargetDeploymentId = $ids[0]
            } elseif ($ids.Count -gt 1) {
                Save-Target   # 次は -WebAppUrl だけで済むように、送り先を覚えておく
                Stop-Deploy "デプロイが $($ids.Count) 個あります（何も送っていません）。更新する Web アプリの URL を、最初の1回だけ指定してください。`n     .\deploy.ps1 -WebAppUrl `"https://script.google.com/macros/s/…/exec`"" $list.Text
            }
        }

        # ---- 控えを残し、送るファイルをそろえる ----
        if (Test-Path -LiteralPath $BackupDir) { Remove-Item -LiteralPath $BackupDir -Recurse -Force }
        Copy-Item -LiteralPath $PullDir -Destination $BackupDir -Recurse
        Reset-Dist ([System.IO.File]::ReadAllText($remoteManifest, [System.Text.Encoding]::UTF8))
        if (Test-Path -LiteralPath $LastPushPath) { Remove-Item -LiteralPath $LastPushPath -Force }   # 送れたら書き直す
    } finally {
        Remove-Item -LiteralPath $PullDir -Recurse -Force -ErrorAction SilentlyContinue
    }
}

$DistManifest = Join-Path $DistDir "appsscript.json"
$manifest = Read-Json $DistManifest
$manifestChanged = $false
if (-not $manifest.webapp) {
    # Web アプリの設定がないまま更新すると URL が使えなくなる。広げすぎないよう、一番狭い範囲で補う
    $manifest | Add-Member -MemberType NoteProperty -Name "webapp" -Value ([PSCustomObject]@{ executeAs = "USER_ACCESSING"; access = "MYSELF" }) -Force
    Write-Host "[警告] Apps Script 側に Web アプリの設定がなかったため、使える人を「自分だけ」にします。広げるときは -Access を付けてください" -ForegroundColor Yellow
    $manifestChanged = $true
}
if ($ManifestExecuteAs) { $manifest.webapp | Add-Member -MemberType NoteProperty -Name "executeAs" -Value $ManifestExecuteAs -Force; $manifestChanged = $true }
if ($ManifestAccess) { $manifest.webapp | Add-Member -MemberType NoteProperty -Name "access" -Value $ManifestAccess -Force; $manifestChanged = $true }
if ($manifestChanged) { Write-Text $DistManifest ($manifest | ConvertTo-Json -Depth 20) }
Write-ClaspSettings $DistDir $TargetScriptId
Write-Text (Join-Path $DistDir ".claspignore") "**/**`n!appsscript.json`n!*.gs`n!*.html`n"
Write-Host "[OK] 公開の設定: executeAs=$($manifest.webapp.executeAs) / access=$($manifest.webapp.access)" -ForegroundColor Green

# ---- clasp push ----
Write-Host "[3/4] clasp で送信中..." -ForegroundColor Yellow
$push = Invoke-Clasp $DistDir @("push", "--force")
Write-Host $push.Text
if (-not $push.Ok -or $push.Text -match "Skipping push") { Stop-Deploy "送信に失敗しました。Web アプリは前の版のままです" }
Save-Target
Write-Text $LastPushPath ([ordered]@{ scriptId = $TargetScriptId; manifest = [System.IO.File]::ReadAllText($DistManifest, [System.Text.Encoding]::UTF8) } | ConvertTo-Json)   # -Fast で使う
$EditorUrl = "https://script.google.com/home/projects/$TargetScriptId/edit"
Write-Host "[OK] 送信が完了しました" -ForegroundColor Green

# ---- clasp deploy ----
if ($Stage -eq "deploy") {
    Write-Host "[4/4] Web アプリを更新中..." -ForegroundColor Yellow
    $deployArgs = @("deploy", "--description", "law_solver v$(Get-Date -Format 'yyyyMMdd_HHmmss')")
    if ($TargetDeploymentId -ne "") { $deployArgs += @("--deploymentId", $TargetDeploymentId) }
    else { Write-Host "[新規] デプロイがまだないので、新しく作ります" -ForegroundColor Cyan }
    $deploy = Invoke-Clasp $DistDir $deployArgs
    Write-Host $deploy.Text
    if (-not $deploy.Ok) { Stop-Deploy "ファイルは送りましたが、Web アプリの更新に失敗しました。Web アプリは前の版のままです。もう一度 .\deploy.ps1 を実行してください" }
    if ($TargetDeploymentId -eq "" -and $deploy.Text -match 'AKf[\w-]+') { $TargetDeploymentId = $Matches[0] }
    Write-Host ""
    Write-Host "==========================================" -ForegroundColor Cyan
    if ($TargetDeploymentId -ne "") {
        $url = "https://script.google.com/macros/s/$TargetDeploymentId/exec"
        Save-Target
        Write-Host "Web App URL: $url" -ForegroundColor Green
    }
    Write-Host "管理画面:    $EditorUrl"
    Write-Host "==========================================" -ForegroundColor Cyan
}
if ($Open) { Start-Process $EditorUrl }
$elapsed = [math]::Round(((Get-Date) - $DeployStartTime).TotalSeconds, 1)
Write-Host "[OK] Stage=$Stage 完了。$(if ($SkipCheck) { '-Fast のため、反映する前の内容は残していません' } else { '反映する前の内容は .clasp-backup にあります' })  [$elapsed 秒]" -ForegroundColor Green
exit 0
