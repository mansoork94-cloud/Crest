@echo off
cd /d "c:\Users\asus\Desktop\CREST live"
pm2 start ecosystem.config.cjs
pm2 save
echo.
echo CREST Server is now running in the background on port 9002!
echo You can safely close this window and Antigravity.
echo Push notifications (Android FCM + iOS Expo Push) are active.
echo.
pause
