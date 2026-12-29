#requires -Version 5.1
<#
.SYNOPSIS
    Jalankan snapshotter thumbnail (ffmpeg opsional).
    Mencari ffmpeg.exe di PATH atau folder paket winget lalu set FFMPEG_PATH.
#>
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $root

if (-not $env:FFMPEG_PATH) {
    $ffmpeg = (Get-Command ffmpeg -ErrorAction SilentlyContinue | Select-Object -First 1).Source
    if (-not $ffmpeg) {
        $ffmpeg = Get-ChildItem "$env:LOCALAPPDATA\Microsoft\WinGet\Packages" -Recurse -Filter "ffmpeg.exe" -ErrorAction SilentlyContinue |
            Select-Object -First 1 -ExpandProperty FullName
    }
    if ($ffmpeg) {
        $env:FFMPEG_PATH = $ffmpeg
        Write-Host "ffmpeg: $ffmpeg" -ForegroundColor Cyan
    } else {
        Write-Host "ffmpeg tidak ditemukan di PATH/paket winget." -ForegroundColor Yellow
        Write-Host "Snapshotter tetap jalan tetapi thumbnail tidak dibuat. Install: winget install --id Gyan.FFmpeg -e"
    }
}

$npx = (Get-Command npx.cmd -ErrorAction SilentlyContinue | Select-Object -First 1).Source
if (-not $npx) { $npx = (Get-Command npx -ErrorAction SilentlyContinue | Select-Object -First 1).Source }
if (-not $npx) {
    Write-Host "npx tidak ditemukan. Install Node.js 22 LTS lalu buka terminal baru." -ForegroundColor Red
    exit 1
}

& $npx tsx scripts\snapshotter.ts
exit $LASTEXITCODE
