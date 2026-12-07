# inputs/

Everything in this folder was downloaded on 2026-12-06. Nothing here is edited by hand.

## Assignment sources

| File | Source |
|---|---|
| `food_access.csv` | CORGIS Food Access CSV, v3.0.0 (Whitcomb, Choi, & Guan, 2021). https://corgis-edu.github.io/corgis/datasets/csv/food_access/food_access.csv |
| `corgis_food_access_page.html` | CORGIS format page with the column ("key") descriptions. https://corgis-edu.github.io/corgis/csv/food_access/ |
| `usda_ers_fara_page.*` | USDA ERS Food Access Research Atlas landing page. https://www.ers.usda.gov/data-products/food-access-research-atlas |
| `usda_ers_fara_documentation.*` | Atlas documentation (scope, methods, strengths and limitations). |
| `usda_ers_lram_reference_guide.*` | Large Retailer Access Map reference guide (indicator definitions, the four low-access measures, vehicle availability). |
| `usda_ers_fara_download_the_data.*`, `usda_ers_fara_update_history.*` | Release list and revision history. |

The `.txt` files are plain-text extracts of the `.html` pages so they are easier to read and grep.

## Which Atlas release is in the CORGIS file?

The CORGIS page does not say. I downloaded the ERS 2019 tract file (April 2021 release, now
called the Large Retailer Access Map) and summed its tracts by state and county. The sums are
identical to `food_access.csv` for every county that matches by name, so the CORGIS file is the
2019 release rolled up to counties: 2019 store directory, 2010 Census population and housing
units, 2014-18 ACS vehicle availability.

- `ers_lram2019_VariableLookup.csv`, `ers_lram2019_ReadMe.csv`: ERS variable definitions for that release.
- `ers_lram2019/FoodAccessResearchAtlasData2019.csv`: the 47 MB tract file. It is not committed (see `.gitignore`).
  Re-download from the "2019 Large Retailer Access Map" ZIP on
  https://www.ers.usda.gov/data-products/food-access-research-atlas/download-the-data
  and rename the CSV to this path. `scripts/prep_data.py` runs the comparison only when the file is present.

## context/

Short extracts I used for the policy discussion in the report (Steps 1 and 8).

| File | Source |
|---|---|
| `ers_err143_overview.txt` | Ver Ploeg et al. (2012), ERR-143 overview page. |
| `ers_eib236_overview.txt` | Rhone, Williams, & Dicken (2022), EIB-236 overview page. |
| `fns_snap_online_purchasing.txt` | USDA "Stores Accepting SNAP Online" page. https://www.fns.usda.gov/snap/online |
| `hffi_about_notes.txt` | Notes from Reinvestment Fund, "About the Healthy Food Financing Initiative". https://www.investinginfood.com/about-hffi/ |
| `young_center_amish_settlements_2017.txt` | Young Center, Elizabethtown College, "Twelve Largest Amish Settlements, 2017". |
