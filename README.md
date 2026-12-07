# Car-less and far from a supermarket

A county-level design study of U.S. households that have no vehicle and live far from a supermarket.

CIS 671 (Information Visualization), Module Three: Design Study Lite. Taher Turki, December 2026.

- **Live tool:** https://turki-ta.github.io/cis671-module03-food-access/
- **Report:** [report/module03_report.pdf](report/module03_report.pdf)

![Iteration 2 of the tool: state rows with count bars, a county scatterplot, and coverage curves](report/figures/v2_overview.png)

## What it shows

About 2.08 million U.S. households (1.78%) have no vehicle and live more than 1 mile from a
supermarket. The tool has two iterations, and the header switches between them:

- **Iteration 1 (V1)** asks where that rate is highest and whether distance alone would find the
  same counties. State rows on the left are linked to a county scatterplot on the right.
- **Iteration 2 (V2)** asks what a program gives up by targeting the counties with the highest rate
  instead of the counties with the most households. It adds household counts, a coverage view, and
  a switch between the four USDA distance thresholds (1/2, 1, 10, and 20 miles).

A presentation view hides the controls and enlarges the titles for slides.

## Preview locally

```
python -m http.server 8000 --directory web
```

Then open http://localhost:8000. The tool is plain HTML, CSS, and JavaScript with D3 v7 stored in
`web/vendor/`, so there is no build step and nothing is loaded from a CDN.

## Data sources

- **CORGIS Food Access dataset, v3.0.0** (Whitcomb, Choi, & Guan, 2021), a county roll-up of the
  USDA atlas below. https://corgis-edu.github.io/corgis/csv/food_access/
- **USDA Economic Research Service, Food Access Research Atlas**, 2019 release (now called the
  Large Retailer Access Map): 2019 store directory, 2010 Census population and housing units,
  2014-18 American Community Survey vehicle availability.
  https://www.ers.usda.gov/data-products/food-access-research-atlas

`inputs/README.md` lists every downloaded file and how the release was confirmed.

## Repository structure

| Folder | Contents |
|---|---|
| `inputs/` | Downloaded data and source pages, untouched. |
| `scripts/` | Data prep, lo-fi sketches, screenshots, and the report build. `summary_stats.json` holds every number quoted in the report. |
| `web/` | The tool. This folder is what GitHub Pages serves. |
| `report/` | The write-up in Markdown, the compiled PDF, and `figures/`. |

## Rebuild

```
pip install -r requirements.txt
playwright install chromium

python scripts/prep_data.py            # inputs/food_access.csv -> web/data/ and scripts/summary_stats.json
python scripts/make_wireframes.py      # draws scripts/lofi_sketch.html -> report/figures/lofi_v1.png, lofi_v2.png
python scripts/capture_screenshots.py  # checks the tool in headless Chromium, then writes report/figures/v*.png
python scripts/build_report.py         # report/module03_report.md -> report/module03_report.pdf
```

`prep_data.py` also compares the CORGIS file with the ERS 2019 tract file when that file is
present. It is 47 MB and not committed; `inputs/README.md` says where to get it.

## Deployment

GitHub Pages serves the `web/` folder from the root of the `gh-pages` branch:

```
git subtree push --prefix web origin gh-pages
```
