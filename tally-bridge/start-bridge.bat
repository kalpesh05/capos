@echo off
TITLE BillGuru AI — TallyPrime Desktop Bridge Agent
COLOR 0A

echo =========================================================
echo   BILLGURU AI - TALLYPRIME LOCAL DESKTOP CONNECTOR
echo =========================================================
echo.
echo Checking Node.js installation...
node -v >nul 2>&1
if %errorlevel% neq 0 (
    COLOR 0C
    echo [ERROR] Node.js is not installed or not in PATH.
    echo Please install Node.js from https://nodejs.org
    pause
    exit /b 1
)

echo Starting Local Tally Bridge...
node tally-bridge.js
pause
