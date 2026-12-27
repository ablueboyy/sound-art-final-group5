@echo off
chcp 65001 >nul
rem 現場找字幕的 OSC 位址：wall 的 Arena 要開著、第 26 層第 1 格要有 Text Block
cd /d "%~dp0"
node tools\find_text_osc.js
pause
