"""Render the default share image. Run: python3 scripts/og/render.py (needs `npm ci` and Playwright)."""
import io
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
with sync_playwright() as p:
    b = p.chromium.launch()
    page = b.new_page(viewport={"width": 1200, "height": 630})
    page.goto((ROOT / "scripts/og/og-default.html").as_uri())
    page.evaluate("document.fonts.ready")
    png = page.screenshot()
    b.close()
Image.open(io.BytesIO(png)).convert("RGB").save(ROOT / "site-public/img/og-default.jpg", quality=90, optimize=True, progressive=True)
