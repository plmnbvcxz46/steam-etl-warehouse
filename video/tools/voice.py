# 讲解视频配音：每镜的旁白交给阿里云百炼 CosyVoice 合成，存下音频和每个字念到的时刻。
# render.mjs 读这些时刻排画面：动作挂在“念到某个词”上，换成真配音画面自动对上。
#
# 用法（仓库根目录，需要环境变量 DASHSCOPE_API_KEY；两个包临时拉，不装进项目环境）：
#   uv run --no-project --with dashscope --with numpy python video/tools/voice.py video/build 1-28
#   加 --script 配 script.md 那一片（背景、爬取、数仓、查询，镜 1–20），存进 build/voice2/
#   加 --code 配代码镜 C1–C4（镜号写 1-4），存进 build/voice3/
# 产出 build/voice/shotNN.wav 和 shotNN.json（三片镜号会重，所以分三个文件夹，和 render.mjs 对应）。
# shotNN.raw.wav 是合成的原样；shotNN.wav 是按 PAUSES 插过停顿的，render.mjs 用它。只改 PAUSES 不重新合成。文字和参数都没变的镜不重新合成，只重算时刻；
# 要重配某镜就删掉它的两个文件。重配过的镜必须重录画面。
import difflib
import json
import os
import re
import sys
import wave
from pathlib import Path

import numpy as np

HERE = Path(__file__).parent
MODEL = "cosyvoice-v3-flash"
VOICE = "longyingjing_v3"  # 龙应静
RATE = 1.0    # 语速：试听时选过 1.10，放进画面里偏快
PITCH = 0.93  # 音高：原声偏幼，调低一点
SAMPLE_RATE = 48000

# 送去合成时换个写法的词：小写连写的英文会被当成一个词拼读（sqlite、etl 都念错了），
# 拆成字母就逐个念。只改送去合成的文字，字幕和屏幕字照原文
SPEAK = {"SQLite": "S Q Lite", "etl_log": "E T L log", "v_market": "v market", "PyMySQL": "派 MySQL", "FineBI": "Fine BI", "raw": "R A W",
         # 多音字：“校”在“校准”里读 jiào，合成常读成 xiào，换同音字
         "校准": "较准"}

# 念到某句后停一下（秒）：(片, 镜) → [(停在哪句后面, 停多久)]。画面要的时间比旁白长时用，
# 停顿插在这句之后的静音里，后面的字和动作整体往后挪
PAUSES = {
    # 数仓镜 15：六张 FineBI 图每张一句，句间停一下，每张能停够看清
    # 第一张、第五张这句短，结论出来就换图，多停一点
    ("script", 15): [("十到二十美元档总销量最大；", 2.4), ("多人和开放世界单款销量高；", 1.6),
                     ("卖得好的游戏常在大促降价 51% 到 75%；", 1.6), ("九、十月上架优于六月；", 1.6), ("耐玩的游戏卖得好；", 2.4)],
    # 数仓镜 14：FineBI 整页看板从上往下扫一遍再出销量分档
    ("script", 14): [("七组图放在一页上。", 1.5)],
    # 查询镜 19：念完填表这句，网页还要回首页、登录、打开审核页；等审核页出来再念“管理员采纳后”。
    # 秒数按 record.mjs 报的“网页比旁白慢”来定
    ("script", 19): [("提交后等待审核。", 3.5)],
}


def speakable(text):
    for word, spoken in SPEAK.items():
        text = text.replace(word, spoken)
    # 汉字和汉字、汉字和百分数之间的空格会被念成停顿（“装载用 派”“降价 51% 到”“80% 区间”），去掉
    text = re.sub(r"(?<=[一-鿿]) (?=[一-鿿])", "", text)
    text = re.sub(r"(?<=[一-鿿]) (?=\d+%)", "", text)
    return re.sub(r"(?<=%) (?=[一-鿿])", "", text)


def read_narration(part):
    """取镜号和旁白，和 render.mjs 的 readStoryboard 读法一致。
    film：第三板块（建模预测）的分镜表每行 | 镜 | 秒 | 画面与动效 | 屏幕字 | 配音 / 字幕 |；
    script、code：“**镜 N（…）**”（代码镜是“**镜 CN**”）下面一行“- 旁白：……”。"""
    shots = {}
    lines = (HERE.parent / "script.md").read_text(encoding="utf8").splitlines()
    if part == "film":
        for line in lines:
            if not re.match(r"^\|\s*\d+\s*\|\s*\d+\s*\|", line):
                continue
            cells = [c.strip() for c in line.split("|")[1:-1]]
            shots[int(cells[0])] = cells[4]
        return shots
    prefix = "C" if part == "code" else ""
    n = None
    for line in lines:
        head = re.match(r"^\*\*镜 (C?)(\d+)", line)
        if head:
            n = int(head[2]) if head[1] == prefix else None
        voice = re.match(r"^- 旁白：(.+)$", line)
        if voice and n is not None:
            shots[n] = voice[1].strip()
    return shots


# ---------- 合成 ----------

def insert_pauses(text, pauses, samples, times, voiced_end):
    """在 text 的几句后面插静音：插在这句之后最近的一段静音中间，后面的时刻整体后挪。"""
    voiced = loudness(samples) > 300
    gaps = silences(voiced, min_len=3)
    cuts = []
    for after, secs in pauses:
        if after not in text:
            raise RuntimeError(f"PAUSES 里的“{after}”不在旁白里：{text}")
        k = text.index(after) + len(after)  # 停顿后第一个字
        near = [(a, b) for a, b in gaps if b >= times[k - 1] and a <= times[k] + 0.3]
        # 取最长的一段：字间的短静音也会落进窗口，插在那里会把一个词劈开
        a, b = max(near, key=lambda g: g[1] - g[0]) if near else (times[k], times[k])
        at = (a + b) / 2
        cuts.append((at, k, secs))
    for at, k, secs in sorted(cuts, reverse=True):
        i = int(round(at * SAMPLE_RATE))
        samples = np.concatenate([samples[:i], np.zeros(int(round(secs * SAMPLE_RATE)), np.int16), samples[i:]])
        times = times[:k] + [t + secs for t in times[k:]]
        voiced_end += secs
    return samples, times, voiced_end


def synthesize(text):
    """流式合成一镜，返回 (16 位 PCM, 带时间戳的词)。音频和时间戳必须来自同一次调用。"""
    import dashscope
    from dashscope.audio.tts_v2 import AudioFormat, ResultCallback, SpeechSynthesizer

    dashscope.api_key = os.environ["DASHSCOPE_API_KEY"]
    pcm = bytearray()
    tokens = {}
    errors = []

    class Collect(ResultCallback):
        def on_data(self, data):
            pcm.extend(data)

        def on_event(self, message):
            event = json.loads(message) if isinstance(message, str) else message
            sentence = event.get("payload", {}).get("output", {}).get("sentence") or {}
            # 同一个词会先发一个没念完的版本，后面再更新结束时刻，以最后一次为准
            for w in sentence.get("words") or []:
                tokens[(sentence.get("index", 0), w["begin_index"])] = w

        def on_error(self, message):
            errors.append(message)

    synth = SpeechSynthesizer(
        model=MODEL, voice=VOICE, speech_rate=RATE, pitch_rate=PITCH,
        format=AudioFormat.PCM_48000HZ_MONO_16BIT, callback=Collect(),
        additional_params={"word_timestamp_enabled": True},
    )
    synth.streaming_call(text)
    synth.streaming_complete()
    if errors:
        raise RuntimeError(f"合成出错：{errors}")
    words = [[tokens[k]["text"], tokens[k]["begin_time"], tokens[k]["end_time"]] for k in sorted(tokens)]
    return bytes(pcm), words


# ---------- 对时间 ----------

def loudness(samples):
    """每 10 毫秒一格的响度，用来找开口、收声和句间停顿。"""
    hop = SAMPLE_RATE // 100
    frames = samples[: len(samples) // hop * hop].astype(float).reshape(-1, hop)
    return np.sqrt((frames ** 2).mean(axis=1))


def silences(voiced, min_len):
    """连续 min_len 格（每格 10 毫秒）以上的静音段，(起, 止) 秒，不算开头结尾。"""
    out = []
    i = 0
    while i < len(voiced):
        if voiced[i]:
            i += 1
            continue
        j = i
        while j < len(voiced) and not voiced[j]:
            j += 1
        if j - i >= min_len and i > 0 and j < len(voiced):
            out.append((i / 100, j / 100))
        i = j
    return out


def is_han(ch):
    return "一" <= ch <= "鿿"


def align(text, words, samples):
    """算出旁白里每个字开始念的时刻（秒，从音频开头算）；times[len(text)] 是收声的时刻。

    1. 调了音高（或语速）后，返回的时间戳整体比实际音频长一截（音高 0.93 时约 1.13 倍），但比例是固定的：
       用最后一个标点的开始时刻对上实际收声，求出缩放比例。
    2. 时间戳按念出来的字给，数字会变成汉字（39 → 三十九），空格变成“、”，
       所以只拿汉字跟原文按顺序配对；配不上的字（数字、英文、标点）按前后两个配上的字均匀插值。
    """
    voiced = loudness(samples) > 300
    voiced_start = np.argmax(voiced) / 100
    voiced_end = (len(voiced) - np.argmax(voiced[::-1])) / 100
    last = words[-1]
    last_begin = last[1] if last[0] in "，。；、！？" else last[2]
    scale = voiced_end / (last_begin / 1000)

    # 念出来的汉字，每个带 (开始, 结束)。一个词有几个字符就平分它的时长，
    # 字母也占一份（“多k”是一个词，“多”只占前一半），但只留汉字去配对
    spoken = []
    for token, begin, end in words:
        units = [c for c in token if not c.isspace()]
        for k, c in enumerate(units):
            if not is_han(c):
                continue
            b = begin + (end - begin) * k / len(units)
            e = begin + (end - begin) * (k + 1) / len(units)
            spoken.append((c, b / 1000 * scale, e / 1000 * scale))

    han_pos = [i for i, c in enumerate(text) if is_han(c)]
    matcher = difflib.SequenceMatcher(None, [text[i] for i in han_pos], [s[0] for s in spoken], autojunk=False)
    anchors = {}  # 原文位置 → (开始, 结束)
    for a, b, size in matcher.get_matching_blocks():
        for k in range(size):
            anchors[han_pos[a + k]] = spoken[b + k][1:]
    share = len(anchors) / len(han_pos)
    if share < 0.95:
        raise RuntimeError(f"只有 {share:.0%} 的汉字对上了时间戳：{text}")

    times = [None] * (len(text) + 1)
    for i, (b, _) in anchors.items():
        times[i] = b
    times[len(text)] = voiced_end
    # 没配上的一段：从前一个配上的字念完，到后一个配上的字开口，均匀铺开
    i = 0
    while i < len(text):
        if times[i] is not None:
            i += 1
            continue
        j = i
        while times[j] is None:
            j += 1
        prev_end = anchors[i - 1][1] if i > 0 else voiced_start
        nxt = times[j]
        for k in range(i, j):
            times[k] = prev_end + (nxt - prev_end) * (k - i) / (j - i)
        i = j
    for k in range(1, len(times)):
        if times[k] < times[k - 1]:
            raise RuntimeError(f"时刻倒退了：第 {k} 个字，{text}")

    # 自检：句中的逗号、句号之后不远，音频里大多应该真有一段停顿。
    # 时间戳整体比实际声音早 0.1 秒上下，所以停顿允许落在标点时刻之后 0.3 秒内；
    # 有的逗号念得很连贯，只停三四十毫秒甚至不停，所以只要求八成标点对得上
    gaps = silences(voiced, min_len=3)
    marks = [i for i, c in enumerate(text[:-1]) if c in "，。；"]
    hit = [i for i in marks if any(times[i] - 0.1 <= t <= times[i] + 0.3 for t, _ in gaps)]
    # 标点少时八成太严（4 个只漏 1 个就不到八成），所以至少允许漏一个
    if marks and len(marks) - len(hit) > max(1, 0.2 * len(marks)):
        raise RuntimeError(f"{len(marks)} 个标点只有 {len(hit)} 个附近有停顿，时间可能没对上：{text}")
    return times, float(voiced_start), float(voiced_end), float(scale), f"{len(hit)}/{len(marks)}"


# ---------- 主流程 ----------

def write_wav(path, pcm):
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SAMPLE_RATE)
        w.writeframes(pcm)


def main():
    build = Path(sys.argv[1])
    first, last = map(int, sys.argv[2].split("-"))
    part = "code" if "--code" in sys.argv else "script" if "--script" in sys.argv else "film"
    out_dir = build / {"film": "voice", "script": "voice2", "code": "voice3"}[part]
    out_dir.mkdir(parents=True, exist_ok=True)
    params = {"model": MODEL, "voice": VOICE, "rate": RATE, "pitch": PITCH}

    for n, text in read_narration(part).items():
        if not first <= n <= last:
            continue
        wav_path = out_dir / f"shot{n:02d}.wav"
        raw_path = out_dir / f"shot{n:02d}.raw.wav"
        json_path = out_dir / f"shot{n:02d}.json"
        spoken = speakable(text)
        old = json.loads(json_path.read_text(encoding="utf8")) if json_path.exists() else None
        if old and not raw_path.exists() and wav_path.exists() and "pauses" not in old:
            wav_path.replace(raw_path)  # 加停顿以前合成的：那时的 shotNN.wav 就是原样
        if old and raw_path.exists() and old.get("spoken", old["text"]) == spoken and old["params"] == params:
            words = old["words"]
            with wave.open(str(raw_path)) as w:
                pcm = w.readframes(w.getnframes())
            made = "沿用"
        else:
            pcm, words = synthesize(spoken)
            write_wav(raw_path, pcm)
            # 先把原始时间戳存下，下面对时间出错时不用重新合成（花钱）
            json_path.write_text(json.dumps({"text": text, "spoken": spoken, "params": params, "words": words}, ensure_ascii=False), encoding="utf8")
            made = "合成"
        samples = np.frombuffer(pcm, np.int16)
        times, start, end, scale, checked = align(text, words, samples)
        pauses = PAUSES.get((part, n), [])
        if pauses:
            samples, times, end = insert_pauses(text, pauses, samples, times, end)
        write_wav(wav_path, samples.tobytes())
        duration = len(samples) / SAMPLE_RATE
        json_path.write_text(json.dumps({
            "text": text, "spoken": spoken, "params": params, "pauses": pauses, "duration": duration,
            "voiced_start": start, "voiced_end": end, "scale": scale,
            "times": [round(t, 3) for t in times], "words": words,
        }, ensure_ascii=False), encoding="utf8")
        extra = f"，插停顿 {sum(s for _, s in pauses):.1f} 秒" if pauses else ""
        print(f"镜 {n}：{made}，音频 {duration:.2f} 秒，{start:.2f}–{end:.2f} 秒有声，时间戳缩放 {scale:.3f}，标点对上停顿 {checked}{extra}")


if __name__ == "__main__":
    main()
