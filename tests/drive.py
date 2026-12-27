"""Opens the real page with the 3D library and fonts served from disk, and hands back a driver."""

import sys, os, json, asyncio, base64, io

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from shots import serve
from playwright.async_api import async_playwright
from PIL import Image

NM = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "node_modules")
FONT = (
    """@font-face{font-family:Federo;src:url(https://fonts.gstatic.com/x/federo/files/federo-latin-400-normal.woff2)}"""
    + "".join(
        f"@font-face{{font-family:'Alegreya Sans';font-weight:{w};font-style:{st};src:url(https://fonts.gstatic.com/x/alegreya-sans/files/alegreya-sans-latin-{w}-{st}.woff2)}}"
        for w, st in ((400, "normal"), (500, "normal"), (700, "normal"), (400, "italic"), (500, "italic"))
    )
)
DRV = """
window.T={
 async run(until,max=60,dt=1/20){ const g=game; let t=0; while(t<max){ g.step(dt); for(let i=0;i<14;i++) await null; if(until&&until()) return t; t+=dt; } return -1; },
 plan(list){ const q=list.slice(); game.ui.choose=async(p,L)=>{ const w=q.shift(); const o=(typeof w==='number'?L[w]:L.find(x=>x.id===w))||L[0]; T.last={q:p,L:L.map(x=>x.t+(x.s?' | '+x.s:'')),pick:o.id}; T.asked=(T.asked||0)+1; return o; }; },
 auto(){ const g=game; g.listen=async o=>{ g.log.push('~'+o.id); g.mode='scene'; g.me.pose='listen'; g.humTo=.8; if(o.cam) g.cut({p:o.cam,l:o.at,fov:34,dof:1.2}); await g.wait(.6); }; },
 skip(){ if(game.ui.adv){ const t=game.ui.typing; if(t) t.n=1e9; game.step(1/30); game.ui.advance(true);} },
 shot(){ game.render(); return document.getElementById('view').toDataURL('image/jpeg',.9); }
};"""


async def open_page(p, w=1280, h=720, touch=False, dpr=1):
    port = serve()
    b = await p.chromium.launch(
        args=["--ignore-gpu-blocklist", "--enable-webgl", "--autoplay-policy=no-user-gesture-required"]
    )
    cx = await b.new_context(
        viewport=dict(width=w, height=h), has_touch=touch, is_mobile=touch, device_scale_factor=dpr
    )
    pg = await cx.new_page()

    async def cdn(r):
        u = r.request.url
        if "cdn.jsdelivr.net/npm/three@" in u:
            await r.fulfill(
                path=os.path.join(NM, "three", u.split("three@0.186.1/")[1]),
                content_type="text/javascript",
                headers={"access-control-allow-origin": "*"},
            )
        elif "fonts.googleapis" in u:
            await r.fulfill(body=FONT, content_type="text/css")
        elif "fonts.gstatic.com/x/" in u:
            await r.fulfill(
                path=os.path.join(NM, "@fontsource", u.split("/x/")[1]),
                content_type="font/woff2",
                headers={"access-control-allow-origin": "*"},
            )
        else:
            await r.abort()

    await cx.route(lambda u: not u.startswith("http://127.0.0.1"), cdn)
    await cx.add_init_script("self.__TEST__=1;")
    pg.on(
        "console",
        lambda m: (
            print("[console]", m.type, m.text[:900])
            if m.type in ("error", "warning") and "GPU stall" not in m.text
            else None
        ),
    )
    pg.on("pageerror", lambda e: print("[pageerror]", str(e)[:1800]))
    await pg.goto(f"http://127.0.0.1:{port}/site/index.html")
    await pg.wait_for_function('window.ready||!document.getElementById("err").hidden', timeout=180000)
    if not await pg.evaluate("!!window.ready"):
        print("FAILED:", await pg.inner_text("#errmsg"))
    await pg.evaluate(DRV)
    return b, pg


async def snap(pg, path):
    await pg.evaluate("game.render()")
    await pg.screenshot(path=path)
