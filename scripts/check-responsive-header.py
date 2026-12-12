"""Browser regression checks for the portfolio header; no live API calls."""
import os
import shutil
import subprocess
import tempfile
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
server = ThreadingHTTPServer(("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory=str(root)))
Thread(target=server.serve_forever, daemon=True).start()
origin = f"http://127.0.0.1:{server.server_port}"
labels = ["Experience", "Selected work", "Open Source Projects", "Blog",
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
                # Layout assertions must not sample different scroll positions during smooth anchor navigation.
                # Timeline behavior is exercised separately below with explicit instant scroll offsets.
                page.evaluate("document.documentElement.style.scrollBehavior = 'auto'")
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
                # Contextual navigation: all four destinations, separate click targets and no clipping.
                grid = page.locator("#oss .explore-grid")
                cards = grid.locator(".explore-card")
                assert cards.count() == 2
                group = page.locator("#oss .explore-group")
                assert group.get_attribute("aria-labelledby") == "explore-label"
                assert page.locator("#explore-label").inner_text().lower() == "explore more"
                featured, group_box = page.locator("#oss .feat, #oss .explore-group").evaluate_all(
                    "(els) => els.map(el => el.getBoundingClientRect().toJSON())")
                assert group_box["y"] - featured["y"] - featured["height"] >= 27, (theme, width, "destination separation")
                styles = cards.evaluate_all("(els) => els.map(el => { const s = getComputedStyle(el); return [s.backgroundColor, s.borderInlineStartWidth, s.borderInlineStartColor]; })")
                assert styles[0][0] != styles[1][0] and styles[0][2] != styles[1][2], (theme, width, "distinct accents")
                assert all(s[1] == "3px" for s in styles), (theme, width, "accent rail")
                assert grid.locator("a").evaluate_all("(links) => links.map(a => a.getAttribute('href'))") == [
                    "/open-source-projects/", "https://ankitparekh007.github.io/ngx-copilot-platform/",
                    "https://github.com/AnkitParekh007", "/blog/"]
                first, second = cards.evaluate_all("(els) => els.map(el => el.getBoundingClientRect().toJSON())")
                if width <= 1050:
                    assert second["y"] >= first["y"] + first["height"], (theme, width, "stacked cards")
                else:
                    assert abs(first["y"] - second["y"]) < 2 and second["x"] >= first["x"] + first["width"], (theme, width, "side by side cards")
                for item in grid.locator(".explore-card, .explore-copy, .explore-actions a").all():
                    b = item.bounding_box()
                    assert b["x"] >= 0 and b["x"] + b["width"] <= width + 1, (theme, width, "explore overflow", b)
                    assert item.evaluate("(el) => el.scrollWidth <= el.clientWidth + 1"), (theme, width, "explore clipping")
                for link in grid.locator("a").all():
                    link.focus()
                    assert link.evaluate("(el) => document.activeElement === el")
                    link.click(trial=True)
                # Sector tabs: valid accessible relationships and keyboard selection.
                sector = page.get_by_role("tablist", name="Industry sectors")
                tabs = sector.get_by_role("tab")
                assert tabs.count() == 5
                tabs.first.focus()
                for key, selected in (("ArrowDown", 1), ("End", 4), ("ArrowDown", 0), ("ArrowUp", 4), ("Home", 0)):
                    page.keyboard.press(key)
                    assert tabs.nth(selected).get_attribute("aria-selected") == "true"
                    assert tabs.nth(selected).evaluate("(el) => el === document.activeElement")
                    assert tabs.nth(selected).get_attribute("tabindex") == "0"
                    assert sector.locator('[role=tab][tabindex="0"]').count() == 1
                    panel = page.get_by_role("tabpanel")
                    assert panel.count() == 1 and panel.is_visible()
                    assert panel.get_attribute("id") == tabs.nth(selected).get_attribute("aria-controls")
                    assert panel.get_attribute("aria-labelledby") == tabs.nth(selected).get_attribute("id")
                page.keyboard.press("Tab")
                assert page.get_by_role("tabpanel").evaluate("(el) => el === document.activeElement")
                for badge in page.locator(".cs-shelves .cr-mark.lc, .cs-shelves .cr-mark.hf, .cs-shelves .cr-mark.gg, .cs-shelves .cr-mark.leet, .cs-shelves .cr-mark.hr, .cs-shelves .cr-mark.gfg").all():
                    assert badge.evaluate("""el => {
                        const luminance = color => {
                            // color-mix() computes to color(srgb r g b) with 0-1 channels; rgb() uses 0-255.
                            const scale = color.startsWith("color(") ? 1 : 255;
                            const rgb = color.match(/[\\d.]+/g).slice(0, 3).map(n => Number(n) / scale);
                            const linear = rgb.map(n => n <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4);
                            return linear[0] * .2126 + linear[1] * .7152 + linear[2] * .0722;
                        };
                        const fg = luminance(getComputedStyle(el.querySelector('span')).color);
                        const bg = luminance(getComputedStyle(el).backgroundColor);
                        return (Math.max(fg,bg) + .05) / (Math.min(fg,bg) + .05) >= 4.5;
                    }""")
                # Theme picker must fit the screen and remain usable at every header breakpoint.
                trigger = page.locator("[data-site-theme]")
                trigger.click()
                picker = page.get_by_role("dialog", name="Theme settings")
                assert picker.is_visible()
                assert trigger.get_attribute("aria-expanded") == "true"
                assert picker.get_by_role("radio").count() == 6
                pb = picker.bounding_box()
                assert pb["x"] >= 0 and pb["x"] + pb["width"] <= width + 1, (theme, width, "theme picker overflow")
                assert pb["y"] >= 0 and pb["y"] + pb["height"] <= 801, (theme, width, "theme picker height")
                assert picker.locator('input[name="portfolio-mode"][value="system"]').is_checked()
                assert picker.locator('input[name="portfolio-palette"][value="aurora"]').is_checked()
                original = page.locator("html").evaluate("(el) => getComputedStyle(el).getPropertyValue('--paper').trim()")
                for mode in ("light", "dark"):
                    picker.locator(f'input[name="portfolio-mode"][value="{mode}"] + span').click()
                    for palette in ("graphite", "forest", "aurora"):
                        picker.locator(f'input[name="portfolio-palette"][value="{palette}"] + span').click()
                        assert page.locator("html").get_attribute("data-theme") == mode
                        assert page.locator("html").get_attribute("data-palette") == palette
                        if palette != "aurora":
                            assert page.locator("html").evaluate("(el) => getComputedStyle(el).getPropertyValue('--paper').trim()") != original
                picker.locator('input[name="portfolio-mode"][value="system"] + span').click()
                assert page.locator("html").get_attribute("data-theme") == theme
                page.keyboard.press("Escape")
                assert not picker.is_visible() and trigger.get_attribute("aria-expanded") == "false"
                assert trigger.evaluate("(el) => el === document.activeElement")
                trigger.click()
                assert picker.is_visible()
                trigger.click()
                assert not picker.is_visible()
                # Reveal only the existing local markup; never call the production agent API.
                page.locator("#ask").evaluate("(el) => el.hidden = false")
                agent_cards = page.locator("#ask .ask-grid > .ask-card")
                assert agent_cards.count() == 2
                left, right = agent_cards.evaluate_all("(els) => els.map(el => el.getBoundingClientRect().toJSON())")
                if width > 860:
                    assert abs(left["y"] - right["y"]) < 1, (theme, width, "agent card alignment")
                    assert abs(left["height"] - right["height"]) < 1, (theme, width, "unequal agent card heights")
                    chat_button = page.locator("#askOpen").bounding_box()
                    fit_button = page.locator("#jdSubmit").bounding_box()
                    assert abs(chat_button["y"] + chat_button["height"] - fit_button["y"] - fit_button["height"]) < 1, (theme, width, "agent action alignment")
                    assert page.locator("#jdText").bounding_box()["height"] >= 150
                else:
                    assert right["y"] >= left["y"] + left["height"], (theme, width, "stacked agent cards")
                how = page.locator("#ask .ask-how")
                principles = how.locator(":scope > li")
                assert principles.count() == 4
                assert principles.locator("b").all_inner_texts() == ["Grounded", "Evidence labelled", "Gaps stated", "Private"]
                assert principles.locator(".ask-how-icon").count() == 4
                available = page.locator(".ask-how-section").bounding_box()["width"]
                expected = 4 if available >= 720 else 2 if available >= 400 else 1
                boxes = principles.evaluate_all("(els) => els.map(el => el.getBoundingClientRect().toJSON())")
                assert sum(abs(b["y"] - boxes[0]["y"]) < 1 for b in boxes) == expected, (theme, width, available, "principle columns")
                assert max(b["width"] for b in boxes) - min(b["width"] for b in boxes) < 1, (theme, width, "unequal principle widths")
                for item, b in zip(principles.all(), boxes):
                    assert b["x"] >= 0 and b["x"] + b["width"] <= width + 1, (theme, width, "principle overflow")
                    assert item.evaluate("(el) => el.scrollWidth <= el.clientWidth + 1"), (theme, width, "principle clipping")
                if expected == 4:
                    assert max(b["height"] for b in boxes) - min(b["height"] for b in boxes) < 1, (theme, width, "unequal card heights")
                # The hybrid catalogue preserves all skills and brand icons, with no partial desktop row.
                stack = page.locator("#stack .tech-stack")
                assert stack.is_visible()
                assert stack.locator(".tech-ai-grid > li").count() == 16
                assert stack.locator(".tech-ai-credential").count() == 3
                assert stack.locator(".tech-ai-grid > li").filter(has_text="SSE streaming").count() == 0
                assert stack.locator(".tech-domain").count() == 6
                assert stack.locator(".tech-domain-grid > li").count() == 42
                assert stack.locator(".tech-engineering-title").inner_text() == "Engineering Stack"
                assert page.locator("#stack .s-live").inner_text() == "Available now"
                assert page.locator("#stack .ways > li").count() == 5
                expected_cols = 4 if stack.bounding_box()["width"] >= 490 else 2
                for skill_grid in stack.locator(".tech-ai-grid, .tech-domain-grid").all():
                    items = skill_grid.locator(":scope > li")
                    bounds = items.evaluate_all("(els) => els.map(el => el.getBoundingClientRect().toJSON())")
                    assert sum(abs(b["y"] - bounds[0]["y"]) < 1 for b in bounds) == expected_cols, (theme, width, "skill columns")
                    grid_box = skill_grid.bounding_box()
                    rows = []
                    for b in bounds:
                        if not rows or abs(b["y"] - rows[-1][0]["y"]) >= 1:
                            rows.append([])
                        rows[-1].append(b)
                    for row in rows:
                        assert max(b["width"] for b in row) - min(b["width"] for b in row) < 1, (theme, width, "unequal skill widths within row")
                        assert abs(row[0]["x"] - grid_box["x"]) < 1
                        assert abs(row[-1]["x"] + row[-1]["width"] - grid_box["x"] - grid_box["width"]) < 1, (theme, width, "unused row width")
                    for item, b in zip(items.all(), bounds):
                        assert item.locator("svg use").count() == 1
                        assert item.locator("svg use").evaluate("(el) => !!document.querySelector(el.getAttribute('href'))")
                        assert b["x"] >= 0 and b["x"] + b["width"] <= width + 1
                        assert item.evaluate("(el) => el.scrollWidth <= el.clientWidth + 1"), (theme, width, "skill clipping")
                # Scroll rail tracks actual milestone geometry, including after detail expansion.
                rail = page.locator("#work .c-rail")
                page.wait_for_function("document.querySelector('#work .c-rail').hasAttribute('data-scroll-timeline')")
                assert rail.locator(":scope > .c-item").count() == 4
                # Check every Key results list, including collapsed experience entries.
                result_lists = rail.locator("ul.kr")
                assert result_lists.count() == 4
                assert [lst.locator(":scope > li").count() for lst in result_lists.all()] == [7, 4, 4, 5]
                for lst in result_lists.all():
                    details = lst.locator("..")
                    was_open = details.get_attribute("open") is not None
                    if not was_open:
                        details.locator("summary").evaluate("(el) => el.click()")
                    assert lst.is_visible()
                    assert lst.evaluate("""(list) => {
                        const style = getComputedStyle(list);
                        const bounds = list.getBoundingClientRect();
                        return parseFloat(style.rowGap) >= 9 && [...list.children].every(li => {
                            const item = getComputedStyle(li), marker = getComputedStyle(li, '::before');
                            const r = li.getBoundingClientRect();
                            return marker.content !== 'none' && marker.borderRadius === '50%' &&
                                marker.width === '8px' && marker.height === '8px' &&
                                marker.boxShadow !== 'none' && parseFloat(item.paddingInlineStart) >= 22 &&
                                r.left >= bounds.left - 1 && r.right <= bounds.right + 1 &&
                                li.scrollWidth <= li.clientWidth + 1;
                        });
                    }"""), (theme, width, "rounded Key results bullets")
                    if not was_open:
                        details.locator("summary").evaluate("(el) => el.click()")
                    assert (details.get_attribute("open") is not None) == was_open
                page.evaluate("window.scrollTo({top:0,behavior:'instant'})")
                page.wait_for_function("Number(document.querySelector('#work .c-rail').style.getPropertyValue('--timeline-progress')) === 0")
                page.evaluate("""() => { const d=document.querySelector('#work .c-item:last-child .c-dot'); const r=d.getBoundingClientRect(); window.scrollTo({top:window.scrollY+r.top+r.height/2-window.innerHeight*.45,behavior:'instant'}); }""")
                page.wait_for_function("Number(document.querySelector('#work .c-rail').style.getPropertyValue('--timeline-progress')) === 1")
                assert rail.locator(".c-item.is-reached").count() == 4
                assert rail.locator(".c-item.is-current").count() == 1
                assert rail.locator(".c-item:last-child").evaluate("(el) => el.classList.contains('is-current')")
                detail = rail.locator(":scope > .c-item").nth(1).locator("details")
                detail.locator("summary").evaluate("(el) => el.click()")
                assert detail.get_attribute("open") is not None
                detail.locator("summary").evaluate("(el) => el.click()")
                page.emulate_media(reduced_motion="reduce")
                page.wait_for_function("Number(document.querySelector('#work .c-rail').style.getPropertyValue('--timeline-progress')) === 1 && !document.querySelector('#work .c-item.is-current')")
                assert rail.locator(".c-item.is-current").count() == 0
                assert rail.locator(":scope > .c-item > article").count() == 4
                page.emulate_media(reduced_motion="no-preference")
                assert stack.locator(".tech-domain-grid > li").filter(has_text="FastAPI").count() == 1
                assert stack.locator(".tech-domain-grid > li").filter(has_text="OAuth").count() == 1
                # The decorative circuit must never change reading layout or intercept interactions.
                circuit = page.locator("#neural-circuit")
                page.wait_for_function("document.querySelector('#neural-circuit')?.dataset.ready === 'true'")
                assert circuit.get_attribute("aria-hidden") == "true"
                assert circuit.evaluate("(el) => getComputedStyle(el).pointerEvents === 'none'")
                assert circuit.locator(".nc-agent").count() == 1
                assert circuit.locator(".nc-speech").count() == 1
                # No right-hand decoration may exist, even as a hidden SVG group.
                assert circuit.locator(".nc-right, .nc-module, .nc-modbox").count() == 0
                assert circuit.locator("svg > :not(defs)").count() == 1
                assert circuit.locator("svg > .nc-left[clip-path='url(#nc-left-clip)']").count() == 1
                assert circuit.locator("svg > defs > #nc-left-clip rect").evaluate("""(clip) => {
                    const r=document.querySelector('.hero .wrap').getBoundingClientRect();
                    const left=r.left+parseFloat(getComputedStyle(document.querySelector('.hero .wrap')).paddingLeft);
                    const base=document.querySelector('#resume-view').getBoundingClientRect();
                    return Number(clip.getAttribute('x'))>=0 &&
                        base.left+Number(clip.getAttribute('x'))+Number(clip.getAttribute('width'))<=left+1;
                }"""), (theme, width, "all circuit painting restricted to left gutter")
                expected_opacity = .26 if width <= 760 else .35
                assert all(abs(float(o) - expected_opacity) < .001 for o in circuit.locator(".nc-ambient").evaluate_all("(els) => els.map(el => getComputedStyle(el).opacity)"))
                assert circuit.locator(".nc-robot-visual").evaluate("(el) => Number(getComputedStyle(el).opacity) <= .96")
                assert circuit.locator(".nc-speech").evaluate("""(el) => {
                    const style=getComputedStyle(el), rect=el.querySelector('rect');
                    const stops=[...document.querySelectorAll('#nc-speech-gradient stop')];
                    return el.parentElement.lastElementChild===el &&
                        el.parentElement.previousElementSibling.classList.contains('nc-ambient') &&
                        Number(style.opacity)===1 && Number(getComputedStyle(el.parentElement).opacity)===1 &&
                        Number(getComputedStyle(rect).fillOpacity)===1 &&
                        Number(getComputedStyle(el.querySelector('path')).fillOpacity)===1 &&
                        stops.length===2 && stops.every(s=>Number(getComputedStyle(s).stopOpacity)===1);
                }"""), (theme, width, "speech must paint opaque above connector")
                assert circuit.locator(".nc-speech").evaluate("(el) => el.parentElement.classList.contains('nc-agent')")
                assert circuit.locator(".nc-left").is_visible() == (width >= 1280)
                assert circuit.locator(".nc-agent").is_visible() == (width >= 1280)
                assert circuit.locator(".nc-checkpoint").first.is_visible() == (width >= 1280)
                assert circuit.locator(".nc-checkpoint").count() == 12, (theme, width, "left checkpoint count")
                assert circuit.locator(".nc-route").evaluate("(el) => el.getTotalLength() > 0")
                page.evaluate("window.scrollTo({top:0,behavior:'instant'})")
                page.wait_for_function("Number(document.querySelector('#neural-circuit').dataset.progress) === 0 && document.querySelector('#neural-circuit').dataset.motion === 'scroll'")
                start = circuit.locator(".nc-agent").get_attribute("transform")
                page.evaluate("window.scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'})")
                page.wait_for_function("Number(document.querySelector('#neural-circuit').dataset.progress) >= .999")
                assert circuit.locator(".nc-checkpoint.is-active").count() == 12
                assert circuit.locator(".nc-right, .nc-module, .nc-modbox").count() == 0
                assert circuit.locator(".nc-agent").get_attribute("transform") != start
                assert circuit.locator(".nc-speech text").text_content() == "DEPLOY"
                assert circuit.locator(".nc-speech").is_visible() == (width >= 1280)
                assert circuit.locator(".nc-speech").evaluate("""(el) => {
                    const r = el.getBoundingClientRect(), wrap = document.querySelector('.hero .wrap');
                    const w = wrap.getBoundingClientRect(), left = w.left + parseFloat(getComputedStyle(wrap).paddingLeft);
                    return getComputedStyle(el).visibility === 'hidden' || getComputedStyle(el).display === 'none' || (r.left >= -1 && r.right <= left + 1);
                }"""), (theme, width, "speech gutter overlap")

                page.evaluate("window.scrollTo({top:0,behavior:'instant'})")
                page.wait_for_function("Number(document.querySelector('#neural-circuit').dataset.progress) === 0")
                assert circuit.locator(".nc-checkpoint.is-active").count() < 12
                assert circuit.locator(".nc-agent").get_attribute("transform") == start
                stage = circuit.get_attribute("data-stage")
                assert circuit.locator(".nc-speech text").text_content() == ("INPUT" if stage == "INTENT" else stage)

                # Exercise the whole scroll route in both directions, not just the endpoints.
                # Allow one pixel for browser rounding and one for the painted stroke.
                if width >= 1280:
                    page.mouse.move(width/2, 30)
                    # Only the outer bends move right; inner bends and entry remain fixed.
                    assert circuit.locator(".nc-route").evaluate("""(route) => {
                        const clip = document.querySelector('#nc-left-clip rect');
                        const start = Number(clip.getAttribute('x'));
                        const span = Math.max(18, Number(clip.getAttribute('width')));
                        const radius = span >= 72 ? 17 : 8;
                        const clamp = (v) => Math.max(radius, Math.min(span-radius, v));
                        const box = route.getBBox();
                        const lo=start+clamp(span*.33), hi=start+clamp(span*.66);
                        const originalLo=start+clamp(span*.19);
                        const anchors=[...document.querySelectorAll('.nc-checkpoint circle')];
                        return lo >= originalLo && (span < 72 || lo > originalLo) &&
                            Math.abs(box.x-lo) < .1 &&
                            Math.abs(box.x+box.width-hi) < .1 &&
                            Math.abs(route.getPointAtLength(0).x-(originalLo+hi)/2) < .1 &&
                            anchors.length === 12 && anchors.every((node,i) =>
                                Math.abs(Number(node.getAttribute('cx'))-(i%2?hi:lo)) < .1);
                    }"""), (theme,width,"selective outer bend inset")
                    fractions = [i/12 for i in range(13)]
                    for fraction in fractions + fractions[-2::-1]:
                        page.evaluate("(p) => window.scrollTo({top:p*(document.documentElement.scrollHeight-innerHeight),behavior:'instant'})", fraction)
                        page.wait_for_function("""p => {
                            const l=document.querySelector('#neural-circuit');
                            return Math.abs(Number(l.dataset.progress)-p)<.001 &&
                                l.dataset.agentHover==='false';
                        }""", arg=fraction)
                        # Both geometry and actual transformed SVG bounds must stay clear.
                        gaps = circuit.evaluate("""(layer) => {
                            const wrap=document.querySelector('.hero .wrap'), base=document.querySelector('#resume-view');
                            const edge=wrap.getBoundingClientRect().left+parseFloat(getComputedStyle(wrap).paddingLeft);
                            const clip=layer.querySelector('#nc-left-clip rect'), matrix=layer.querySelector('svg').getScreenCTM();
                            const right=matrix.e+(Number(clip.getAttribute('x'))+Number(clip.getAttribute('width')))*matrix.a;
                            const bounds=sel=>layer.querySelector(sel).getBoundingClientRect();
                            return {clip:edge-right,rail:edge-bounds('.nc-route').right,
                                face:edge-bounds('.nc-face').right,bubble:edge-bounds('.nc-speech').right};
                        }""")
                        assert all(gap >= 23 for gap in gaps.values()), (theme,width,fraction,"scroll clearance",gaps)
                    page.wait_for_function("Number(document.querySelector('#neural-circuit').dataset.progress) === 0")
                # Real pointer movement activates the face and gradient without intercepting any clicks.
                face = circuit.locator(".nc-face")
                assert face.evaluate("(el) => getComputedStyle(el).pointerEvents === 'none'")
                if width >= 1280:
                    page.mouse.move(width/2, 30)
                    page.wait_for_function("document.querySelector('#neural-circuit').dataset.agentHover === 'false' && Math.abs(Number(getComputedStyle(document.querySelector('.nc-robot-visual')).opacity)-.35)<.01")
                    idle_scale = float(circuit.locator(".nc-agent").get_attribute("data-face-scale"))
                    page.wait_for_function("""() => { const f=document.querySelector('.nc-face'); return f.getAnimations().length === 0; }""")
                    fb = face.bounding_box()
                    assert fb and fb["width"] > 0 and fb["height"] > 0
                    page.mouse.move(fb["x"] + fb["width"]/2, fb["y"] + fb["height"]/2)
                    page.wait_for_function("document.querySelector('#neural-circuit').dataset.agentHover === 'true'")
                    assert circuit.locator(".nc-agent.is-hovered").count() == 1
                    hover_scale = float(circuit.locator(".nc-agent").get_attribute("data-face-scale"))
                    assert idle_scale < hover_scale <= idle_scale * 1.22 + .00001, (theme, width, "relative hover scale")
                    assert face.evaluate("(el) => getComputedStyle(el).transitionProperty.includes('transform') && parseFloat(getComputedStyle(el).transitionDuration) >= .35")
                    assert face.evaluate("(el) => getComputedStyle(el).transitionTimingFunction === 'cubic-bezier(0.22, 0.61, 0.36, 1)'")
                    assert circuit.locator(".nc-speech").evaluate("(el) => Number(getComputedStyle(el).opacity)===1 && Number(getComputedStyle(el.parentElement).opacity)===1")
                    assert circuit.locator(".nc-robot-shell").get_attribute("width") == "60"
                    assert circuit.locator(".nc-robot-screen").get_attribute("width") == "44"
                    page.wait_for_function("Number(getComputedStyle(document.querySelector('.nc-robot-visual')).opacity) >= .95")
                    assert all(abs(float(o) - .35) < .001 for o in circuit.locator(".nc-ambient").evaluate_all("(els) => els.map(el => getComputedStyle(el).opacity)"))
                    assert circuit.locator(".nc-speech text").evaluate("(el) => getComputedStyle(el).fontSize === '11px'")
                    page.wait_for_function("document.querySelector('.nc-face').getAnimations().length === 0")
                    assert circuit.locator(".nc-face").evaluate("""(el) => {
                        const r = el.getBoundingClientRect();
                        const clip = document.querySelector('#nc-left-clip rect');
                        const matrix = document.querySelector('#neural-circuit svg').getScreenCTM();
                        const lo = matrix.e + Number(clip.getAttribute('x')) * matrix.a;
                        const hi = lo + Number(clip.getAttribute('width')) * matrix.a;
                        return r.left >= lo - 2 && r.right <= hi + 2;
                    }"""), (theme, width, "expanded robot gutter overlap")
                    assert circuit.locator(".nc-speech").evaluate("""(el) => {
                        const r=el.getBoundingClientRect(), wrap=document.querySelector('.hero .wrap');
                        const w=wrap.getBoundingClientRect(), limit=w.left+parseFloat(getComputedStyle(wrap).paddingLeft);
                        return r.left>=-1 && r.right<=limit-23;
                    }"""), (theme, width, "expanded speech gutter overlap")
                    assert circuit.locator(".nc-eye-left").evaluate("(el) => getComputedStyle(el).animationName === 'nc-blink'")
                    assert circuit.locator(".nc-smile").evaluate("(el) => getComputedStyle(el).opacity === '1'")
                    assert circuit.locator(".nc-antenna-ring").evaluate("(el) => getComputedStyle(el).animationName === 'nc-pulse'")
                    assert circuit.locator(".nc-speech-stop-a").evaluate("(el) => getComputedStyle(el).animationName === 'nc-bubble-a'")
                    page.mouse.move(width/2, 30)
                    page.wait_for_function("document.querySelector('#neural-circuit').dataset.agentHover === 'false'")
                    assert circuit.locator(".nc-eye-left").evaluate("(el) => getComputedStyle(el).animationName === 'none'")
                    assert float(circuit.locator(".nc-agent").get_attribute("data-face-scale")) == idle_scale
                    page.wait_for_function("Math.abs(Number(getComputedStyle(document.querySelector('.nc-robot-visual')).opacity)-.35)<.01")
                    page.wait_for_function("document.querySelector('.nc-face').getAnimations().length === 0")
                    assert circuit.locator(".nc-speech-stop-a").evaluate("(el) => getComputedStyle(el).animationName === 'none'")
                    page.mouse.move(fb["x"] + fb["width"]/2, fb["y"] + fb["height"]/2)
                    page.wait_for_function("document.querySelector('#neural-circuit').dataset.agentHover === 'true'")
                else:
                    assert not face.is_visible()
                    assert circuit.locator(".nc-agent.is-hovered").count() == 0

                page.emulate_media(reduced_motion="reduce")
                # The media change, JS static state and browser style update must all settle.
                # Check the actual absence of running animations, including gradient stops.
                page.wait_for_function("""() => {
                    const layer = document.querySelector('#neural-circuit');
                    return matchMedia('(prefers-reduced-motion: reduce)').matches &&
                        layer.dataset.motion === 'static' && layer.dataset.agentHover === 'false' &&
                        !layer.querySelector('.nc-agent.is-hovered') &&
                        layer.getAnimations({subtree:true}).length === 0;
                }""")
                assert not circuit.locator(".nc-agent").is_visible()
                assert not circuit.locator(".nc-speech").is_visible()
                # Some Chromium builds defer computed SVG descendant styles under display:none.
                # Expose only the hidden groups synchronously for this style probe, then restore
                # them before yielding. Do not alter the reduced-motion media preference.
                motion_styles = circuit.evaluate("""(layer) => {
                    const agent=layer.querySelector('.nc-agent'), left=layer.querySelector('.nc-left');
                    const a=agent.getAttribute('style'), l=left.getAttribute('style');
                    try {
                        agent.style.setProperty('display','inline','important');
                        left.style.setProperty('visibility','visible','important');
                        const eye=getComputedStyle(layer.querySelector('.nc-eye-left'));
                        const face=getComputedStyle(layer.querySelector('.nc-face'));
                        const gradient=getComputedStyle(layer.querySelector('.nc-speech-stop-a'));
                        return [eye.animationName,face.transitionDuration,gradient.animationName];
                    } finally {
                        if(a===null)agent.removeAttribute('style');else agent.setAttribute('style',a);
                        if(l===null)left.removeAttribute('style');else left.setAttribute('style',l);
                    }
                }""")
                assert motion_styles == ["none", "0s", "none"], (theme, width, "reduced-motion styles", motion_styles)
                assert not circuit.locator(".nc-agent").is_visible()
                assert not circuit.locator(".nc-speech").is_visible()
                assert circuit.locator(".nc-checkpoint.is-active").count() == 12
                page.emulate_media(reduced_motion="no-preference")
                page.wait_for_function("document.querySelector('#neural-circuit').dataset.motion === 'scroll'")
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), (theme, width, "circuit overflow")
                print(f"PASS {theme} {width}px", flush=True)
            page.close()

        # Orbit Glass must work on the actual staged blog chrome as well as
        # the source portfolio and projects. Generated article HTML stays owned
        # by the blog pipeline; normalize a temporary copy, exactly as deploy does.
        with tempfile.TemporaryDirectory(prefix="orbit-header-") as directory:
            stage = Path(directory)
            shutil.copy2(root / "index.html", stage / "index.html")
            (stage / "open-source-projects").mkdir()
            shutil.copy2(root / "open-source-projects/index.html", stage / "open-source-projects/index.html")
            shutil.copytree(root / "blog", stage / "blog")
            subprocess.run(["node", str(root / "scripts/apply-blog-chrome.mjs"), str(stage)], cwd=root, check=True)
            article_path = sorted((stage / "blog/articles").glob("*/index.html"))[0]
            article_route = "/" + article_path.parent.relative_to(stage).as_posix() + "/"
            blog_routes = {"/blog/": stage / "blog/index.html", article_route: article_path}
            for theme in ("light", "dark"):
                page = browser.new_page(color_scheme=theme)
                page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(origin + "/") else route.abort())
                def staged_response(file):
                    return lambda route: route.fulfill(path=str(file), content_type="text/html")
                for route_path, html_file in blog_routes.items():
                    page.route(origin + route_path, staged_response(html_file))
                for width in (320, 1440):
                    page.set_viewport_size({"width": width, "height": 800})
                    for route_path in ("/", "/open-source-projects/", "/blog/", article_route):
                        page.goto(origin + route_path, wait_until="domcontentloaded")
                        header = page.locator("header.orbit-ready")
                        header.wait_for()
                        shell = header.locator(":scope > .wrap, :scope > .project-header-inner")
                        assert shell.count() == 1
                        box = shell.bounding_box()
                        assert box["x"] >= 7 and box["x"] + box["width"] <= width - 7, (theme, width, route_path, "floating shell")
                        assert shell.evaluate("(el) => parseFloat(getComputedStyle(el).borderRadius) >= 14")
                        overflow = page.evaluate("""() => ({
                            width: document.documentElement.scrollWidth,
                            viewport: innerWidth,
                            offenders: [...document.querySelectorAll('body *')].filter(el => {
                                const r = el.getBoundingClientRect();
                                return r.width > 0 && (r.right > innerWidth + 1 || r.left < -1);
                            }).slice(0, 12).map(el => ({
                                tag: el.tagName, cls: String(el.getAttribute('class') || ''),
                                right: Math.round(el.getBoundingClientRect().right)
                            }))
                        })""")
                        assert overflow["width"] <= overflow["viewport"] + 1, (theme, width, route_path, "overflow", overflow)
                        nav = header.locator("nav.orbit-nav")
                        if width == 320 and route_path == "/":
                            page.locator("#navToggle").click()
                        links = nav.locator(":scope > a:not([hidden]):not(.ask-nav)")
                        for link in links.all():
                            bounds = link.bounding_box()
                            assert bounds and bounds["x"] >= 0 and bounds["x"] + bounds["width"] <= width + 1
                        if width == 1440:
                            links.first.hover()
                            page.wait_for_function("document.querySelector('header .orbit-nav').style.getPropertyValue('--orbit-opacity') === '1'")
                            first = float(nav.evaluate("(el) => parseFloat(el.style.getPropertyValue('--orbit-x'))"))
                            links.nth(1).hover()
                            second = float(nav.evaluate("(el) => parseFloat(el.style.getPropertyValue('--orbit-x'))"))
                            assert first != second, (theme, route_path, "sliding hover pill")
                            links.first.focus()
                            assert float(nav.evaluate("(el) => parseFloat(el.style.getPropertyValue('--orbit-x'))")) == first
                        if width == 320 and route_path == "/":
                            page.keyboard.press("Escape")
                        trigger = header.locator("[data-site-theme]")
                        trigger.click()
                        assert page.get_by_role("dialog", name="Theme settings").is_visible()
                        page.keyboard.press("Escape")
                        assert not page.get_by_role("dialog", name="Theme settings").is_visible()
                        page.evaluate("window.scrollTo({top:300,behavior:'instant'})")
                        page.wait_for_function("document.querySelector('header.orbit-ready').classList.contains('orbit-scrolled')")
                        assert header.bounding_box()["y"] >= -1
                        if route_path == article_route:
                            assert header.evaluate("(el) => el.classList.contains('orbit-article')")
                            assert header.locator(".reading-progress").is_visible()
                        else:
                            assert float(header.evaluate("(el) => el.style.getPropertyValue('--orbit-progress')")) > 0
                        page.emulate_media(reduced_motion="reduce")
                        assert nav.evaluate("(el) => getComputedStyle(el,'::before').transitionDuration === '0s'")
                        page.emulate_media(reduced_motion="no-preference")
                        print(f"PASS Orbit Glass {theme} {width}px {route_path}", flush=True)
                page.close()
        browser.close()
finally:
    server.shutdown()
    server.server_close()
