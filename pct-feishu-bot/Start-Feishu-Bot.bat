@echo off
chcp 65001 >nul
cd /d "%~dp0"
if not exist "node_modules\playwright" (
  echo ยังไม่ได้ติดตั้ง Playwright — กำลังเรียก Install-Once.bat ให้ก่อน...
  call Install-Once.bat
)
echo กำลังเปิด PCT -> Feishu RPA Bot...
node bot.js
pause
