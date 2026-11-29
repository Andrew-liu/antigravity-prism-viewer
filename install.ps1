# Antigravity Prism Viewer — Windows One-Click Installer (Zero External Deps, Zero AV Redlines)
# Local:  powershell -ExecutionPolicy Bypass -File .\install.ps1
# Remote: irm https://raw.githubusercontent.com/Andrew-liu/antigravity-prism-viewer/main/install.ps1 | iex
param(
  [ValidateSet('Install', 'Uninstall')][string]$Mode = 'Install',
  [switch]$NoCli,
  [Parameter(ValueFromRemainingArguments = $true)][string[]]$ExtraArgs
)

$ErrorActionPreference = 'Stop'
$RepoUrl = 'https://github.com/Andrew-liu/antigravity-prism-viewer/archive/refs/heads/main.zip'

function Find-NodeRuntime {
  $candidates = @()
  $nodeCmd = Get-Command node -CommandType Application -ErrorAction SilentlyContinue
  if ($nodeCmd) { $candidates += $nodeCmd.Source }
  $appData = [Environment]::GetFolderPath('ApplicationData')
  $localAppData = [Environment]::GetFolderPath('LocalApplicationData')
  $candidates += (Join-Path $appData 'Antigravity\bin\agy-node.cmd')
  $candidates += (Join-Path $localAppData 'Programs\Antigravity\bin\agy-node.cmd')
  foreach ($cand in $candidates) {
    if (-not (Test-Path -LiteralPath $cand)) { continue }
    $ok = & $cand -p "Number(process.versions.node.split('.')[0])>22||(Number(process.versions.node.split('.')[0])===22&&Number(process.versions.node.split('.')[1])>=13)" 2>$null
    if ($LASTEXITCODE -eq 0 -and "$ok".Trim() -eq 'true') {
      return $cand
    }
  }
  return $null
}

$runtime = Find-NodeRuntime
if (-not $runtime) {
  Write-Error 'Node.js >= 22.13 or Antigravity bundled agy-node was not found. Please install Node.js 22.13+ or start Antigravity first.'
  exit 1
}

$sourceRoot = $PSScriptRoot
$tempRoot = $null
if (-not $sourceRoot -or -not (Test-Path -LiteralPath (Join-Path $sourceRoot 'tools\install-plugin.cjs'))) {
  $tempRoot = Join-Path ([System.IO.Path]::GetTempPath()) ("antigravity-prism-viewer-" + [System.Guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path $tempRoot -Force | Out-Null
  $zipPath = Join-Path $tempRoot 'repo.zip'
  Write-Host '[Antigravity Prism Viewer] Downloading latest archive from GitHub...'
  Invoke-WebRequest -Uri $RepoUrl -OutFile $zipPath -UseBasicParsing
  Expand-Archive -Path $zipPath -DestinationPath $tempRoot -Force
  $extracted = Get-ChildItem -Path $tempRoot -Directory | Select-Object -First 1
  if (-not $extracted) { throw 'Failed to extract repository archive.' }
  $sourceRoot = $extracted.FullName
}

try {
  $installerScript = Join-Path $sourceRoot 'tools\install-plugin.cjs'
  $cliArgs = @()
  if ($Mode -eq 'Uninstall') {
    $cliArgs += '--uninstall'
  } else {
    $cliArgs += '--install'
  }
  if ($NoCli) { $cliArgs += '--no-cli' }
  if ($ExtraArgs) { $cliArgs += $ExtraArgs }
  & $runtime $installerScript @cliArgs
  exit $LASTEXITCODE
} finally {
  if ($tempRoot -and (Test-Path -LiteralPath $tempRoot)) {
    Remove-Item -LiteralPath $tempRoot -Recurse -Force -ErrorAction SilentlyContinue
  }
}
