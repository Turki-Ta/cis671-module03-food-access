"""
build_report.py
Turns report/module03_report.md into report/module03_report.pdf.

Markdown -> HTML (python-markdown) -> PDF (headless Chromium through Playwright), US Letter with
1-inch margins and a page-number footer. Screenshots are 3200 px wide on disk; copies scaled to
2000 px go into the PDF so the file stays a reasonable size.

Run from the project root:  python scripts/build_report.py
"""

import re
import tempfile
from pathlib import Path

import markdown
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
REPORT = ROOT / "report"
SRC = REPORT / "module03_report.md"
OUT = REPORT / "module03_report.pdf"
MAX_IMG_WIDTH = 2000

CSS = """
@page { size: Letter; margin: 1in; }
html { font-size: 10.5pt; }
body { font-family: Georgia, "Times New Roman", serif; line-height: 1.42; color: #1a1a1a; margin: 0; }
h1, h2, h3, th, figcaption, .meta { font-family: "Segoe UI", Calibri, Arial, sans-serif; }
h1 { font-size: 21pt; margin: 0 0 4pt; line-height: 1.15; }
h1 + p { font-size: 11.5pt; color: #333; margin: 0 0 10pt; }
h2 { font-size: 13.5pt; margin: 18pt 0 6pt; padding-bottom: 2pt; border-bottom: 1px solid #999; }
h3 { font-size: 11pt; margin: 12pt 0 4pt; }
h2, h3 { break-after: avoid; page-break-after: avoid; }
p { margin: 0 0 7pt; orphans: 3; widows: 3; }
/* a line that introduces a list or table stays with it */
p:has(+ ul), p:has(+ ol), p:has(+ table) { break-after: avoid; page-break-after: avoid; }
ul, ol { margin: 0 0 7pt; padding-left: 18pt; }
li { margin-bottom: 2.5pt; }
a { color: #0b4f8a; text-decoration: none; }
code { font-family: Consolas, "Courier New", monospace; font-size: 9.2pt; }

/* long tables may continue on the next page, but never in the middle of a row */
table { border-collapse: collapse; width: calc(100% - 2px); margin: 6pt 1px 10pt; font-size: 9pt; line-height: 1.32; }
thead { display: table-header-group; }
tr { break-inside: avoid; page-break-inside: avoid; }
th, td { border: 1px solid #8a8a8a; padding: 3.5pt 5pt; vertical-align: top; text-align: left; }
th { background: #eeeeee; font-weight: 600; }
td { font-family: "Segoe UI", Calibri, Arial, sans-serif; }

figure { margin: 10pt 0 12pt; break-inside: avoid; page-break-inside: avoid; }
figure img { display: block; box-sizing: border-box; width: 100%; border: 1px solid #b5b5b5; }
figcaption { font-size: 9pt; color: #333; margin-top: 4pt; line-height: 1.3; }

/* title block: the metadata paragraph right after the subtitle */
h1 + p + p { font-family: "Segoe UI", Calibri, Arial, sans-serif; font-size: 10pt; line-height: 1.5;
             border: 1px solid #8a8a8a; background: #f6f6f6; padding: 7pt 10pt; margin-bottom: 4pt; }

/* reference list: hanging indent */
h2#references ~ p { padding-left: 0.4in; text-indent: -0.4in; font-size: 9.6pt; margin-bottom: 5pt; overflow-wrap: anywhere; }
h2#references ~ p .seg { white-space: nowrap; }
"""

FOOTER = """
<div style="width:100%; font-family:'Segoe UI',Arial,sans-serif; font-size:8pt; color:#555;
            padding:0 1in; display:flex; justify-content:space-between;">
  <span>Taher Turki | CIS 671 Module Three: Design Study Lite</span>
  <span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span>
</div>
"""


def scaled_copy(src: Path, tmp: Path) -> Path:
    """Copy of a figure no wider than MAX_IMG_WIDTH, for embedding."""
    dst = tmp / src.name
    with Image.open(src) as im:
        if im.width > MAX_IMG_WIDTH:
            h = round(im.height * MAX_IMG_WIDTH / im.width)
            im = im.resize((MAX_IMG_WIDTH, h), Image.LANCZOS)
        im.convert("RGB").save(dst, optimize=True)
    return dst


def link_reference_urls(body: str) -> str:
    """Make the URLs in the reference list live links that wrap only after a slash.

    Left alone, the browser breaks a long URL after a hyphen, and the hyphen at the end of the
    line then reads like a typo in the reference.
    """
    head, marker, refs = body.partition('<h2 id="references">')

    def as_link(match):
        url = match.group(0)
        pieces = re.findall(r"[^/]*/+|[^/]+$", url)
        pieces[:2] = ["".join(pieces[:2])]          # keep "https://" with the host name
        text = "<wbr>".join(f'<span class="seg">{piece}</span>' for piece in pieces)
        return f'<a href="{url}">{text}</a>'

    return head + marker + re.sub(r"https?://[^\s<]+", as_link, refs)


def main():
    md = markdown.Markdown(extensions=["tables", "toc", "sane_lists"])
    body = link_reference_urls(md.convert(SRC.read_text(encoding="utf-8")))

    with tempfile.TemporaryDirectory() as t:
        tmp = Path(t)
        for fig in sorted((REPORT / "figures").glob("*.png")):
            ref = f'src="figures/{fig.name}"'
            if ref in body:
                body = body.replace(ref, f'src="{scaled_copy(fig, tmp).as_uri()}"')
        assert 'src="figures/' not in body, "a figure referenced in the report is missing from report/figures/"

        html = (f'<!doctype html><html lang="en"><head><meta charset="utf-8">'
                f"<title>Car-less and far from a supermarket</title><style>{CSS}</style></head>"
                f"<body>{body}</body></html>")
        page_file = tmp / "report.html"
        page_file.write_text(html, encoding="utf-8")

        with sync_playwright() as p:
            browser = p.chromium.launch()
            page = browser.new_page()
            page.goto(page_file.as_uri())
            page.wait_for_load_state("networkidle")
            page.pdf(
                path=str(OUT), format="Letter", print_background=True, prefer_css_page_size=True,
                margin={"top": "1in", "right": "1in", "bottom": "1in", "left": "1in"},
                display_header_footer=True, header_template="<span></span>", footer_template=FOOTER,
            )
            browser.close()
    print(f"wrote {OUT.relative_to(ROOT)}  ({OUT.stat().st_size / 1e6:.1f} MB)")


if __name__ == "__main__":
    main()
