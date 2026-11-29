"""给网页录屏画鼠标：record.mjs 记下的每次移动和按下，按 60 帧/秒逐帧算出箭头的位置画上去。

截屏只在页面重画时才来帧，录进去的鼠标会一顿一顿的；这里轨迹是算出来的（三次缓入缓出），每帧都在该在的地方。
用法：python3 cursor.py <没鼠标的录屏.mp4> <cursor.json> <输出.mp4>
"""
import json
import subprocess
import sys

from PIL import Image, ImageDraw

W, H, FPS = 1536, 864, 60
SS = 4  # 箭头先画大 4 倍再缩小，边缘平滑

# 箭头的形状和录屏网页的配色一致：深墨色填充、白边（record.mjs 早先注入的那个）
ARROW = [(2, 2), (2, 24), (8, 18.5), (12.5, 28), (16.5, 26.2), (12, 17), (20, 17)]


def sprite(scale):
    size = 34
    big = Image.new("RGBA", (size * SS, size * SS), (0, 0, 0, 0))
    d = ImageDraw.Draw(big)
    pts = [(x * scale * SS + 2 * SS, y * scale * SS + 2 * SS) for x, y in ARROW]
    d.polygon(pts, fill=(16, 32, 46, 255))
    d.line(pts + [pts[0]], fill=(255, 255, 255, 255), width=int(3 * SS), joint="curve")
    d.polygon(pts, fill=(16, 32, 46, 255))
    # 白边画在外面一圈：先描粗白边，再把填充盖回去，留下外侧的白
    return big.resize((size, size), Image.LANCZOS)


def ease(p):
    return 4 * p * p * p if p < 0.5 else 1 - (-2 * p + 2) ** 3 / 2


def main(src, cursor_json, out):
    data = json.load(open(cursor_json))
    moves = sorted((e for e in data["events"] if "x1" in e), key=lambda e: e["at"])
    presses = sorted((e for e in data["events"] if "down" in e), key=lambda e: e["at"])
    start = data["start"]
    normal, pressed = sprite(1.0), sprite(0.85)

    def pos(t):
        x, y = start["x"], start["y"]
        for m in moves:
            if t < m["at"]:
                break
            if m["dur"] <= 0 or t >= m["at"] + m["dur"]:
                x, y = m["x1"], m["y1"]
            else:
                p = ease((t - m["at"]) / m["dur"])
                x, y = m["x0"] + (m["x1"] - m["x0"]) * p, m["y0"] + (m["y1"] - m["y0"]) * p
        return x, y

    def is_down(t):
        down = False
        for e in presses:
            if t < e["at"]:
                break
            down = e["down"]
        return down

    dec = subprocess.Popen(["ffmpeg", "-loglevel", "error", "-i", src, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE)
    enc = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                            "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p", out], stdin=subprocess.PIPE)
    n = 0
    frame_bytes = W * H * 3
    while True:
        buf = dec.stdout.read(frame_bytes)
        if len(buf) < frame_bytes:
            break
        img = Image.frombytes("RGB", (W, H), buf)
        t = n / FPS
        x, y = pos(t)
        spr = pressed if is_down(t) else normal
        # 箭头尖在 sprite 里 (4, 4)；按下时缩小，尖的位置不动
        img.paste(spr, (round(x) - 4, round(y) - 4), spr)
        enc.stdin.write(img.tobytes())
        n += 1
    enc.stdin.close()
    if enc.wait() != 0 or dec.wait() != 0:
        sys.exit("ffmpeg 出错")
    print(f"鼠标画好：{n} 帧 → {out}")


if __name__ == "__main__":
    main(*sys.argv[1:4])
