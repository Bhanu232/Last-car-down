"""usage: shots.py page.html out.png WxH 'json list of {js, name}' -> contact sheet"""

import sys, json, asyncio, http.server, threading, functools, os, io
from playwright.async_api import async_playwright
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")


class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(s, *a):
        pass


def serve():
    s = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Q, directory=ROOT))
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s.server_address[1]


async def main(page, out, size, setup, shots, cols):
    w, h = map(int, size.split("x"))
    port = serve()
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--ignore-gpu-blocklist", "--enable-webgl"])
        pg = await b.new_page(viewport=dict(width=w, height=h))
        pg.on(
            "console", lambda m: print("[console]", m.text[:1500]) if m.type in ("error", "warning") else None
        )
        pg.on("pageerror", lambda e: print("[pageerror]", str(e)[:1500]))
        await pg.goto(f"http://127.0.0.1:{port}/{page}")
        await pg.wait_for_function("window.ready", timeout=120000)
        for s in setup:
            print(s[:60], await pg.evaluate(s))
        ims = []
        for s in shots:
            r = await pg.evaluate(
                f'(async()=>{{const r=await shot({json.dumps(s)}); const c=document.querySelector("canvas"); return [r,c.toDataURL("image/png")]}})()'
            )
            import base64

            ims.append(Image.open(io.BytesIO(base64.b64decode(r[1].split(",")[1]))).convert("RGB"))
        rows = -(-len(ims) // cols)
        S = Image.new("RGB", (w * cols, h * rows))
        [S.paste(im, ((i % cols) * w, (i // cols) * h)) for i, im in enumerate(ims)]
        S.save(out)
        print("saved", out, S.size)
        await b.close()


if __name__ == "__main__":
    a = json.load(open(sys.argv[1]))
    asyncio.run(main(a["page"], a["out"], a["size"], a.get("setup", []), a["shots"], a.get("cols", 4)))
