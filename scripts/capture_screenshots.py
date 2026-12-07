"""
capture_screenshots.py
Serves web/ locally, drives the tool in headless Chromium, checks that the linked views really
update each other, and saves the report screenshots (1600x1000 at 2x) to report/figures/.

Each screenshot is the whole window. Before saving one, the script confirms that the page is not
scrolled, that it does not overflow the window, and that the title, controls, charts and source
footer all sit at least EDGE pixels inside it, so nothing can end up cut off at a figure edge.

Run from the project root:  python scripts/capture_screenshots.py
"""

import functools
import http.server
import socketserver
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "web"
FIGS = ROOT / "report" / "figures"


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def serve():
    handler = functools.partial(Quiet, directory=str(WEB))
    httpd = socketserver.TCPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd, f"http://127.0.0.1:{httpd.server_address[1]}"


BRUSH_PAD = 6  # the scatterplot brush reaches this far past the plot area (see views.js)
VIEWPORT = {"width": 1600, "height": 1000}
EDGE = 16      # minimum clear space, in CSS pixels, between page content and the window edge

FRAMING_JS = """() => {
  const parts = [...document.querySelectorAll('.titles h1, .titles p, .top-actions, .controls > *, .layout > .card, .foot p')]
    .filter((e) => e.getClientRects().length > 0)
    .map((e) => e.getBoundingClientRect());
  const de = document.documentElement;
  return {
    scrollX: window.scrollX, scrollY: window.scrollY,
    overflowX: de.scrollWidth - window.innerWidth, overflowY: de.scrollHeight - window.innerHeight,
    left: Math.min(...parts.map((r) => r.left)), top: Math.min(...parts.map((r) => r.top)),
    right: window.innerWidth - Math.max(...parts.map((r) => r.right)),
    bottom: window.innerHeight - Math.max(...parts.map((r) => r.bottom)),
  };
}"""


def plot_box(page, chart_id):
    """Plot area of a chart in page pixels, read from its brush / drag overlay."""
    if chart_id != "c-scatter":
        return page.locator(f"#{chart_id} .drag-overlay").bounding_box()
    b = page.locator("#c-scatter .brush .overlay").bounding_box()
    return {"x": b["x"] + BRUSH_PAD, "y": b["y"] + BRUSH_PAD,
            "width": b["width"] - 2 * BRUSH_PAD, "height": b["height"] - 2 * BRUSH_PAD}


def brush_top_band(page, box):
    """Box the counties above roughly 23.5% on the y axis: at 1 mile these are the ten highest-rate counties."""
    drag(page, box["x"] + box["width"] * 0.40, box["y"] - 4,
         box["x"] + box["width"] + 4, box["y"] + box["height"] * 0.375)


def drag(page, x0, y0, x1, y1):
    page.mouse.move(x0, y0)
    page.mouse.down()
    page.mouse.move((x0 + x1) / 2, (y0 + y1) / 2, steps=6)
    page.mouse.move(x1, y1, steps=6)
    page.mouse.up()
    page.wait_for_timeout(150)


def park_mouse(page):
    """Move the pointer off the charts so no tooltip or hover ring is in the screenshot."""
    page.mouse.move(6, VIEWPORT["height"] - 6)
    page.wait_for_timeout(120)


def check_framing(page, name):
    """The window must show the whole page, unscrolled, with clear space on all four sides."""
    page.evaluate("window.scrollTo(0, 0)")
    f = page.evaluate(FRAMING_JS)
    assert f["scrollX"] == 0 and f["scrollY"] == 0, f"{name}: page is scrolled ({f['scrollX']}, {f['scrollY']})"
    assert f["overflowX"] <= 0 and f["overflowY"] <= 0, f"{name}: page overflows the window by {f['overflowX']} x {f['overflowY']} px"
    tight = {side: round(f[side], 1) for side in ("left", "top", "right", "bottom") if f[side] < EDGE}
    assert not tight, f"{name}: content closer than {EDGE}px to the window edge: {tight}"
    return f


def shot(page, name):
    park_mouse(page)
    f = check_framing(page, name)
    page.screenshot(path=str(FIGS / name))
    print(f"  saved {name}  (clear space: top {f['top']:.0f}, right {f['right']:.0f}, bottom {f['bottom']:.0f}, left {f['left']:.0f} px)")


def main():
    FIGS.mkdir(parents=True, exist_ok=True)
    httpd, base = serve()
    problems, outside = [], []

    with sync_playwright() as p:
        browser = p.chromium.launch()
        ctx = browser.new_context(viewport=VIEWPORT, device_scale_factor=2)
        page = ctx.new_page()
        page.on("console", lambda m: problems.append(f"console {m.type}: {m.text}") if m.type in ("error", "warning") else None)
        page.on("pageerror", lambda e: problems.append(f"pageerror: {e}"))
        page.on("requestfailed", lambda r: problems.append(f"request failed: {r.url}"))
        page.on("request", lambda r: outside.append(r.url) if not r.url.startswith(base) else None)

        # ------------------------------------------------------------------ V1
        page.goto(base + "/index.html#v=1")
        page.wait_for_function("window.FA_READY === true")
        print("V1")
        assert page.locator("#c-states .base circle").count() == 3142
        assert page.locator("#c-scatter .base circle").count() == 3142
        assert page.locator("#c-states g.row").count() == 51
        assert page.locator("#card-coverage").count() == 0
        shot(page, "v1_overview.png")

        # click a state row in the left view -> the scatterplot and the table must change
        title_before = page.locator("#t-scatter").inner_text()
        page.locator("#c-states g.row", has_text="West Virginia").click()
        page.wait_for_timeout(150)
        assert "West Virginia" in page.locator("#t-states").inner_text()
        assert page.locator("#t-scatter").inner_text() != title_before
        n_focus = page.locator("#c-scatter .layer-focus circle").count()
        assert n_focus == 55, f"expected 55 West Virginia counties highlighted in the scatterplot, got {n_focus}"
        assert "West Virginia" in page.locator("#c-table .cap").inner_text()
        shot(page, "v1_state_focus.png")
        page.locator("#clear-btn").click()

        # brush the top of the scatterplot -> counties light up in the state rows, the table lists them
        box = plot_box(page, "c-scatter")
        marks_before = page.locator("#c-states .layer-set circle").count()
        brush_top_band(page, box)
        marks_after = page.locator("#c-states .layer-set circle").count()
        assert marks_before == 0 and marks_after == 10, f"expected the 10 highest-rate counties marked in the state view, got {marks_after}"
        assert "10 counties hold 13,207" in page.locator("#t-scatter").inner_text()
        assert "brushed selection" in page.locator("#c-table .cap").inner_text()
        assert "Brushed selection" in page.locator("#t-scatter").inner_text()
        print(f"  brush marked {marks_after} counties in the state view")
        shot(page, "v1_brush.png")

        # search pins one county in both views; sorting reorders the state rows
        page.locator("#clear-btn").click()
        page.locator("#county-search").fill("Holmes County, OH")
        page.wait_for_timeout(150)
        assert page.locator("#c-scatter .layer-ring circle").count() == 1
        assert page.locator("#c-scatter .layer-label text", has_text="Holmes County, OH").count() == 1
        page.locator("#sort-select").select_option("name")
        page.wait_for_timeout(200)
        assert page.locator("#c-states g.row .row-label").first.text_content().strip() == "Alabama"
        page.locator("#sort-select").select_option("rate")
        page.locator("#county-search").fill("")
        page.wait_for_timeout(200)
        brush_top_band(page, box)

        # presentation view hides the controls
        page.locator("#hint").click()
        page.keyboard.press("p")
        page.wait_for_timeout(2500)
        assert not page.locator("#controls").is_visible()
        assert page.locator("#c-states .layer-set circle").count() == 10, "the brushed set was lost in presentation view"
        shot(page, "v1_presentation.png")
        page.keyboard.press("Escape")
        page.wait_for_timeout(200)
        assert page.locator("#controls").is_visible()

        # ------------------------------------------------------------------ V2
        print("V2")
        page.locator("#version-switch button[data-version='v2']").click()
        page.wait_for_timeout(250)
        assert page.locator("#card-coverage").count() == 1
        assert page.locator("#c-coverage path[stroke='#0072b2']").count() == 1
        assert page.locator("#threshold-ctl").is_visible()
        assert page.locator("#c-states rect.count-bar").count() == 51
        shot(page, "v2_overview.png")

        # drag the handle on the coverage curve -> list length, highlighted counties and titles change
        marked = lambda: page.locator("#c-scatter .layer-set circle").count()
        m100 = marked()
        box = plot_box(page, "c-coverage")
        y_mid = box["y"] + box["height"] * 0.5
        drag(page, box["x"] + box["width"] * 0.2, y_mid, box["x"] + box["width"] * 0.6, y_mid)
        assert page.locator("#n-value").inner_text() == "300"
        assert "300" in page.locator("#t-coverage").inner_text()
        assert marked() > m100, "moving the handle did not change the highlighted counties"
        shot(page, "v2_list_300.png")
        page.locator("#n-slider").fill("100")
        page.wait_for_timeout(150)

        # switch to the 10-mile threshold -> every view is rebuilt on the new measure
        title_1mi = page.locator("#t-coverage").inner_text()
        page.locator("#threshold-switch button[data-t='10']").click()
        page.wait_for_timeout(250)
        assert "10 miles" in page.locator("#page-sub").inner_text()
        assert page.locator("#t-coverage").inner_text() != title_1mi
        shot(page, "v2_threshold_10mi.png")
        for t in ("half", "20", "1"):
            page.locator(f"#threshold-switch button[data-t='{t}']").click()
            page.wait_for_timeout(250)
            assert page.locator("#c-scatter .base circle").count() == 3142

        # brush a custom set on the scatterplot -> it appears on the coverage chart
        box = plot_box(page, "c-scatter")
        assert page.locator("#c-coverage path[stroke='#1f2933']").count() == 0
        drag(page, box["x"] + box["width"] * 0.36, box["y"] + box["height"] * 0.66,
             box["x"] + box["width"] * 0.60, box["y"] + box["height"] * 0.80)
        assert page.locator("#c-coverage path[stroke='#1f2933']").count() == 1, "brushed set not shown on the coverage chart"
        assert "Brushed selection" in page.locator("#t-scatter").inner_text()
        page.locator("#clear-btn").click()

        # focus a state, then presentation view
        page.locator("#c-states g.row", has_text="Mississippi").click()
        page.wait_for_timeout(150)
        assert "Mississippi" in page.locator("#t-states").inner_text()
        page.locator("#present-toggle").click()
        page.wait_for_timeout(2500)
        assert not page.locator("#controls").is_visible()
        shot(page, "v2_presentation.png")

        # back to V1 from presentation view: clean switch, hash keeps the state
        page.keyboard.press("Escape")
        page.locator("#version-switch button[data-version='v1']").click()
        page.wait_for_timeout(250)
        assert page.locator("#card-coverage").count() == 0
        assert "v=1" in page.url and "state=MS" in page.url

        browser.close()
    httpd.shutdown()

    assert not outside, f"requests left the local server: {outside}"
    assert not problems, "console problems:\n" + "\n".join(problems)
    print("OK: no console errors or warnings, no external requests, all interaction checks passed")


if __name__ == "__main__":
    main()
