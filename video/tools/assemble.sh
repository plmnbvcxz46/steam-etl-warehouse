#!/bin/bash
# 拼成片：01 背景、02 爬取（script.md 镜 1–9，镜 6、9 后面各插一个代码镜 C1、C2）
# → 03 建模预测（script.md 第三板块，原片镜 1–24，跳过镜 25）
# → 04 数仓（script.md 镜 10–15，镜 11、12 后面各插代码镜 C3、C4）
# → 05 查询（script.md 镜 16–20 的纸面，叠上网页录屏；还没录时先不拼这一块）。
# 插代码镜的位置要和 render.mjs 里的 cuts（这几镜不在下一镜开头退场）一致。
# 声音：有配音（先跑 voice.py，三片都配）就拼配音和音效；没有就整片垫背景音乐（music/in-the-lobby.ogg，CC0）。
#
# 先录好（在 video/build 里）：
#   node ../tools/render.mjs . 1-20 --script     （镜 16–20 要先跑 record.mjs，见它开头；没录时先录 1-15）
#   node ../tools/render.mjs . 1-4 --code
#   node ../tools/render.mjs . 1-24
# 再跑：bash ../tools/assemble.sh .
# 网页录屏从 rec/ 读；中间文件和成片 final.mp4 写在 out/。
set -euo pipefail
BUILD=$(realpath "$1")
# Windows 上的 ffmpeg 认不出 Git Bash 的 /d/... 路径，换成 D:/... 的写法
if command -v cygpath > /dev/null; then BUILD=$(cygpath -m "$BUILD"); fi
HERE=$(dirname "$(realpath "$0")")
cd "$BUILD"
mkdir -p out

# 05 查询：录屏缩到 1440×810，贴进纸面上的框（query.js 的 REC），标题卡收走时淡入
QUERY=""
if [ -f shots2/shot20.mp4 ] && [ -f rec/query_raw.mp4 ]; then
  # 镜 16–20 的纸面直接从各镜的文件拼，不管当初是分几段录的
  for n in 16 17 18 19 20; do echo "file '$BUILD/shots2/shot$n.mp4'"; done > out/query_paper.txt
  ffmpeg -y -loglevel error -f concat -safe 0 -i out/query_paper.txt -c copy out/query_paper.mp4
  ffmpeg -y -loglevel error -i out/query_paper.mp4 -i rec/query_raw.mp4 -filter_complex \
    "[1:v]scale=1440:810:flags=lanczos,format=yuva420p,fade=t=in:st=1.8:d=0.4:alpha=1[r];[0:v][r]overlay=70:96:shortest=1,format=yuv420p[v]" \
    -map "[v]" -c:v libx264 -preset medium -crf 17 -r 60 out/query_part.mp4
  QUERY="$BUILD/out/query_part.mp4"
else
  echo "查询块（镜 16–20）还没录，成片先不含这一块"
fi

# 全片的镜，按播放顺序：目录/镜号。查询块（shots2 的 16–20）画面换成叠了录屏的 query_part.mp4
ORDER=()
s2() { for n in "$@"; do ORDER+=("shots2/shot$n"); done; }
s3() { for n in "$@"; do ORDER+=("shots3/shot$n"); done; }
s1() { for n in "$@"; do ORDER+=("shots/shot$n"); done; }
s2 01 02 03 04 05 06; s3 01; s2 07 08 09; s3 02
s1 01 02 03 04 05 06 07 08 09 10 11 12 13 14 15 16 17 18 19 20 21 22 23 24
s2 10 11; s3 03; s2 12; s3 04; s2 13 14 15
if [ -n "$QUERY" ]; then s2 16 17 18 19 20; fi

{
  for s in "${ORDER[@]}"; do
    case "$s" in shots2/shot1[6-9]|shots2/shot20) ;; *) echo "file '$BUILD/$s.mp4'" ;; esac
  done
  if [ -n "$QUERY" ]; then echo "file '$QUERY'"; fi
} > out/final.txt
# 各镜编码参数不同（查询块是 x264），统一重新压一遍再拼
ffmpeg -y -loglevel error -f concat -safe 0 -i out/final.txt -c:v libx264 -preset medium -crf 17 -tune animation -pix_fmt yuv420p -r 60 out/final_silent.mp4
SECS=$(ffprobe -v error -show_entries format=duration -of csv=p=0 out/final_silent.mp4)

# 有配音（render.mjs 在每镜旁边存了 .voice.wav、.sfx.wav）：两条轨按同样的顺序拼，
# 配音整条统一到 -16 LUFS，音效叠上去，限幅兜底；不垫背景音乐（agy 比较过，人声清楚最要紧，见 audio/music/SOURCE.md）。
# 没有配音：整片垫背景音乐，循环，开头淡入、结尾淡出
MISSING=$(for s in "${ORDER[@]}"; do [ -f "$s.voice.wav" ] && [ -f "$s.sfx.wav" ] || echo "$s"; done)
if [ -z "$MISSING" ]; then
  for s in "${ORDER[@]}"; do echo "file '$BUILD/$s.voice.wav'"; done > out/final_voice.txt
  for s in "${ORDER[@]}"; do echo "file '$BUILD/$s.sfx.wav'"; done > out/final_sfx.txt
  ffmpeg -y -loglevel error -f concat -safe 0 -i out/final_voice.txt -f concat -safe 0 -i out/final_sfx.txt -filter_complex \
    "[0:a]loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000,aformat=channel_layouts=stereo[v];[1:a]aformat=sample_rates=48000:channel_layouts=stereo[s];[v][s]amix=inputs=2:normalize=0:duration=first,alimiter=limit=0.84:level=false,apad,atrim=duration=$SECS[a]" \
    -map "[a]" -c:a pcm_s16le out/final_mix.wav
  ffmpeg -y -loglevel error -i out/final_silent.mp4 -i out/final_mix.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 192k -shortest out/final.mp4
  rm out/final_mix.wav
else
  [ "$(echo "$MISSING" | wc -l)" -lt "${#ORDER[@]}" ] && echo "这些镜没有配音轨，成片先只垫音乐：$(echo $MISSING)"
  FADE=$(awk -v s="$SECS" 'BEGIN { print (s > 4 ? s - 4 : 0) }')
  ffmpeg -y -loglevel error -i out/final_silent.mp4 -stream_loop -1 -i "$HERE/../audio/music/in-the-lobby.ogg" -filter_complex \
    "[1:a]loudnorm=I=-24:TP=-3,aresample=48000,atrim=duration=$SECS,afade=t=in:d=2,afade=t=out:st=$FADE:d=4[a]" \
    -map 0:v -map "[a]" -c:v copy -c:a aac -b:a 160k -shortest out/final.mp4
fi
rm out/final_silent.mp4
echo "成片：$BUILD/out/final.mp4（$(awk -v s="$SECS" 'BEGIN { s = int(s + 0.5); printf "%d 分 %d 秒", int(s / 60), s % 60 }')）"
