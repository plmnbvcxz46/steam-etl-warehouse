#!/bin/bash
# 拼成片：01 背景、02 爬取（script.md 镜 1–9）→ 03 建模预测（script.md 第三板块，跳过原片镜 25）
# → 04 数仓（script.md 镜 10–15）→ 05 查询（script.md 镜 16–20 的纸面，叠上网页录屏）。
# 没有配音：整片垫背景音乐（music/in-the-lobby.ogg，CC0），循环，开头淡入、结尾淡出。
#
# 先录好（在仓库根目录）：
#   node slides/video/render.mjs slides/video/build 1-15 --script
#   node slides/video/render.mjs slides/video/build 16-20 --script     （先跑 record.mjs，见它开头）
#   node slides/video/render.mjs slides/video/build 1-28 --skip 25
# 再跑：bash slides/video/assemble.sh slides/video/build
set -euo pipefail
BUILD=$(realpath "$1")
HERE=$(dirname "$(realpath "$0")")
cd "$BUILD"

# 05 查询：录屏缩到 1440×810，贴进纸面上的框（query.js 的 REC），标题卡收走时淡入
ffmpeg -y -loglevel error -i script_16-20.mp4 -i query_raw.mp4 -filter_complex \
  "[1:v]scale=1440:810:flags=lanczos,format=yuva420p,fade=t=in:st=1.8:d=0.4:alpha=1[r];[0:v][r]overlay=70:96:shortest=1,format=yuv420p[v]" \
  -map "[v]" -c:v libx264 -preset medium -crf 17 -r 60 query_part.mp4

{
  for n in 01 02 03 04 05 06 07 08 09; do echo "file '$BUILD/shots2/shot$n.mp4'"; done
  for n in 01 02 03 04 05 06 07 08 09 10 11 12 13 14 15 16 17 18 19 20 21 22 23 24 26 27 28; do echo "file '$BUILD/shots/shot$n.mp4'"; done
  for n in 10 11 12 13 14 15; do echo "file '$BUILD/shots2/shot$n.mp4'"; done
  echo "file '$BUILD/query_part.mp4'"
} > final.txt
ffmpeg -y -loglevel error -f concat -safe 0 -i final.txt -c copy final_silent.mp4

SECS=$(ffprobe -v error -show_entries format=duration -of csv=p=0 final_silent.mp4)
FADE=$(python3 -c "print(max(0, $SECS - 4))")
ffmpeg -y -loglevel error -i final_silent.mp4 -stream_loop -1 -i "$HERE/music/in-the-lobby.ogg" -filter_complex \
  "[1:a]loudnorm=I=-24:TP=-3,aresample=48000,atrim=duration=$SECS,afade=t=in:d=2,afade=t=out:st=$FADE:d=4[a]" \
  -map 0:v -map "[a]" -c:v copy -c:a aac -b:a 160k -shortest final.mp4
rm final_silent.mp4
echo "成片：$BUILD/final.mp4（$(python3 -c "s=$SECS; print(f'{int(s//60)} 分 {s%60:.0f} 秒')")）"
