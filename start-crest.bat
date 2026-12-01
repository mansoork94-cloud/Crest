@echo off
title CREST Application Launcher
cd /d "%~dp0"

echo ===================================================
echo     Launching CREST Project Solutions
echo ===================================================
echo.

set PORT=9002
if exist ".env" (
    for /f "tokens=1,2 delims==" %%i in (.env) do (
        if "%%i"=="PORT" set PORT=%%j
    )
)

:: Check and initialize database if missing
if not exist "prisma\dev.db" (
    echo Database not found. Initializing local database...
    call npx prisma generate
    call npx prisma db push --accept-data-loss
    call npx tsx prisma/seed.ts
)

:: Copy static assets to standalone directory if needed
if exist "build\standalone" (
    if not exist "build\standalone\public" (
        xcopy /E /I /Y "public" "build\standalone\public" >nul 2>&1
    )
    if not exist "build\standalone\build\static" (
        xcopy /E /I /Y "build\static" "build\standalone\build\static" >nul 2>&1
    )
)

echo Starting CREST Web Server on http://localhost:%PORT% ...
start cmd /c "timeout /t 2 /nobreak >nul && start http://localhost:%PORT%"

if exist "build\standalone\server.js" (
    echo Running standalone server...
    set PORT=%PORT%
    node "build\standalone\server.js"
) else if exist "build" (
    echo Running production server...
    call npm run start -- -p %PORT%
) else (
    echo Production build not found, starting development server...
    call npm run dev
)
