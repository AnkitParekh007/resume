"""Browser regression checks for the portfolio header; no live API calls."""
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
server = ThreadingHTTPServer(("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory=str(root)))
Thread(target=server.serve_forever, daemon=True).start()
origin = f"http://127.0.0.1:{server.server_port}"
labels = ["Experience", "Selected work", "Open Source Projects", "Engineering Insights",
          "Skills", "Contact", "Ask my agent"]

try:
    with sync_playwright() as p:
        executable = os.environ.get("HEADER_BROWSER_EXECUTABLE")
        browser = p.chromium.launch(executable_path=executable) if executable else p.chromium.launch()
        for theme in ("light", "dark"):
            page = browser.new_page(color_scheme=theme)
            page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(origin + "/") else route.abort())
            for width in (320, 360, 390, 414, 768, 1024, 1199, 1200, 1280, 1440, 1920):
                page.set_viewport_size({"width": width, "height": 800})
                page.goto(origin + "/", wait_until="domcontentloaded")
                toggle = page.locator("#navToggle")
                nav = page.locator("#siteNav")
                header = page.locator("header.top")
                page.wait_for_function("document.querySelector('header.top').classList.contains('nav-ready')")
                # Exercise the full navigation without depending on the external agent API.
                page.locator("#askNav").evaluate("(el) => el.hidden = false")
                assert abs(header.bounding_box()["width"] - width) < 1, (theme, width, "header width")
                assert header.bounding_box()["height"] <= 66, (theme, width, "header height")
                assert page.locator("header.top .btn-theme").is_visible()
                if width < 1200:
                    assert toggle.is_visible() and not nav.is_visible()
                    toggle.click()
                    assert nav.is_visible() and toggle.get_attribute("aria-expanded") == "true"
                else:
                    assert not toggle.is_visible() and nav.is_visible()
                links = nav.locator(":scope > a")
                assert [x.strip() for x in links.all_inner_texts()] == labels, (theme, width, "labels")
                for item in nav.locator(":scope > a, :scope > .res").all():
                    b = item.bounding_box()
                    assert b and b["x"] >= -1 and b["x"] + b["width"] <= width + 1, (theme, width, item.inner_text(), b)
                    assert item.evaluate("(el) => el.scrollWidth <= el.clientWidth + 1"), (theme, width, "clipped label")
                if width >= 1200:
                    ys = [el.bounding_box()["y"] for el in links.all()]
                    assert max(ys) - min(ys) < 2, (theme, width, "wrapped desktop links")
                page.locator("#resBtn").click()
                assert page.locator("#resMenu").is_visible()
                assert page.locator("#resMenu a").all_inner_texts() == ["PDF", "Word"]
                page.keyboard.press("Escape")
                assert not page.locator("#resMenu").is_visible()
                if width < 1200:
                    assert nav.is_visible()
                    page.keyboard.press("Escape")
                    assert not nav.is_visible() and toggle.get_attribute("aria-expanded") == "false"
                    assert toggle.evaluate("(el) => el === document.activeElement")
                    toggle.click()
                    page.locator("#siteNav a[href='#work']").click()
                    assert not nav.is_visible()
                    toggle.click()
                    page.set_viewport_size({"width": 1440, "height": 800})
                    assert nav.is_visible() and not toggle.is_visible()
                    page.set_viewport_size({"width": width, "height": 800})
                    page.wait_for_function("document.querySelector('#navToggle').getAttribute('aria-expanded') === 'false'")
                    assert not nav.is_visible()
                print(f"PASS {theme} {width}px", flush=True)
            page.close()
        browser.close()
finally:
    server.shutdown()
    server.server_close()
