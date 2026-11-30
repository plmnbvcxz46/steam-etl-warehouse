// 在 FineBI 的页面里运行（浏览器开发者工具的控制台，或代理的执行 JS），把当前整页存成一份能离线打开的 HTML，
// 步骤镜 4-7、4-8 的画面就是这些快照。浏览器视口先设成 1920×1080，先起好 finebi_receiver.py 收文件。
//
//   await __snap("price-1.html")       存当前页面
//   __step("其他表添加列")              点右边步骤栏里的某一步（再等几秒数据出来，再 __snap）
//
// 样式表、图片、字体都另存成 build/finebi/res/ 下的文件（只存一次，样式里改成相对路径），画布换成图片，
// 记下各处的滚动位置，打开时滚回去。存好后用 shot_html.mjs 截成 img/fb-*.jpg。

window.__res = window.__res || {};

// 一个资源只存一次，返回存好后的相对路径
window.__saveRes = async (abs) => {
  if (window.__res[abs]) return window.__res[abs];
  try {
    const b = await (await fetch(abs, { credentials: "include" })).blob();
    const ext = (b.type.split("/")[1] || "bin").split(";")[0].replace("svg+xml", "svg").replace("x-font-woff", "woff").replace("font-woff", "woff");
    const name = "r" + Object.keys(window.__res).length + "." + ext;
    await fetch("http://127.0.0.1:8765/save?name=res/" + name, { method: "POST", body: b });
    window.__res[abs] = "res/" + name;
  } catch (e) {
    window.__res[abs] = abs;
  }
  return window.__res[abs];
};

window.__snap = async (name) => {
  const inline = async (text, base) => {
    const urls = [...new Set([...text.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)].map((m) => m[1])
      .filter((u) => !u.startsWith("data:") && !u.startsWith("#") && !u.startsWith("res/")))];
    for (const u of urls) text = text.split(u).join(await window.__saveRes(new URL(u, base).href));
    return text;
  };
  let css = "";
  for (const s of document.styleSheets) {
    let t = "";
    try { for (const r of s.cssRules) t += r.cssText + "\n"; } catch (e) { continue; }
    css += await inline(t, s.href || document.baseURI);
  }
  document.querySelectorAll("*").forEach((el) => {
    if (el.scrollTop) el.setAttribute("data-st", el.scrollTop); else el.removeAttribute("data-st");
    if (el.scrollLeft) el.setAttribute("data-sl", el.scrollLeft); else el.removeAttribute("data-sl");
    if (el.tagName === "INPUT") el.setAttribute("value", el.value);
  });
  const canv = [...document.querySelectorAll("canvas")].map((c) => { try { return c.toDataURL(); } catch (e) { return ""; } });
  const root = document.documentElement.cloneNode(true);
  root.querySelectorAll("script, link[rel=stylesheet], style").forEach((e) => e.remove());
  root.querySelectorAll("canvas").forEach((c, i) => {
    const img = document.createElement("img");
    img.src = canv[i];
    img.setAttribute("style", c.getAttribute("style") || "");
    img.className = c.className;
    img.style.width = c.style.width || c.width + "px";
    img.style.height = c.style.height || c.height + "px";
    c.replaceWith(img);
  });
  for (const img of root.querySelectorAll("img[src]")) {
    if (!img.getAttribute("src").startsWith("data:")) img.setAttribute("src", await window.__saveRes(new URL(img.getAttribute("src"), document.baseURI).href));
  }
  for (const el of root.querySelectorAll("[style*='url(']")) el.setAttribute("style", await inline(el.getAttribute("style"), document.baseURI));
  const st = document.createElement("style");
  st.textContent = css;
  root.querySelector("head").appendChild(st);
  const restore = document.createElement("script");
  restore.textContent = "document.querySelectorAll('[data-st],[data-sl]').forEach(e=>{e.scrollTop=+e.dataset.st||0;e.scrollLeft=+e.dataset.sl||0;})";
  root.querySelector("body").appendChild(restore);
  const html = "<!doctype html>\n" + root.outerHTML;
  const r = await fetch("http://127.0.0.1:8765/save?name=" + encodeURIComponent(name), { method: "POST", body: html });
  return await r.text();
};

// 点自助数据集右边步骤栏里写着 text 的那一步
window.__step = (text) => {
  const el = [...document.querySelectorAll("body *")].find((e) => {
    const r = e.getBoundingClientRect();
    return r.x > 1750 && r.y > 120 && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim() === text);
  });
  if (!el) return "没找到 " + text;
  const r = el.getBoundingClientRect();
  const opts = { bubbles: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 };
  for (const t of ["mousedown", "mouseup", "click"]) el.dispatchEvent(new MouseEvent(t, opts));
  return "点了 " + text;
};

// ---------- 记操作（步骤镜 4-7 用）：每做一步之前存一张快照，记下鼠标去哪、做什么 ----------
// 存下的 actions.json 抄进 scenes/steps.js 的 FB_PRICE。拖字段要用 __drag（FineBI 不认普通的拖动）

window.__log = window.__log || [];

// 找写着 text 的可见元素（可限定区域 [x0, y0, x1, y1]），返回 [中心 x, 中心 y, 宽, 高]
window.__at = (text, box) => [...document.querySelectorAll("body *")].filter((e) => {
  const r = e.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return false;
  if (box && !(r.x >= box[0] && r.y >= box[1] && r.x + r.width <= box[2] && r.y + r.height <= box[3])) return false;
  return [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim() === text);
}).map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2), Math.round(r.width), Math.round(r.height)]; });

// 记一步：先存快照 <shot>-NN.html，再记下这一步（kind：click、type、drag；extra 里放 text、tx、ty 等）
window.__act = async (shot, kind, x, y, extra = {}) => {
  const name = `${shot}-${String(window.__log.filter((a) => a.shot === shot).length).padStart(2, "0")}.html`;
  const r = await window.__snap(name);
  window.__log.push({ shot, pic: name.replace(".html", ""), kind, x, y, ...extra });
  return r;
};

// 用合成的鼠标事件把 (fx, fy) 处的字段拖到 (tx, ty)：按下、分 15 步移动、松开
window.__drag = async (fx, fy, tx, ty) => {
  const fire = (el, type, x, y) => el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, buttons: type === "mouseup" ? 0 : 1, view: window }));
  fire(document.elementFromPoint(fx, fy), "mousedown", fx, fy);
  for (let i = 1; i <= 15; i++) {
    const x = fx + ((tx - fx) * i) / 15;
    const y = fy + ((ty - fy) * i) / 15;
    fire(document.elementFromPoint(x, y) || document.body, "mousemove", x, y);
    await new Promise((r) => setTimeout(r, 30));
  }
  fire(document.elementFromPoint(tx, ty), "mouseup", tx, ty);
};

window.__saveLog = async () => (await fetch("http://127.0.0.1:8765/save?name=actions.json", { method: "POST", body: JSON.stringify(window.__log, null, 1) })).text();
