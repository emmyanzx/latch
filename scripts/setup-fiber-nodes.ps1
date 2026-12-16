<#
.SYNOPSIS
  Downloads the official Windows fnn v0.10.1 binary (if missing), generates fresh local
  Testnet node keys under .fiber-local/, and starts both latch-creator (:8227) and
  latch-client (:8229) against public CKB Testnet (https://testnet.ckbapp.dev/).
#>
$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $PSScriptRoot
$baseDir = Join-Path $repoRoot ".fiber-local"
$binDir = Join-Path $baseDir "bin"
$fnnExe = Join-Path $binDir "fnn.exe"
$creatorDir = Join-Path $baseDir "creator"
$clientDir = Join-Path $baseDir "client"

New-Item -ItemType Directory -Force -Path $binDir, (Join-Path $creatorDir "ckb"), (Join-Path $clientDir "ckb") | Out-Null

if (-not (Test-Path $fnnExe)) {
  Write-Host "Downloading official nervosnetwork/fiber v0.10.1 Windows release..."
  $tgz = Join-Path $binDir "fnn_v0.10.1-x86_64-windows.tar.gz"
  curl.exe -fSL --retry 2 -o $tgz "https://github.com/nervosnetwork/fiber/releases/download/v0.10.1/fnn_v0.10.1-x86_64-windows.tar.gz"
  if ($LASTEXITCODE -ne 0) { throw "Failed to download fnn v0.10.1 release" }
  tar -xzf $tgz -C $binDir
  Remove-Item $tgz -Force -ErrorAction SilentlyContinue
}

function Ensure-HexKey([string]$keyPath) {
  if (-not (Test-Path $keyPath)) {
    $bytes = New-Object byte[] 32
    [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    ($bytes | ForEach-Object { $_.ToString("x2") }) -join "" | Set-Content -NoNewline $keyPath
  }
}

Ensure-HexKey (Join-Path $creatorDir "ckb\key")
Ensure-HexKey (Join-Path $clientDir "ckb\key")

if (-not $env:FIBER_SECRET_KEY_PASSWORD) {
  $env:FIBER_SECRET_KEY_PASSWORD = "latch-local-dev"
}

function Start-FiberNode([string]$name, [string]$cfgFile, [string]$dir, [string]$rpcUrl) {
  try {
    $ping = Invoke-RestMethod -Method Post -Uri $rpcUrl -ContentType "application/json" -Body '{"id":"1","jsonrpc":"2.0","method":"node_info","params":[]}' -TimeoutSec 2
    if ($ping.result) {
      Write-Host "$name already running at $rpcUrl (pubkey $($ping.result.pubkey))"
      return $ping.result
    }
  } catch {}

  Write-Host "Starting $name ($rpcUrl)..."
  Start-Process -FilePath $fnnExe -ArgumentList @("-c", $cfgFile, "-d", $dir) -WindowStyle Minimized -RedirectStandardOutput (Join-Path $dir "stdout.log") -RedirectStandardError (Join-Path $dir "stderr.log") | Out-Null

  for ($i = 0; $i -lt 30; $i++) {
    Start-Sleep -Milliseconds 500
    try {
      $res = Invoke-RestMethod -Method Post -Uri $rpcUrl -ContentType "application/json" -Body '{"id":"1","jsonrpc":"2.0","method":"node_info","params":[]}' -TimeoutSec 2
      if ($res.result) {
        Write-Host "$name ready (version $($res.result.version), pubkey $($res.result.pubkey))"
        return $res.result
      }
    } catch {}
  }
  throw "$name did not respond on $rpcUrl — inspect $dir\stderr.log"
}

$creatorInfo = Start-FiberNode "latch-creator" (Join-Path $repoRoot "fiber\creator.yml") $creatorDir "http://127.0.0.1:8227"
$clientInfo = Start-FiberNode "latch-client" (Join-Path $repoRoot "fiber\client.yml") $clientDir "http://127.0.0.1:8229"

Write-Host ""
Write-Host "=== Both Fiber v0.10.1 Testnet Nodes Ready ==="
Write-Host "Creator RPC : http://127.0.0.1:8227  |  Lock Args: $($creatorInfo.default_funding_lock_script.args)"
Write-Host "Client  RPC : http://127.0.0.1:8229  |  Lock Args: $($clientInfo.default_funding_lock_script.args)"
Write-Host ""
Write-Host "Next steps:"
Write-Host "1. Fund the client (and optionally creator) Testnet CKB address via https://faucet.nervos.org/"
Write-Host "2. Run .\scripts\open-demo-channel.ps1 to open a live Testnet channel between client and creator."
Write-Host "3. Start Latch with FIBER_CREATOR_RPC_URL=http://127.0.0.1:8227 and FIBER_PAYER_RPC_URL=http://127.0.0.1:8229"
