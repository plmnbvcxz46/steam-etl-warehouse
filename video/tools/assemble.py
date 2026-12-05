"""拼成片：按 script.md 里镜的先后，每镜是 shots/ 里的一个文件（render.mjs 录的），旁边有同样长的配音轨、音效轨。

- 剧本里相邻的镜直接接（同一块的画面本来就是连着录的）；插入镜前后、删过镜的地方 0.3 秒叠化。
- 查询块（5-1、5-4、5-7）的纸面上叠网页录屏（rec/query_raw.mp4，缩到 1440×810）。录屏里 5-5 那一段不进成片，跳过。
- 声音：配音整条统一到 -16 LUFS，再叠音效，限幅兜底；不垫背景音乐。
- 字幕：按 render.mjs 的规则从配音时刻切句，写同名 .srt。字幕本身已经画在画面里。

先录好（在仓库根目录）：
  node video/tools/render.mjs video/build 1,2,4,5,6,7
  node video/tools/render.mjs video/build 3
再拼：
  python video/tools/assemble.py video/build [--out 成片.mp4]      默认写到 ../../03.视频/数据分析讲解视频.mp4
中间文件在 build/out/assemble/。
"""

import argparse
import json
import re
import subprocess
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
DEFAULT_OUT = REPO.parents[1] / "03.视频" / "数据分析讲解视频.mp4"
XF = 0.3  # 叠化秒数

# 成片镜序：script.md 里镜的先后，经 shot_ids.json 换成画面代码的镜号
_IDS = json.loads((HERE / "shot_ids.json").read_text(encoding="utf-8"))
ORDER = [_IDS[n] for n in re.findall(r"^[*][*]镜 (\d+-\d+)（", (HERE.parent / "script.md").read_text(encoding="utf-8"), re.M)]
VIDEO_ENC = ["-c:v", "libx264", "-preset", "medium", "-crf", "17", "-tune", "animation", "-pix_fmt", "yuv420p", "-r", "60"]


def ff(*args):
    subprocess.run(["ffmpeg", "-v", "error", "-y", *map(str, args)], check=True)


def duration(path):
    return float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                                          "-of", "csv=p=0", str(path)]))


def stem(sid):
    board, seq = sid.split("-")
    return f"{board}-{int(seq):02d}"


def timeline(build, tmp):
    """每镜的旁白和每个字的时刻（镜内秒数），取自 render.mjs --timeline；剧本顺序。"""
    shots = []
    for spec in ["1", "3"]:  # 两页各取一次：第三板块一页，其余一页
        path = tmp / f"timeline_{spec}.json"
        subprocess.run(["node", str(HERE / "render.mjs"), str(build), spec, "--timeline", str(path)], check=True,
                       cwd=REPO, stdout=subprocess.DEVNULL)
        for s in json.loads(path.read_text(encoding="utf-8")):
            s["times"] = [t - s["start"] for t in s["times"]]
            shots.append(s)
    board = lambda s: int(s["id"].split("-")[0])
    seq = lambda s: int(s["id"].split("-")[1])
    return sorted(shots, key=lambda s: (board(s), seq(s)))


def subtitles(shot):
    """一镜的字幕 [(起, 止, 字)]，镜内秒数。和 render.mjs 的 splitSubtitles 同一个规则。"""
    text, times = shot["voice"], shot["times"]
    lines = []
    for m in re.finditer(r"[^，。；]+[，。；]?", text):
        last = lines[-1] if lines else None
        paused = m.start() > 0 and times[m.start()] - times[m.start() - 1] > 1.0
        ended = last and re.search(r"[。；]$", last[1])
        if last and not paused and not ended and len(last[1] + m.group()) <= 24:
            last[1] += m.group()
        else:
            lines.append([m.start(), m.group()])
    speak_end = times[-1]
    out = []
    for i, (index, t) in enumerate(lines):
        end = times[lines[i + 1][0]] if i + 1 < len(lines) else min(speak_end + 0.5, shot["secs"] - 0.05)
        out.append((times[index], end, re.sub(r"[，。；]", " ", re.sub(r"[，。；]$", "", t))))
    return out


def query_overlays(build, tmp):
    """查询块叠上网页录屏：5-1、5-4、5-7 中进成片的镜各出一个叠好的文件。录屏里 5-5 那段跳过。"""
    rec = json.loads((build / "rec/rec_shots.json").read_text(encoding="utf-8"))
    lens = rec["lens"]
    l1, l4, l5, loop = lens["5-1"], lens["5-4"], lens["5-5"], rec["loop_from"]
    raw = build / "rec/query_raw.mp4"
    pieces = {
        "5-1": (0, l1, "fade=t=in:st=1.8:d=0.4:alpha=1"),
        "5-4": (l1, l4, None),
        "5-7": (l1 + l4 + l5, loop, f"fade=t=out:st={loop - 0.4:.3f}:d=0.4:alpha=1"),
    }
    out = {}
    for sid, (start, length, fade) in pieces.items():
        if sid not in ORDER:
            continue
        path = tmp / f"query_{sid}.mp4"
        chain = f"[1:v]trim=start={start:.4f},setpts=PTS-STARTPTS,trim=0:{length:.4f},scale=1440:810:flags=lanczos,format=yuva420p"
        chain += f",{fade}[r]" if fade else "[r]"
        ff("-i", build / "shots" / f"{stem(sid)}.mp4", "-i", raw, "-filter_complex",
           f"{chain};[0:v][r]overlay=70:96:eof_action=pass,format=yuv420p[v]", "-map", "[v]", *VIDEO_ENC, path)
        out[sid] = path
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("build")
    ap.add_argument("--out", default=str(DEFAULT_OUT))
    args = ap.parse_args()
    build = Path(args.build).resolve()
    out = Path(args.out).resolve()
    tmp = build / "out" / "assemble"
    tmp.mkdir(parents=True, exist_ok=True)

    shots = timeline(build, tmp)
    index = {s["id"]: i for i, s in enumerate(shots)}
    info = {s["id"]: s for s in shots}
    overlays = query_overlays(build, tmp)
    video_of = lambda sid: overlays.get(sid, build / "shots" / f"{stem(sid)}.mp4")

    # 剧本里相邻的镜并成一段
    runs = []
    for sid in ORDER:
        if runs and index[sid] == index[runs[-1][-1]] + 1:
            runs[-1].append(sid)
        else:
            runs.append([sid])

    # 每段：画面接起来，配音轨、音效轨各接成一条
    segs = []
    for k, run in enumerate(runs):
        lists = {}
        for kind, files in [("v", [video_of(s) for s in run]),
                            ("voice", [build / "shots" / f"{stem(s)}.voice.wav" for s in run]),
                            ("sfx", [build / "shots" / f"{stem(s)}.sfx.wav" for s in run])]:
            lists[kind] = tmp / f"run{k:02d}_{kind}.txt"
            lists[kind].write_text("".join(f"file '{f.as_posix()}'\n" for f in files), encoding="utf-8")
        v, voice, sfx = (tmp / f"run{k:02d}.mp4", tmp / f"run{k:02d}_voice.wav", tmp / f"run{k:02d}_sfx.wav")
        ff("-f", "concat", "-safe", "0", "-i", lists["v"], *VIDEO_ENC, v)
        for kind, path in [("voice", voice), ("sfx", sfx)]:
            ff("-f", "concat", "-safe", "0", "-i", lists[kind], "-ar", "48000", "-ac", "2", "-c:a", "pcm_s16le", path)
        segs.append((v, voice, sfx, run, duration(v)))
        print(f"段 {k}：{run[0]}–{run[-1]}，{segs[-1][4]:.2f} 秒")

    # 段与段之间叠化；配音整条统一响度，再叠音效
    inputs, graph, starts = [], [], [0.0]
    for v, voice, sfx, _, _ in segs:
        inputs += ["-i", v, "-i", voice, "-i", sfx]
    cv, cvo, csf, acc = "[0:v]", "[1:a]", "[2:a]", segs[0][4]
    for k in range(1, len(segs)):
        starts.append(acc - XF)
        graph.append(f"{cv}[{3 * k}:v]xfade=transition=fade:duration={XF}:offset={acc - XF:.4f}[v{k}]")
        graph.append(f"{cvo}[{3 * k + 1}:a]acrossfade=d={XF}[o{k}]")
        graph.append(f"{csf}[{3 * k + 2}:a]acrossfade=d={XF}[s{k}]")
        cv, cvo, csf = f"[v{k}]", f"[o{k}]", f"[s{k}]"
        acc += segs[k][4] - XF
    graph.append(f"{cvo}loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000,aformat=channel_layouts=stereo[vn]")
    graph.append(f"{csf}aformat=sample_rates=48000:channel_layouts=stereo[sn]")
    graph.append(f"[vn][sn]amix=inputs=2:normalize=0:duration=first,alimiter=limit=0.84:level=false,apad,atrim=duration={acc:.4f}[a]")
    (tmp / "graph.txt").write_text(";".join(graph), encoding="utf-8")
    out.parent.mkdir(parents=True, exist_ok=True)
    ff(*inputs, "-/filter_complex", tmp / "graph.txt", "-map", cv, "-map", "[a]", *VIDEO_ENC,
       "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", out)

    # 字幕
    cues = []
    for (_, _, _, run, _), start in zip(segs, starts):
        t = start
        for sid in run:
            cues += [(t + a, t + b, text) for a, b, text in subtitles(info[sid])]
            t += info[sid]["secs"]
    def ts(x):
        ms = round(x * 1000)
        return f"{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d},{ms % 1000:03d}"
    out.with_suffix(".srt").write_text("\n".join(f"{i}\n{ts(a)} --> {ts(b)}\n{t}\n" for i, (a, b, t) in enumerate(cues, 1)),
                                       encoding="utf-8")
    secs = duration(out)
    print(f"成片：{out}（{int(secs // 60)} 分 {round(secs % 60)} 秒），字幕 {len(cues)} 条")


if __name__ == "__main__":
    main()
