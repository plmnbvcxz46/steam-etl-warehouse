"""收 FineBI 页面快照（finebi_snap.js 发来的）：POST /save?name=xxx，正文原样存成 <目录>/xxx。只监听本机。

用法（仓库根目录）：python video/tools/finebi_receiver.py video/build/finebi
name 只能是文件名或 res/文件名，不许带别的路径。
"""
import sys
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

OUT = Path(sys.argv[1])
(OUT / "res").mkdir(parents=True, exist_ok=True)


class Handler(BaseHTTPRequestHandler):
    def cors(self):
        # FineBI 的页面在另一个端口，要允许它跨源发过来
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "*")
        self.send_header("Access-Control-Allow-Private-Network", "true")

    def do_OPTIONS(self):
        self.send_response(204)
        self.cors()
        self.end_headers()

    def do_GET(self):
        # 页面刷新后重新载入存快照的脚本：fetch("http://127.0.0.1:8765/finebi_snap.js").then(r => r.text()).then(eval)
        if urlparse(self.path).path != "/finebi_snap.js":
            self.send_response(404)
            self.end_headers()
            return
        body = (Path(__file__).parent / "finebi_snap.js").read_bytes()
        self.send_response(200)
        self.cors()
        self.send_header("Content-Type", "text/javascript; charset=utf-8")
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        name = parse_qs(urlparse(self.path).query)["name"][0]
        parts = Path(name).parts
        if not (len(parts) == 1 or (len(parts) == 2 and parts[0] == "res")):
            self.send_response(400)
            self.cors()
            self.end_headers()
            return
        body = self.rfile.read(int(self.headers["Content-Length"]))
        (OUT / name).write_bytes(body)
        self.send_response(200)
        self.cors()
        self.end_headers()
        self.wfile.write(f"saved {name} {len(body)}".encode())


HTTPServer(("127.0.0.1", 8765), Handler).serve_forever()
