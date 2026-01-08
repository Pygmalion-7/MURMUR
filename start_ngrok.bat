@echo off
REM ========================================
REM Ngrok Tunnel Startup Script
REM ========================================

REM Set code page to UTF-8 and change to script directory
chcp 65001 >nul 2>&1
cd /d "%~dp0"

echo.
echo ========================================
echo   Starting Ngrok Tunnel
echo ========================================
echo.

REM Check if ngrok is installed
echo [Step 1/2] Checking ngrok...
ngrok version >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Ngrok is not installed!
    echo.
    echo Please download and install ngrok from: https://ngrok.com/download
    echo Or install via package manager:
    echo   - Chocolatey: choco install ngrok
    echo   - Scoop: scoop install ngrok
    echo.
    pause
    exit /b 1
)

for /f "tokens=*" %%i in ('ngrok version 2^>^&1') do set NGROK_VERSION=%%i
echo Ngrok version: %NGROK_VERSION%
echo.

REM Check if port 4100 is in use
echo [Step 2/2] Checking if server is running on port 4100...
netstat -ano | findstr ":4100" >nul 2>&1
if errorlevel 1 (
    echo [WARNING] Port 4100 is not in use.
    echo Please make sure the server is running before starting ngrok.
    echo.
    echo Press any key to continue anyway, or Ctrl+C to cancel...
    pause >nul
)
echo Port 4100 check completed
echo.

REM Display tunnel info
echo ========================================
echo   Ngrok Tunnel Configuration
echo ========================================
echo   Local Port: 4100
echo   Protocol: HTTP/HTTPS
echo   URL: Will be displayed below
echo ========================================
echo.
echo Starting ngrok tunnel...
echo Press Ctrl+C to stop the tunnel
echo.
echo NOTE: The HTTPS URL will be displayed in the ngrok output.
echo       Use that URL to access the application remotely.
echo.

REM Start ngrok
ngrok http 4100

REM Cleanup
echo.
echo Ngrok tunnel stopped.
pause


