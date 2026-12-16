<#
.SYNOPSIS
  Connects latch-client (:8229) to latch-creator (:8227), opens a real CKB Testnet
  Fiber channel (default 500 CKB), and waits until list_channels reports ChannelReady.
#>
param(
  [int]$FundingCkb = 500,
  [string]$CreatorRpc = "http://127.0.0.1:8227",
  [string]$ClientRpc = "http://127.0.0.1:8229"
)

$ErrorActionPreference = "Stop"

if ($FundingCkb -le 0) {
  throw "FundingCkb must be a positive integer (e.g. 500)."
}

function Invoke-FiberRpc([string]$url, [string]$method, $params) {
  $body = @{ id = "1"; jsonrpc = "2.0"; method = $method; params = $params } | ConvertTo-Json -Depth 6
  $res = Invoke-RestMethod -Method Post -Uri $url -ContentType "application/json" -Body $body
  if ($res.error) {
    throw "Fiber RPC $method error ($($res.error.code)): $($res.error.message)"
  }
  return $res.result
}

$creatorInfo = Invoke-FiberRpc $CreatorRpc "node_info" @()
$clientInfo = Invoke-FiberRpc $ClientRpc "node_info" @()

$rawAddr = ($creatorInfo.addresses | Where-Object { $_ -notlike "*/127.0.0.1/*" -and $_ -notlike "*/0.0.0.0/*" } | Select-Object -First 1)
if (-not $rawAddr) {
  $rawAddr = ($creatorInfo.addresses | Select-Object -First 1)
}
if (-not $rawAddr) {
  throw "Creator node reported no multiaddr yet; wait 3 seconds and re-run."
}
$creatorAddr = $rawAddr -replace "/ip4/0\.0\.0\.0/", "/ip4/127.0.0.1/"

Write-Host "Connecting client -> creator at $creatorAddr ..."
Invoke-FiberRpc $ClientRpc "connect_peer" @(@{ address = $creatorAddr; save = $true }) | Out-Null

Write-Host "Waiting for peer Init handshake..."
$peerReady = $false
for ($p = 0; $p -lt 15; $p++) {
  Start-Sleep -Seconds 1
  $peersRes = Invoke-FiberRpc $ClientRpc "list_peers" @()
  $match = $peersRes.peers | Where-Object { $_.pubkey -eq $creatorInfo.pubkey } | Select-Object -First 1
  if ($match) {
    $peerReady = $true
    Write-Host "Peer connected: $($match.pubkey)"
    break
  }
}
if (-not $peerReady) {
  throw "Timed out waiting for peer Init handshake with $($creatorInfo.pubkey)"
}

$shannons = [bigint]$FundingCkb * [bigint]100000000
$fundingHex = "0x" + $shannons.ToString("x").TrimStart("0")

Write-Host "Opening $FundingCkb CKB ($fundingHex shannons) Testnet channel..."
$opened = Invoke-FiberRpc $ClientRpc "open_channel" @(@{
  pubkey = $creatorInfo.pubkey
  funding_amount = $fundingHex
  public = $false
})

Write-Host "Temporary channel ID: $($opened.temporary_channel_id)"
Write-Host "Waiting for CKB Testnet funding tx confirmation (typically 15-45s)..."

for ($i = 0; $i -lt 45; $i++) {
  Start-Sleep -Seconds 3
  $chRes = Invoke-FiberRpc $ClientRpc "list_channels" @(@{ pubkey = $creatorInfo.pubkey })
  $ready = $chRes.channels | Where-Object { $_.state.state_name -eq "ChannelReady" } | Select-Object -First 1
  if ($ready) {
    Write-Host "ChannelReady! channel_id=$($ready.channel_id) local_balance=$($ready.local_balance)"
    exit 0
  }
  Write-Host "  Polling ($($i + 1)/45)... active channels: $($chRes.channels.Count)"
}

throw "Channel did not reach ChannelReady yet. Ensure the client funding address holds at least $($FundingCkb + 100) Testnet CKB from https://faucet.nervos.org/ and re-check /nodes."
