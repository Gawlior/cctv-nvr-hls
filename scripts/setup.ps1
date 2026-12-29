#requires -Version 5.1
<#
.SYNOPSIS
    Setup awal Portal CCTV Publik di Windows dengan database SQLite (tanpa Docker/database server).

.DESCRIPTION
    Langkah:
      1. Cek Node.js 22+ dan npm; cek opsional ffmpeg.
      2. Buat .env dari .env.example HANYA jika .env belum ada, lalu isi
         JWT_SECRET dan CREDENTIAL_ENCRYPTION_KEY dengan nilai acak.
      3. npm install
      4. npx prisma generate
      5. npx prisma db push  (membuat file SQLite prisma/dev.db otomatis)
      6. npm run db:seed
      7. Tampilkan langkah selanjutnya.

    .env yang sudah ada TIDAK PERNAH ditimpa atau diubah.

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\scripts\setup.ps1
#>

[CmdletBinding()]
param()

$ErrorActionPreference = "Stop"
$script:ProjectRoot = Split-Path -Parent $PSScriptRoot

function Write-Step {
    param([string]$Message)
    Write-Host ""
    Write-Host "==> $Message" -ForegroundColor Cyan
}

function Write-Ok {
    param([string]$Message)
    Write-Host "  [OK] $Message" -ForegroundColor Green
}

function Write-Warn {
    param([string]$Message)
    Write-Host "  [WARN] $Message" -ForegroundColor Yellow
}

function Get-CommandPath {
    param([string]$Name)
    $cmd = Get-Command $Name -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($null -eq $cmd) { return $null }
    return $cmd.Source
}

function Invoke-Native {
    param(
        [Parameter(Mandatory = $true)][string]$FilePath,
        [Parameter(Mandatory = $true)][string[]]$Arguments,
        [Parameter(Mandatory = $true)][string]$ErrorMessage
    )
    & $FilePath @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "$ErrorMessage (exit code $LASTEXITCODE): $FilePath $($Arguments -join ' ')"
    }
}

Push-Location -LiteralPath $script:ProjectRoot
try {
    # -----------------------------------------------------------------------
    # 1. Prasyarat: Node.js, npm, opsional ffmpeg
    # -----------------------------------------------------------------------
    Write-Step "1/6 Memeriksa prasyarat (Node.js, npm, ffmpeg)"

    $nodeCmd = Get-CommandPath "node"
    if (-not $nodeCmd) {
        throw "Node.js tidak ditemukan di PATH. Install Node.js 22 LTS dari https://nodejs.org lalu buka terminal baru."
    }

    $nodeVersion = (& $nodeCmd --version).Trim()
    if ($LASTEXITCODE -ne 0 -or -not $nodeVersion) {
        throw "Gagal menjalankan 'node --version'."
    }
    $nodeMajor = 0
    if ($nodeVersion -match '^v(\d+)') { $nodeMajor = [int]$Matches[1] }
    if ($nodeMajor -lt 22) {
        throw "Node.js $nodeVersion terdeteksi; diperlukan Node.js 22 atau lebih baru."
    }
    Write-Ok "Node.js $nodeVersion ($nodeCmd)"

    # Utamakan npm.cmd/npx.cmd agar tidak terhalang execution policy untuk npm.ps1.
    $npmCmd = Get-CommandPath "npm.cmd"
    if (-not $npmCmd) { $npmCmd = Get-CommandPath "npm" }
    if (-not $npmCmd) {
        throw "npm tidak ditemukan di PATH. Install ulang Node.js."
    }
    $npmVersion = (& $npmCmd --version).Trim()
    if ($LASTEXITCODE -ne 0 -or -not $npmVersion) {
        throw "Gagal menjalankan 'npm --version'."
    }
    Write-Ok "npm $npmVersion ($npmCmd)"

    $npxCmd = Get-CommandPath "npx.cmd"
    if (-not $npxCmd) { $npxCmd = Get-CommandPath "npx" }
    if (-not $npxCmd) {
        throw "npx tidak ditemukan di PATH. Install ulang Node.js."
    }

    $ffmpegCmd = Get-CommandPath "ffmpeg"
    if ($ffmpegCmd) {
        Write-Ok "ffmpeg ditemukan: $ffmpegCmd"
    } else {
        Write-Warn "ffmpeg tidak ditemukan (opsional; hanya diperlukan untuk thumbnail/snapshotter)."
        Write-Warn "Install: winget install --id Gyan.FFmpeg -e   (lalu buka terminal baru)"
    }

    # -----------------------------------------------------------------------
    # 2. .env: buat hanya jika belum ada, lalu generate secret acak
    # -----------------------------------------------------------------------
    Write-Step "2/6 Menyiapkan .env"

    $envPath = Join-Path $script:ProjectRoot ".env"
    $envExamplePath = Join-Path $script:ProjectRoot ".env.example"

    if (Test-Path -LiteralPath $envPath) {
        Write-Ok ".env sudah ada; file TIDAK ditimpa/diubah."
    } else {
        if (-not (Test-Path -LiteralPath $envExamplePath)) {
            throw ".env.example tidak ditemukan di $script:ProjectRoot"
        }

        Copy-Item -LiteralPath $envExamplePath -Destination $envPath
        Write-Ok ".env dibuat dari .env.example."

        $jwtSecret = (& $nodeCmd -e "process.stdout.write(require('node:crypto').randomBytes(48).toString('base64'))").Trim()
        if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($jwtSecret)) {
            throw "Gagal membuat JWT_SECRET acak via Node.js."
        }
        $encKey = (& $nodeCmd -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('base64'))").Trim()
        if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($encKey)) {
            throw "Gagal membuat CREDENTIAL_ENCRYPTION_KEY acak via Node.js."
        }

        $content = [System.IO.File]::ReadAllText($envPath)
        $content = [regex]::Replace($content, '(?m)^JWT_SECRET=[^\r\n]*', 'JWT_SECRET="' + $jwtSecret + '"')
        $content = [regex]::Replace($content, '(?m)^CREDENTIAL_ENCRYPTION_KEY=[^\r\n]*', 'CREDENTIAL_ENCRYPTION_KEY="' + $encKey + '"')

        if ($content -notmatch '(?m)^JWT_SECRET=') {
            $content = $content + "`r`nJWT_SECRET=`"$jwtSecret`"`r`n"
        }
        if ($content -notmatch '(?m)^CREDENTIAL_ENCRYPTION_KEY=') {
            $content = $content + "`r`nCREDENTIAL_ENCRYPTION_KEY=`"$encKey`"`r`n"
        }

        # UTF-8 tanpa BOM agar parser .env tidak terganggu BOM di awal file.
        $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
        [System.IO.File]::WriteAllText($envPath, $content, $utf8NoBom)
        Write-Ok "JWT_SECRET dan CREDENTIAL_ENCRYPTION_KEY acak ditulis ke .env (tidak ditampilkan)."
    }

    # Peringatan (tidak mengubah .env yang sudah ada)
    $envText = [System.IO.File]::ReadAllText($envPath)
    if ($envText -notmatch '(?m)^DATABASE_URL\s*=\s*"?file:') {
        Write-Warn "DATABASE_URL di .env bukan SQLite. Untuk mode SQLite, ubah menjadi: DATABASE_URL=`"file:./dev.db`""
    }
    if ($envText -match 'change-me|REPLACE_WITH_BASE64_32_BYTES') {
        Write-Warn "Masih ada secret placeholder di .env (JWT_SECRET / CREDENTIAL_ENCRYPTION_KEY). Ganti dengan nilai acak."
    }

    # -----------------------------------------------------------------------
    # 3. npm install
    # -----------------------------------------------------------------------
    Write-Step "3/6 npm install"
    Invoke-Native -FilePath $npmCmd -Arguments @("install") -ErrorMessage "npm install gagal"
    Write-Ok "Dependency terpasang."

    # -----------------------------------------------------------------------
    # 4. prisma generate
    # -----------------------------------------------------------------------
    Write-Step "4/6 npx prisma generate"
    Invoke-Native -FilePath $npxCmd -Arguments @("prisma", "generate") -ErrorMessage "prisma generate gagal"
    Write-Ok "Prisma Client dibuat."

    # -----------------------------------------------------------------------
    # 5. prisma db push (SQLite)
    # -----------------------------------------------------------------------
    Write-Step "5/6 npx prisma db push (SQLite)"
    Invoke-Native -FilePath $npxCmd -Arguments @("prisma", "db", "push") -ErrorMessage "prisma db push gagal"
    Write-Ok "File database SQLite siap (lihat DATABASE_URL di .env, default: prisma/dev.db)."

    # -----------------------------------------------------------------------
    # 6. Seed
    # -----------------------------------------------------------------------
    Write-Step "6/6 npm run db:seed"
    Invoke-Native -FilePath $npmCmd -Arguments @("run", "db:seed") -ErrorMessage "Seed database gagal"
    Write-Ok "Seed selesai."

    # -----------------------------------------------------------------------
    # Langkah selanjutnya
    # -----------------------------------------------------------------------
    $adminEmail = "admin@example.com"
    if ($envText -match '(?m)^SEED_ADMIN_EMAIL="?([^"\r\n]+)"?') {
        $adminEmail = $Matches[1]
    }

    Write-Host ""
    Write-Host "============================================================" -ForegroundColor Green
    Write-Host " SETUP SELESAI (SQLite, tanpa Docker)" -ForegroundColor Green
    Write-Host "============================================================" -ForegroundColor Green
    Write-Host ""
    Write-Host "Login admin: $adminEmail  (password: lihat SEED_ADMIN_PASSWORD di .env;"
    Write-Host "default .env.example = admin12345 -- GANTI sebelum produksi)."
    Write-Host ""
    Write-Host "Langkah berikutnya (buka 2 terminal terpisah):"
    Write-Host "  Terminal 1 - MediaMTX native (loopback):"
    Write-Host "     powershell -ExecutionPolicy Bypass -File .\scripts\start-mediamtx.ps1"
    Write-Host "     (wrapper mencari mediamtx.exe di PATH / paket winget; lihat docs/WINDOWS-SETUP.md)"
    Write-Host ""
    Write-Host "  Terminal 2 - aplikasi Next.js:"
    Write-Host "     npm run dev"
    Write-Host "     Buka http://localhost:3000  (login operator: /admin/login)"
    Write-Host ""
    Write-Host "  Opsional - thumbnail (butuh ffmpeg):"
    Write-Host "     powershell -ExecutionPolicy Bypass -File .\scripts\start-snapshotter.ps1"
    Write-Host ""
    Write-Host "Dokumentasi: docs/WINDOWS-SETUP.md, docs/ops/DEPLOYMENT.md, docs/ops/RUNBOOK.md"
    Write-Host ""
} catch {
    Write-Host ""
    Write-Host "SETUP GAGAL: $($_.Exception.Message)" -ForegroundColor Red
    Write-Host "Perbaiki masalah di atas lalu jalankan ulang script ini."
    exit 1
} finally {
    Pop-Location
}
