@echo off
title CREST Installer Builder
echo ===================================================
echo     CREST Project Solutions - Packaging Builder
echo ===================================================
echo.

echo [1/3] Compiling Next.js Application & Standalone Bundle...
call npm run build
if %errorlevel% neq 0 (
    echo [ERROR] Next.js build failed. Please fix build errors first.
    pause
    exit /b 1
)

echo Copying static files to standalone bundle...
if exist "%~dp0public" xcopy /E /I /Y "%~dp0public" "%~dp0.next\standalone\public" >nul 2>&1
if exist "%~dp0.next\static" xcopy /E /I /Y "%~dp0.next\static" "%~dp0.next\standalone\.next\static" >nul 2>&1

echo [2/3] Generating Prisma Client...
call npx prisma generate

echo [3/3] Building Installation Package...

set ISCC_PATH="C:\Program Files (x86)\Inno Setup 6\ISCC.exe"
if exist %ISCC_PATH% (
    echo Found Inno Setup Compiler. Generating CREST_Setup_v1.0.exe...
    %ISCC_PATH% "%~dp0installer_setup.iss"
    echo.
    echo SUCCESS: Installer generated at: %~dp0dist\CREST_Setup_v1.0.exe
) else (
    where ISCC >nul 2>&1
    if %errorlevel% equ 0 (
        echo Compiling with Inno Setup CLI...
        ISCC "%~dp0installer_setup.iss"
        echo.
        echo SUCCESS: Installer generated at: %~dp0dist\CREST_Setup_v1.0.exe
    ) else (
        echo.
        echo [NOTE] Inno Setup Compiler (ISCC) not found on system.
        echo Portable Installation package is ready in your project directory:
        echo   - Run 'install_crest.bat' on any target computer to install & run.
        echo   - To build a standalone setup executable (.exe), install Inno Setup from https://jrsoftware.org/isinfo.php
    )
)

echo.
echo ===================================================
echo Packaging Complete!
echo ===================================================
pause
