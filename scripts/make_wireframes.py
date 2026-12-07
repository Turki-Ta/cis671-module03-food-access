"""
make_wireframes.py
Saves the two low-fidelity sketches for the report (Step 4 and the Step 7 redesign).

The drawing itself lives in scripts/lofi_sketch.html: a canvas page with a small seeded pen
helper that draws jittered, slightly overshooting strokes on a dot-grid background. This script
opens that page in headless Chromium once per version and saves the canvas as a PNG. Nothing is
read from the data files; every mark is a placeholder.

The lettering uses a handwriting font that ships with Windows (Ink Free, else Segoe Print). The
page reports which one it found, and the script stops if neither is installed, because Chromium
would otherwise fall back to a plain sans-serif without saying so.

Run from the project root:  python scripts/make_wireframes.py
"""

from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
PAGE = ROOT / "scripts" / "lofi_sketch.html"
FIGS = ROOT / "report" / "figures"
W, H = 1400, 880


def main():
    FIGS.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": W, "height": H}, device_scale_factor=2)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        for version in (1, 2):
            page.goto(f"{PAGE.as_uri()}?v={version}")
            page.wait_for_function("window.SKETCH && window.SKETCH.done", timeout=15000)
            info = page.evaluate("window.SKETCH")
            assert not errors, errors
            assert info["font"], "no handwriting font found (looked for Ink Free and Segoe Print)"
            assert not info["clipped"], f"lettering runs off the page: {info['clipped']}"
            assert not info["overlaps"], "lettering overlaps:\n  " + "\n  ".join(info["overlaps"])
            name = f"lofi_v{version}.png"
            page.locator("canvas").screenshot(path=str(FIGS / name))
            print(f"saved {name}  (lettering: {info['font']})")
        browser.close()


if __name__ == "__main__":
    main()
