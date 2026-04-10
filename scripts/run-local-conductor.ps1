#requires -Version 5.1
<#
  Start a local Holochain sandbox with workdir/covenant.happ for browser UI dev.

  Prereq: holochain.exe (conductor) — NOT included with a minimal hc-only install.
  Download holochain-x86_64-pc-windows-msvc.exe from the same Holochain 0.6.x
  release as your hc, save as holochain.exe next to hc.exe, or set HC_HOLOCHAIN_PATH.

  Usage (repo root via npm is fine):
    npm run dev:conductor
    npm run dev:conductor -- -Reset

  Then in a second terminal: npm run dev:env && npm run dev

  Windows / Lair: If holochain crashes with "Failed to spawn Lair keystore" / err EIO,
  do NOT run the conductor as Administrator (in-process Lair often fails when elevated).
  Prefer this script from a normal PowerShell window. Optional: place lair-keystore.exe
  next to hc.exe (same Holochain release zip as holochain.exe), then run once with -Reset
  so the sandbox is generated without --in-process-lair.
#>
param(
  [switch]$Reset
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path $PSScriptRoot -Parent

function Find-HcPath {
  $cmd = Get-Command hc.exe -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Path }
  $p = Join-Path $env:LOCALAPPDATA "Holochain\bin\hc.exe"
  if (Test-Path $p) { return (Resolve-Path $p).Path }
  throw "hc.exe not found. Install Holochain 0.6 CLI (hc) and add to PATH."
}

function Find-HolochainPath([string] $hcPath) {
  if ($env:HC_HOLOCHAIN_PATH) {
    $hp = $env:HC_HOLOCHAIN_PATH.Trim()
    if (Test-Path $hp) { return (Resolve-Path $hp).Path }
    throw "HC_HOLOCHAIN_PATH is set but file not found: $hp"
  }
  $dir = Split-Path $hcPath
  $cand = Join-Path $dir "holochain.exe"
  if (Test-Path $cand) { return (Resolve-Path $cand).Path }
  $cmd = Get-Command holochain.exe -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Path }
  $hcVer = try { & $hcPath --version 2>&1 | Out-String } catch { "(unknown)" }
  throw @"
holochain.exe not found - hc alone cannot run the conductor.
Your hc reports: $hcVer

1. https://github.com/holochain/holochain/releases — pick the matching 0.6.x line
2. Download holochain-x86_64-pc-windows-msvc.exe -> save as holochain.exe
3. Same folder as hc.exe:
   $dir
   Or set HC_HOLOCHAIN_PATH to the full path to holochain.exe
"@
}

function Find-LairKeystorePath([string] $hcPath) {
  $dir = Split-Path $hcPath
  $cand = Join-Path $dir "lair-keystore.exe"
  if (Test-Path $cand) { return (Resolve-Path $cand).Path }
  $cmd = Get-Command lair-keystore.exe -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Path }
  return $null
}

function Test-SandboxDirValid {
  $dotHc = Join-Path $RepoRoot ".hc"
  if (-not (Test-Path $dotHc)) { return $false }
  $first = (Get-Content $dotHc -ErrorAction SilentlyContinue | Select-Object -First 1).Trim()
  if (-not $first) { return $false }
  return (Test-Path $first)
}

$hc = Find-HcPath
$env:HC_HOLOCHAIN_PATH = Find-HolochainPath $hc
$lairExe = Find-LairKeystorePath $hc
$useInProcessLair = -not $lairExe
if ($lairExe) {
  Write-Host "[dev:conductor] Found standalone lair: $lairExe (sandbox will omit --in-process-lair)."
} else {
  Write-Host "[dev:conductor] No lair-keystore.exe beside hc - using --in-process-lair."
  Write-Host "            If holochain crashes with Lair EIO, run this window NOT as Administrator,"
  Write-Host "            or download lair-keystore-x86_64-pc-windows-msvc.exe from the same"
  Write-Host "            Holochain release, save as lair-keystore.exe next to hc.exe, then: npm run dev:conductor -- -Reset"
}

Set-Location $RepoRoot
$happ = Join-Path $RepoRoot "workdir\covenant.happ"
if (-not (Test-Path $happ)) {
  Write-Host "[dev:conductor] Building workdir\covenant.happ (npm run build:happ) ..."
  npm run build:happ
  if (-not (Test-Path $happ)) { throw "Still missing $happ" }
}

if ($Reset) {
  Write-Host "[dev:conductor] hc sandbox clean ..."
  try { & $hc sandbox clean 2>&1 | Out-Null } catch { }
}

if ($Reset -or -not (Test-SandboxDirValid)) {
  if ($useInProcessLair) {
    Write-Host "[dev:conductor] hc sandbox generate (app id covenant-dev, --in-process-lair, --piped) ..."
    "" | & $hc sandbox --piped generate $happ -a covenant-dev --in-process-lair
  } else {
    Write-Host "[dev:conductor] hc sandbox generate (app id covenant-dev, standalone lair, --piped) ..."
    "" | & $hc sandbox --piped generate $happ -a covenant-dev
  }
}

Write-Host @"

[dev:conductor] Starting holochain (admin port 4444). Leave this window open.

Other terminal:
  cd `"$RepoRoot`"
  npm run dev:env
  npm run dev

Browser: http://127.0.0.1:5173  -> Board -> nickname -> Connect -> post

"@

"" | & $hc sandbox --piped --force-admin-ports=4444 run 0
