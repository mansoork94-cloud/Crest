@echo off
title Stop CREST Server
echo ===================================================
echo     Stopping CREST Project Solutions Web Server
echo ===================================================
echo.

set PORT=9002
if exist "%~dp0..\.env" (
    for /f "tokens=1,2 delims==" %%i in (%~dp0..\.env) do (
        if "%%i"=="PORT" set PORT=%%j
    )
)

echo Searching for running server on port %PORT%...
set FOUND=0
for /f "tokens=5" %%a in ('netstat -aon ^| findstr :%PORT% ^| findstr LISTENING') do (
    echo Stopping process PID %%a...
    taskkill /F /PID %%a >nul 2>&1
    set FOUND=1
)

if %FOUND%==1 (
    echo.
    echo SUCCESS: CREST Server stopped.
) else (
    echo.
    echo INFO: No running server was found on port %PORT%.
)

timeout /t 3 >nul
