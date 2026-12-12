# CAP OS — 1-Click Windows TallyPrime Port 9000 Bridge Installer
$ErrorActionPreference = "Stop"

Write-Host "====================================================" -ForegroundColor Cyan
Write-Host "  CAP OS - TALLYPRIME PORT 9000 DESKTOP BRIDGE" -ForegroundColor Cyan
Write-Host "====================================================" -ForegroundColor Cyan

# 1. Verify Node.js or standalone EXE
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ExePath = Join-Path $ScriptDir "dist\CAPOS-TallyBridge-Setup.exe"
$JsPath = Join-Path $ScriptDir "tally-bridge.js"

if (-not (Test-Path $ExePath)) {
    if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
        Write-Host "[ERROR] Node.js is not installed. Please install Node.js LTS from https://nodejs.org" -ForegroundColor Red
        exit 1
    }
}

# 2. Configure API URL and CA Partner Token
$ApiUrl = Read-Host "Enter CAP OS API URL (default: http://localhost:5001)"
if ([string]::IsNullOrWhiteSpace($ApiUrl)) { $ApiUrl = "http://localhost:5001" }

$Token = Read-Host "Enter your CAP OS CA Partner JWT Token (BILLGURU_TOKEN)"

[Environment]::SetEnvironmentVariable("BILLGURU_API_URL", $ApiUrl, "User")
if (-not [string]::IsNullOrWhiteSpace($Token)) {
    [Environment]::SetEnvironmentVariable("BILLGURU_TOKEN", $Token, "User")
}

# 3. Probe local TallyPrime Port 9000
Write-Host "`nProbing local TallyPrime on http://127.0.0.1:9000 ..." -ForegroundColor Yellow
try {
    $null = Invoke-WebRequest -Uri "http://127.0.0.1:9000" -Method GET -TimeoutSec 3 -UseBasicParsing
    Write-Host "[OK] TallyPrime Port 9000 is ONLINE." -ForegroundColor Green
} catch {
    Write-Host "[WARN] TallyPrime Port 9000 not detected yet. Enable F1 -> Settings -> Connectivity -> Port 9000 in TallyPrime." -ForegroundColor DarkYellow
}

# 4. Register Startup Task so Bridge runs automatically on Windows login
$TaskName = "CAPOS_TallyPrime_Bridge"
$LaunchCmd = if (Test-Path $ExePath) { "`"$ExePath`"" } else { "node `"$JsPath`"" }
$Action = New-ScheduledTaskAction -Execute "cmd.exe" -Argument "/c $LaunchCmd" -WorkingDirectory $ScriptDir
$Trigger = New-ScheduledTaskTrigger -AtLogOn
Register-ScheduledTask -TaskName $TaskName -Action $Action -Trigger $Trigger -Force | Out-Null

Write-Host "`n[INSTALLED] Registered '$TaskName' to auto-start on Windows logon." -ForegroundColor Green
Write-Host "Starting CAP OS Tally Bridge now..." -ForegroundColor Cyan
Start-Process -FilePath "cmd.exe" -ArgumentList "/c $LaunchCmd" -WorkingDirectory $ScriptDir
