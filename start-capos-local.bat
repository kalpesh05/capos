@echo off
TITLE CAP OS - Local-First Offline Edition
COLOR 0A

echo =========================================================
echo   CAP OS - LOCAL-FIRST OFFLINE MODE (NO MYSQL NEEDED)
echo =========================================================
echo.

node -v >nul 2>&1
if %errorlevel% neq 0 (
    COLOR 0C
    echo [ERROR] Node.js is not installed or not in PATH.
    echo Please install Node.js LTS from https://nodejs.org
    pause
    exit /b 1
)

if not exist "frontend\dist\index.html" (
    echo Building CAP OS frontend once for offline serving...
    pushd frontend
    call npm install
    call npm run build
    popd
)

if not exist "backend\node_modules" (
    echo Installing backend dependencies...
    pushd backend
    call npm install
    popd
)

echo Starting CAP OS Local Server (http://localhost:5001)...
start "CAP OS Backend (Offline)" cmd /k "cd /d %~dp0backend && set LOCAL_OFFLINE=true && node server.js --offline"

if exist "tally-bridge\tally-bridge.js" (
    echo Starting TallyPrime Port 9000 Bridge...
    start "CAP OS Tally Bridge" cmd /k "cd /d %~dp0tally-bridge && node tally-bridge.js"
)

timeout /t 3 /nobreak >nul
start http://localhost:5001
echo.
echo CAP OS is running locally at http://localhost:5001
echo Your data is stored locally in backend\data\capos-local-db.json
pause
