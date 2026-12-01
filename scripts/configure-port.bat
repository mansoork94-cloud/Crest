@echo off
title Configure CREST Server Port
cd /d "%~dp0"
echo ===================================================
echo     CREST Project Solutions - Server Port Setup
echo ===================================================
echo.

set CURRENT_PORT=9002
if exist ".env" (
    for /f "tokens=1,2 delims==" %%i in (.env) do (
        if "%%i"=="PORT" set CURRENT_PORT=%%j
    )
)

echo Current Server Port: %CURRENT_PORT%
echo Current URL: http://localhost:%CURRENT_PORT%
echo.

set /p NEW_PORT="Enter new server port number [default: %CURRENT_PORT%]: "
if "%NEW_PORT%"=="" set NEW_PORT=%CURRENT_PORT%

:: Validate port number is numeric
echo %NEW_PORT%| findstr /r "^[0-9][0-9]*$" >nul
if errorlevel 1 (
    echo [ERROR] Invalid port number. Port must be a numeric value (e.g. 9002, 8080, 3000).
    pause
    exit /b 1
)

echo Updating server port configuration to %NEW_PORT%...

powershell -NoProfile -ExecutionPolicy Bypass -Command "$envPath = '.env'; $newPortLine = 'PORT=%NEW_PORT%'; if (Test-Path $envPath) { $lines = Get-Content $envPath; $hasPort = $false; $newLines = @(); foreach ($line in $lines) { if ($line -match '^\s*PORT\s*=') { if (-not $hasPort) { $newLines += $newPortLine; $hasPort = $true } } else { $newLines += $line } }; if (-not $hasPort) { $newLines += $newPortLine }; $newLines | Set-Content $envPath -Encoding utf8 } else { Set-Content -Path $envPath -Value $newPortLine -Encoding utf8 }"

echo.
echo ===================================================
echo  SUCCESS: Server port configured to %NEW_PORT%!
echo  New Web URL: http://localhost:%NEW_PORT%
echo ===================================================
echo.
echo Note: If the server is currently running, restart it to apply changes:
echo   1. Run 'scripts\stop_server.bat'
echo   2. Run 'start-crest.bat'
echo.
pause
