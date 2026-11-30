@echo off
title CREST Application Setup - New Computer
echo ===================================================
echo     CREST Project Solutions - Installation Setup
echo ===================================================
echo.

node -v >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] Node.js is not installed!
    echo Please install Node.js (v20 or higher) from https://nodejs.org
    echo After installing Node.js, run this setup script again.
    pause
    exit /b 1
)

set PORT=9002
if exist ".env" (
    for /f "tokens=1,2 delims==" %%i in (.env) do (
        if "%%i"=="PORT" set PORT=%%j
    )
)

echo [1/4] Installing application dependencies...
call npm install

echo [2/4] Initializing local database...
call npx prisma generate
call npx prisma db push --accept-data-loss
call npx tsx prisma/seed.ts

echo [3/4] Building production web application...
call npm run build

echo.
echo ===================================================
echo     Installation Complete!
echo ===================================================
echo Launching CREST Web Server on http://localhost:%PORT% ...
echo.

start cmd /c "timeout /t 4 /nobreak >nul && start http://localhost:%PORT%"
call npm run start -- -p %PORT%
