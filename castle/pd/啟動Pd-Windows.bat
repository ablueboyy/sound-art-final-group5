@echo off
chcp 65001 >nul
rem 午夜鬼堡 sound：用 48 kHz、64 個輸出聲道打開 castle.pd。輸出裝置第一次要在 Pd 的 Media > Audio Settings 選（多聲道要選 ASIO）。
cd /d "%~dp0"
set PD="%ProgramFiles%\Pd\bin\pd.exe"
if not exist %PD% set PD="%ProgramFiles(x86)%\Pd\bin\pd.exe"
if not exist %PD% (echo 找不到 Pd，請安裝 https://puredata.info 或改這個檔的路徑 & pause & exit /b 1)
start "" %PD% -r 48000 -outchannels 64 castle.pd
