#!/bin/bash
# 拼成片：按 script.md 的镜号顺序，1-1 到 5-7，每镜是 shots/ 里的一个文件（render.mjs 录的）。
# 第五块（查询）的纸面上叠网页录屏：录屏在镜 5-1 之后切开，插代码镜 5-2、5-3；在镜 5-5 之后再切开，插代码镜 5-6；
# 镜 5-7 念到“从采集”时录屏收走，后面是回路图（rec_shots.json 的 loop_from）。还没录网页时，第五块只有纸面。
# 声音：有配音（先跑 voice.py）就拼配音和音效；没有就整片垫背景音乐（music/in-the-lobby.ogg，CC0）。
#
# 先录好（在仓库根目录）：
#   node video/tools/render.mjs video/build 1,2,4,5     （第五块要先跑 record.mjs，见它开头）
#   node video/tools/render.mjs video/build 3
# 再跑：bash video/tools/assemble.sh video/build
# 网页录屏从 rec/ 读；中间文件和成片 final.mp4 写在 out/。
set -euo pipefail
BUILD=$(realpath "$1")
# Windows 上的 ffmpeg 认不出 Git Bash 的 /d/... 路径，换成 D:/... 的写法
if command -v cygpath > /dev/null; then BUILD=$(cygpath -m "$BUILD"); fi
HERE=$(dirname "$(realpath "$0")")
cd "$BUILD"
mkdir -p out

# 全片的镜，按播放顺序
ORDER=()
add() { local b=$1 n=$2; for i in $(seq 1 "$n"); do ORDER+=("shots/$b-$(printf %02d "$i")"); done; }
add 1 4; add 2 10; add 3 24; add 4 12; add 5 7

# 05 查询：录屏缩到 1440×810，贴进纸面上的框（query.js 的 REC）
PARTS=()
if [ -f rec/query_raw.mp4 ] && [ -f rec/rec_shots.json ]; then
  # 镜 5-1、5-4、5-5 各多长，录屏在镜 5-7 开头后几秒收走
  read -r L1 L45 LOOP < <(node -e 'const r = require(process.argv[1]); console.log(r.lens["5-1"], r.lens["5-4"] + r.lens["5-5"], r.loop_from)' "$BUILD/rec/rec_shots.json")
  # 第一段：镜 5-1，录屏开头 L1 秒，标题卡收走时淡入
  ffmpeg -y -loglevel error -i shots/5-01.mp4 -i rec/query_raw.mp4 -filter_complex \
    "[1:v]trim=0:$L1,setpts=PTS-STARTPTS,scale=1440:810:flags=lanczos,format=yuva420p,fade=t=in:st=1.8:d=0.4:alpha=1[r];[0:v][r]overlay=70:96:eof_action=pass,format=yuv420p[v]" \
    -map "[v]" -c:v libx264 -preset medium -crf 17 -r 60 out/query_a.mp4
  # 第二段：镜 5-4、5-5 的纸面，叠录屏接下来的 L45 秒
  for n in 04 05; do echo "file '$BUILD/shots/5-$n.mp4'"; done > out/query_paper.txt
  ffmpeg -y -loglevel error -f concat -safe 0 -i out/query_paper.txt -c copy out/query_paper.mp4
  ffmpeg -y -loglevel error -i out/query_paper.mp4 -i rec/query_raw.mp4 -filter_complex \
    "[1:v]trim=start=$L1,setpts=PTS-STARTPTS,trim=0:$L45,scale=1440:810:flags=lanczos,format=yuva420p[r];[0:v][r]overlay=70:96:eof_action=pass,format=yuv420p[v]" \
    -map "[v]" -c:v libx264 -preset medium -crf 17 -r 60 out/query_b.mp4
  # 第三段：镜 5-7 的纸面，叠录屏剩下的部分，到 LOOP 秒淡出
  S3=$(awk -v a="$L1" -v b="$L45" 'BEGIN { print a + b }')
  FADE=$(awk -v l="$LOOP" 'BEGIN { print l - 0.4 }')
  ffmpeg -y -loglevel error -i shots/5-07.mp4 -i rec/query_raw.mp4 -filter_complex \
    "[1:v]trim=start=$S3,setpts=PTS-STARTPTS,trim=0:$LOOP,scale=1440:810:flags=lanczos,format=yuva420p,fade=t=out:st=$FADE:d=0.4:alpha=1[r];[0:v][r]overlay=70:96:eof_action=pass,format=yuv420p[v]" \
    -map "[v]" -c:v libx264 -preset medium -crf 17 -r 60 out/query_c.mp4
  PARTS=(out/query_a out/query_b out/query_c)
else
  echo "第五块的网页还没录，成片里第五块只有纸面"
fi

{
  for s in "${ORDER[@]}"; do
    if [ ${#PARTS[@]} -gt 0 ]; then
      case "$s" in
        shots/5-01) echo "file '$BUILD/${PARTS[0]}.mp4'"; continue ;;
        shots/5-0[45]) [ "$s" = shots/5-04 ] && echo "file '$BUILD/${PARTS[1]}.mp4'"; continue ;;
        shots/5-07) echo "file '$BUILD/${PARTS[2]}.mp4'"; continue ;;
      esac
    fi
    echo "file '$BUILD/$s.mp4'"
  done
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
