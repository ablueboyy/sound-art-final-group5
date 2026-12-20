@echo off
chcp 65001 >nul
rem 備案：把思源宋體（Noto Serif TC）裝給目前這個使用者，不需要管理員權限。裝不了也沒關係，字幕會用微軟正黑體。
cd /d "%~dp0"
set "FD=%LOCALAPPDATA%\Microsoft\Windows\Fonts"
if not exist "%FD%" mkdir "%FD%"
for %%F in (NotoSerifTC-Regular NotoSerifTC-Medium) do (
  copy /y "%%F.otf" "%FD%\%%F.otf" >nul
)
reg add "HKCU\Software\Microsoft\Windows NT\CurrentVersion\Fonts" /v "Noto Serif TC (OpenType)" /t REG_SZ /d "%FD%\NotoSerifTC-Regular.otf" /f >nul
reg add "HKCU\Software\Microsoft\Windows NT\CurrentVersion\Fonts" /v "Noto Serif TC Medium (OpenType)" /t REG_SZ /d "%FD%\NotoSerifTC-Medium.otf" /f >nul
if errorlevel 1 (
  echo 安裝失敗：這台電腦不讓裝字型。沒關係，字幕會用微軟正黑體。
) else (
  echo 裝好了。請把 Arena 整個關掉再打開，然後再按一次「Arena 一鍵建圖層」。
)
pause
