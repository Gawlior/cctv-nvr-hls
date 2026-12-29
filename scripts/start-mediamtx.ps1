#requires -Version 5.1
<#
.SYNOPSIS
    Jalankan MediaMTX native dengan config proyek (loopback).
    Mencari mediamtx.exe di PATH atau folder paket winget.
#>
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot

$exe = (Get-Command mediamtx -ErrorAction SilentlyContinue | Select-Object -First 1).Source
if (-not $exe) {
    $exe = Get-ChildItem "$env:LOCALAPPDATA\Microsoft\WinGet\Packages" -Recurse -Filter "mediamtx.exe" -ErrorAction SilentlyContinue |
        Select-Object -First 1 -ExpandProperty FullName
}
if (-not $exe) {
    Write-Host "mediamtx.exe tidak ditemukan." -ForegroundColor Red
    Write-Host "Install: winget install --id bluenviron.mediamtx -e   (lalu buka terminal baru)"
    exit 1
}

$config = Join-Path $root "infra\mediamtx\mediamtx.yml"
Set-Location -LiteralPath $root
Write-Host "Menjalankan MediaMTX: $exe" -ForegroundColor Cyan
Write-Host "Config: $config" -ForegroundColor DarkGray
& $exe $config
exit $LASTEXITCODE
