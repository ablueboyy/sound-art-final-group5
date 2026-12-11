#!/bin/sh
# 午夜鬼堡 interactive：Mac 在終端機打 sh 再把這個檔拖進去，按 Enter；Linux：sh 啟動-interactive-Mac-Linux.sh
cd "$(dirname "$0")"
command -v node >/dev/null || { echo "找不到 Node.js，請先安裝 https://nodejs.org （18 以上）"; exit 1; }
[ -d node_modules ] || { echo "第一次執行，安裝套件中…"; npm install; }
( sleep 2; (open http://localhost:8080/control || xdg-open http://localhost:8080/control) >/dev/null 2>&1 ) &
node server/main.js
