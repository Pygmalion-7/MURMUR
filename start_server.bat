@echo off
REM ========================================
REM Collaboration Server Startup Script
REM ========================================

REM Set code page to UTF-8 and change to script directory
chcp 65001 >nul 2>&1
cd /d "%~dp0"

echo.
echo ========================================
echo   Starting Collaboration Server
echo ========================================
echo.

REM Check Node.js
echo [Step 1/5] Checking Node.js...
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

REM Check project structure
echo [Step 2/5] Checking project structure...
if not exist "server\index.js" (
    echo [ERROR] Cannot find server\index.js
    echo Please make sure you are running this script from the project root directory.
    pause
    exit /b 1
)
if not exist "client\package.json" (
    echo [ERROR] Cannot find client\package.json
    pause
    exit /b 1
)
echo Project structure OK
echo.

REM Install dependencies if needed
echo [Step 3/5] Checking dependencies...
if not exist "server\node_modules" (
    echo Installing server dependencies...
    cd server
    call npm install
    if errorlevel 1 (
        echo [ERROR] Failed to install server dependencies
        cd ..
        pause
        exit /b 1
    )
    cd ..
) else (
    echo Server dependencies OK
)

if not exist "client\node_modules" (
    echo Installing client dependencies...
    cd client
    call npm install
    if errorlevel 1 (
        echo [ERROR] Failed to install client dependencies
        cd ..
        pause
        exit /b 1
    )
    cd ..
) else (
    echo Client dependencies OK
)
echo.

REM Check and free port 4100
echo [Step 4/5] Checking port 4100...
netstat -ano | findstr ":4100" >nul 2>&1
if not errorlevel 1 (
    echo Port 4100 is in use. Attempting to free it...
    for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":4100" ^| findstr "LISTENING"') do (
        echo Stopping process PID: %%a
        taskkill /F /PID %%a >nul 2>&1
    )
    timeout /t 2 /nobreak >nul
)
echo Port 4100 is available
echo.

REM Build frontend
echo [Step 5/5] Building frontend...
cd client
call npm run build
if errorlevel 1 (
    echo [ERROR] Frontend build failed
    cd ..
    pause
    exit /b 1
)
cd ..
echo Frontend build completed
echo.

REM Display server info
echo ========================================
echo   Server Configuration
echo ========================================
echo   Port: 4100
echo   URL: http://localhost:4100
echo   WebSocket: ws://localhost:4100
echo   Socket.IO: http://localhost:4100/socket.io
echo ========================================
echo.
echo Starting server...
echo Press Ctrl+C to stop the server
echo.

REM Start server
cd server
node index.js

REM Cleanup
cd ..
echo.
echo Server stopped.
pause
