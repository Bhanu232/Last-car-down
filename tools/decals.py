import os
import tempfile
import asyncio, sys, os

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "tests"))
from shots import serve
from playwright.async_api import async_playwright
from PIL import Image


async def main():
    port = serve()
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page(viewport=dict(width=2048, height=2048))
        pg.on("pageerror", lambda e: print(e))
        await pg.goto(f"http://127.0.0.1:{port}/tools/decals.html")
        await pg.wait_for_function("window.ready")
        await pg.wait_for_timeout(500)
        await pg.screenshot(path=os.path.join(tempfile.gettempdir(), "decals.png"))
        await b.close()
    im = Image.open(os.path.join(tempfile.gettempdir(), "decals.png")).convert("RGB")
    im.save(
        os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "site", "tex", "decals.jpg"),
        quality=86,
    )
    im.resize((1400, 1400), Image.LANCZOS).save(os.path.join(tempfile.gettempdir(), "decals_s.png"))


asyncio.run(main())
