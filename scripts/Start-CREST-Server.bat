@echo off
cd /d "%~dp0.."
pm2 start scripts\ecosystem.config.cjs
pm2 save
echo.
echo CREST Server is now running in the background on port 9002!
echo You can safely close this window and Antigravity.
echo Firebase FCM push notifications are active.
echo.
pause
