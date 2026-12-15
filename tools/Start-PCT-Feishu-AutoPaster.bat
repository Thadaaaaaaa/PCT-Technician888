@echo off
chcp 65001 >nul
powershell.exe -STA -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0PCT-Feishu-AutoPaster.ps1"
