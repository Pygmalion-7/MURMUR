@echo off
REM ========================================
REM Demo Frontend Startup Script
REM ========================================

REM Set code page to UTF-8 and change to script directory
chcp 65001 >nul 2>&1
cd /d "%~dp0"

echo.
echo ========================================
echo   Starting Demo Frontend
echo ========================================
echo.

REM Check Node.js
echo [Step 1/4] Checking Node.js...
node --version >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Node.js is not installed!
    echo Please download and install Node.js from: https://nodejs.org/
    pause
    exit /b 1
)
for /f "tokens=*" %%i in ('node --version') do set NODE_VERSION=%%i
echo Node.js version: %NODE_VERSION%
echo.

REM Check demo folder structure
echo [Step 2/4] Checking demo folder structure...
if not exist "demo\package.json" (
    echo [ERROR] Cannot find demo\package.json
    echo Please make sure the demo folder exists in the project root directory.
    pause
    exit /b 1
)
if not exist "demo\vite.config.js" (
    echo [ERROR] Cannot find demo\vite.config.js
    pause
    exit /b 1
)
echo Demo folder structure OK
echo.

REM Install dependencies if needed
echo [Step 3/4] Checking dependencies...
if not exist "demo\node_modules" (
    echo Installing demo dependencies...
    cd demo
    call npm install
    if errorlevel 1 (
        echo [ERROR] Failed to install demo dependencies
        cd ..
        pause
        exit /b 1
    )
    cd ..
    echo Demo dependencies installed successfully
) else (
    echo Demo dependencies OK
)
echo.

REM Check and free port 5173 (Vite default port)
echo [Step 4/4] Checking port 5173...
netstat -ano | findstr ":5173" >nul 2>&1
if not errorlevel 1 (
    echo Port 5173 is in use. Attempting to free it...
    for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":5173" ^| findstr "LISTENING"') do (
        echo Stopping process PID: %%a
        taskkill /F /PID %%a >nul 2>&1
    )
    timeout /t 2 /nobreak >nul
)
echo Port 5173 is available
echo.

REM Display server info
echo ========================================
echo   Demo Frontend Configuration
echo ========================================
echo   Port: 5173 (Vite default)
echo   URL: http://localhost:5173
echo   Mode: Development
echo ========================================
echo.
echo Starting demo frontend...
echo Press Ctrl+C to stop the server
echo.

REM Start demo frontend
cd demo
call npm run dev

REM Cleanup
cd ..
echo.
echo Demo frontend stopped.
pause

