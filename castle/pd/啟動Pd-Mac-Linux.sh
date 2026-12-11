#!/bin/sh
# 午夜鬼堡 sound：用 48 kHz、64 個輸出聲道打開 castle.pd。輸出裝置第一次要在 Pd 的 Audio Settings 選。
# Mac：終端機打 sh 再把這個檔拖進去，按 Enter。Linux：sh 啟動Pd-Mac-Linux.sh（用 JACK 的話在 pd 後面加 -jack）
cd "$(dirname "$0")"
PD=$(command -v pd)
[ -z "$PD" ] && PD=$(ls -d /Applications/Pd*.app/Contents/Resources/bin/pd 2>/dev/null | tail -1)
[ -z "$PD" ] && { echo "找不到 Pd，請安裝 https://puredata.info"; exit 1; }
"$PD" -r 48000 -outchannels 64 castle.pd &
