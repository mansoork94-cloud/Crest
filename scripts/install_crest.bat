@echo off
title CREST Package Installer & Server Setup
echo ===================================================
echo     CREST Project Solutions - Installation Setup
echo ===================================================
echo.

node -v >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] Node.js is not installed on this system!
    echo Please install Node.js (v20 or higher) from https://nodejs.org
    echo After installing Node.js, run this installation script again.
    echo.
    pause
    exit /b 1
)

set PORT=9002
if exist "%~dp0.env" (
    for /f "tokens=1,2 delims==" %%i in (%~dp0.env) do (
        if "%%i"=="PORT" set PORT=%%j
    )
)

echo Current Server Port: %PORT%
set /p CUSTOM_PORT="Enter server port number [Press ENTER for %PORT%]: "
if not "%CUSTOM_PORT%"=="" (
    echo %CUSTOM_PORT%| findstr /r "^[0-9][0-9]*$" >nul
    if errorlevel 1 (
        echo [WARNING] Invalid port number entered. Keeping default %PORT%.
    ) else (
        set PORT=%CUSTOM_PORT%
        powershell -NoProfile -ExecutionPolicy Bypass -Command "$envPath = '%~dp0.env'; $newPortLine = 'PORT=%CUSTOM_PORT%'; if (Test-Path $envPath) { $lines = Get-Content $envPath; $hasPort = $false; $newLines = @(); foreach ($line in $lines) { if ($line -match '^\s*PORT\s*=') { if (-not $hasPort) { $newLines += $newPortLine; $hasPort = $true } } else { $newLines += $line } }; if (-not $hasPort) { $newLines += $newPortLine }; $newLines | Set-Content $envPath -Encoding utf8 } else { Set-Content -Path $envPath -Value $newPortLine -Encoding utf8 }"
    )
)

echo.
echo [1/4] Checking & Installing dependencies...
if not exist "%~dp0node_modules" (
    call npm install --production
)

echo [2/4] Initializing local database...
call npx prisma generate
call npx prisma db push --accept-data-loss
call npx tsx prisma/seed.ts

echo [3/4] Creating Desktop Shortcuts...
powershell -Command "$s=(New-Object -COM WScript.Shell).CreateShortcut([System.IO.Path]::Combine([Environment]::GetFolderPath('Desktop'), 'CREST Project Solutions.lnk')); $s.TargetPath='%~dp0scripts\start_server.vbs'; $s.WorkingDirectory='%~dp0'; $s.WindowStyle=1; $s.Description='Launch CREST Project Solutions Web Server'; $s.Save()"
powershell -Command "$s=(New-Object -COM WScript.Shell).CreateShortcut([System.IO.Path]::Combine([Environment]::GetFolderPath('Desktop'), 'Configure Server Port.lnk')); $s.TargetPath='%~dp0configure-port.bat'; $s.WorkingDirectory='%~dp0'; $s.WindowStyle=1; $s.Description='Configure CREST Server Port'; $s.Save()"

echo [4/4] Launching CREST Web Server...
echo.
echo ===================================================
echo     Installation Completed Successfully!
echo     Server URL: http://localhost:%PORT%
echo ===================================================
echo Launching CREST in your default browser...
echo.

call "%~dp0scripts\start_server.vbs"
timeout /t 3 >nul
