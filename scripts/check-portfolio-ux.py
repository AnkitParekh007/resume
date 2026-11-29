"""Staged portfolio UX checks and review screenshots; no live APIs or analytics."""
import os
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright

root = Path(sys.argv[1]).resolve()
shots = Path(sys.argv[2]).resolve()
shots.mkdir(parents=True, exist_ok=True)
server = ThreadingHTTPServer(("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory=str(root)))
Thread(target=server.serve_forever, daemon=True).start()
origin = f"http://127.0.0.1:{server.server_port}"
headline = "I architect enterprise frontends and turn AI into reliable production systems."
order = ["selected", "work", "focus", "oss", "stack", "approach", "sectors", "education", "courses", "ask", "contact"]

def no_overflow(page, label):
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), label

def shot(page, name):
    page.screenshot(path=str(shots / (name + ".png")), animations="disabled", timeout=20000)

try:
    with sync_playwright() as p:
        executable = os.environ.get("HEADER_BROWSER_EXECUTABLE")
        browser = p.chromium.launch(executable_path=executable) if executable else p.chromium.launch()
        for theme in ("light", "dark"):
            for palette in ("aurora", "graphite", "forest"):
                for width in (390, 1662):
                    context = browser.new_context(viewport={"width":width,"height":900}, color_scheme=theme, reduced_motion="no-preference")
                    context.add_init_script(f"""try {{ localStorage.setItem('theme','{theme}'); localStorage.setItem('portfolio.palette','{palette}'); }} catch {{}}""")
                    page = context.new_page()
                    page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(origin + "/") else route.abort())
                    prefix = f"{palette}-{theme}-{width}"
                    page.goto(origin + "/", wait_until="domcontentloaded")
                    page.wait_for_function("document.querySelector('#neural-circuit')?.dataset.ready === 'true'")
                    page.evaluate("document.documentElement.style.scrollBehavior='auto'")
                    assert page.locator("html").get_attribute("data-palette") == palette
                    assert page.locator("html").get_attribute("data-theme") == theme
                    assert page.locator(".hero .statement").inner_text() == headline
                    assert page.locator("#typed, .hero .statement .sizer").count() == 0
                    assert page.locator(".hero-available").inner_text() == "Available now"
                    assert page.locator(".hero-impact dd:not(.impact-note)").all_inner_texts() == ["11", "7", "~10M"]
                    assert page.locator(".hero .cta a[href$='AnkitParekh_Resume.pdf']").count() == 1
                    assert page.locator(".hero .cta a[href='#contact']").count() == 1
                    assert page.locator(".hero .cta a[href='#selected']").count() == 1
                    assert page.locator(".hero #heroFit").get_attribute("href") == "#ask"
                    assert page.locator("#resume-view > .wrap > section.row, #resume-view > section.close").evaluate_all("(els)=>els.map(e=>e.id)") == order
                    assert page.locator("#toc a").evaluate_all("(els)=>els.map(e=>e.hash.slice(1))") == order
                    assert page.locator("#neural-circuit .nc-right").count() == 0
                    assert page.locator("#neural-circuit .nc-agent").is_visible() == (width >= 1280)
                    no_overflow(page, prefix + " hero")
                    assert page.locator(".credential-picks a").count() == 4
                    assert page.locator(".utility-dock > #tocBtn").count() == 1
                    assert page.locator(".utility-dock > #askLaunch").count() == 1
                    # Exercise the visual dock without contacting the real AI service.
                    page.locator("#askLaunch").evaluate("(el)=>el.hidden=false")
                    assert page.locator("#askLaunch").is_visible()
                    page.mouse.move(width/2, 30)
                    assert page.locator(".ask-launch-label").evaluate("(el)=>getComputedStyle(el).visibility==='hidden'")
                    if width < 1536:
                        first=page.locator("#tocBtn").bounding_box()
                        second=page.locator("#askLaunch").bounding_box()
                        assert first and second and first["y"]+first["height"] <= second["y"]
                    no_overflow(page, prefix + " dock")
                    shot(page, prefix + "-home")
                    page.locator("#askLaunch").evaluate("(el)=>el.hidden=true")
                    if width >= 1280 and theme == "light" and palette == "aurora":
                        page.locator("[data-site-theme]").click()
                        picker = page.get_by_role("dialog", name="Theme settings")
                        picker.locator('input[name="portfolio-robot-motion"][value="off"] + span').click()
                        page.wait_for_function("document.documentElement.dataset.robotMotion==='off' && document.querySelector('#neural-circuit').dataset.motion==='static'")
                        assert not page.locator("#neural-circuit .nc-agent").is_visible()
                        assert page.evaluate("localStorage.getItem('portfolio.robotMotion')") == "off"
                        picker.locator('input[name="portfolio-robot-motion"][value="system"] + span').click()
                        page.wait_for_function("document.documentElement.dataset.robotMotion==='system' && document.querySelector('#neural-circuit').dataset.motion==='scroll'")
                        page.keyboard.press("Escape")
                        assert page.locator("#neural-circuit .nc-agent").is_visible()
                    cases = page.locator("#selected details.case-study")
                    assert cases.count() == 3
                    for case in cases.all():
                        summary = case.locator("summary")
                        summary.focus()
                        summary.press("Enter")
                        assert case.get_attribute("open") is not None
                        assert case.locator("dt").all_inner_texts() == ["Business problem","Architecture & trade-offs","My contribution","Outcome & evidence"]
                        assert case.locator("dd").count() == 4
                        assert case.locator(".case-flow > li").count() >= 3
                        no_overflow(page, prefix + " case")
                        summary.press("Enter")
                        assert case.get_attribute("open") is None
                    cases.first.locator("summary").evaluate("(el)=>el.click()")
                    page.locator("#selected h2").evaluate("(el)=>el.scrollIntoView({block:'start',behavior:'instant'})")
                    shot(page, prefix + "-case")
                    assert page.locator("#work ul.kr > li").count() == 20
                    assert page.locator("#stack .tech-ai-grid > li").count() == 16
                    assert page.locator("#stack .tech-domain-grid > li").count() == 42
                    page.goto(origin + "/open-source-projects/", wait_until="domcontentloaded")
                    page.wait_for_function("document.querySelector('#filter-status').textContent.includes('8')")
                    assert page.locator(".opening a[href='#featured']").count() >= 1
                    assert page.locator("#project-grids article.project").count() == 8
                    search = page.locator("#project-search")
                    search.fill("ngx-copilot-platform")
                    assert page.locator("#filter-status").inner_text() == "1 project shown"
                    assert page.locator("#project-grids article.project:visible").count() == 1
                    search.fill("no-match-portfolio-fixture-9876")
                    assert page.locator("#project-empty").is_visible()
                    assert page.locator("#project-grids article.project:visible").count() == 0
                    search.fill("")
                    assert page.locator("#filter-status").inner_text() == "8 projects shown"
                    assert not page.locator("#project-empty").is_visible()
                    page.locator("#featured").evaluate("(el)=>el.scrollIntoView({block:'start',behavior:'instant'})")
                    no_overflow(page, prefix + " projects")
                    shot(page, prefix + "-projects")
                    page.goto(origin + "/blog/", wait_until="domcontentloaded")
                    assert page.locator("h1").inner_text() == "Blog"
                    assert page.locator(".cards > .blog-featured").count() == 1
                    assert page.locator("header [data-site-theme]").count() == 1
                    assert page.locator("#theme").count() == 0
                    assert page.locator("html").get_attribute("data-palette") == palette
                    assert page.locator("html").get_attribute("data-theme") == theme
                    no_overflow(page, prefix + " blog")
                    page.locator("#latest").evaluate("(el)=>el.scrollIntoView({block:'start',behavior:'instant'})")
                    shot(page, prefix + "-blog")
                    print("PASS", prefix, "hero, evidence, keyboard disclosures, projects, staged blog", flush=True)
                    context.close()
        browser.close()
finally:
    server.shutdown()
    server.server_close()
