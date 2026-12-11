@echo off
chcp 65001 >nul
rem 午夜鬼堡 interactive：雙擊啟動。第一次會跳防火牆視窗，「私人」「公用」都要勾。
cd /d "%~dp0"
where node >nul 2>nul || (echo 找不到 Node.js，請先安裝 https://nodejs.org （18 以上） & pause & exit /b 1)
if not exist node_modules (echo 第一次執行，安裝套件中… & call npm install)
start "" http://localhost:8080/control
node server/main.js
pause
