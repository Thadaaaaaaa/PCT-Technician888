@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ======================================================
echo  PCT -> Feishu RPA Bot (Playwright CDP) - First Setup
echo ======================================================
echo.
where node >nul 2>nul
if %errorlevel% neq 0 (
  echo [ERROR] ยังไม่ได้ติดตั้ง Node.js บนเครื่องนี้!
  echo กรุณาดาวน์โหลดและติดตั้ง Node.js LTS จาก https://nodejs.org แล้วรันไฟล์นี้อีกครั้ง
  pause
  exit /b 1
)
echo [1/2] กำลังติดตั้ง Playwright...
call npm install
if %errorlevel% neq 0 (
  echo [ERROR] npm install ไม่สำเร็จ
  pause
  exit /b 1
)
echo [2/2] กำลังติดตั้ง Chromium สำหรับ Playwright...
call npx playwright install chromium
echo.
echo ======================================================
echo  ติดตั้งเสร็จสมบูรณ์! ต่อไปกดดับเบิลคลิก Start-Feishu-Bot.bat ได้เลย
echo ======================================================
pause
