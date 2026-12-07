"""
prep_data.py
CIS 671, Module 3 (Design Study Lite), Taher Turki

Reads inputs/food_access.csv (CORGIS roll-up of the USDA ERS Food Access Research Atlas),
profiles it, keeps the columns needed for one question, and writes:

  web/data/counties.json            compact county table used by the web tool
  web/data/meta.json                labels, source notes and national totals
  web/data/food_access_subset.csv   the cleaned subset with derived rates (for download)
  scripts/summary_stats.json        every number quoted in the report

Question: where are households that have no vehicle AND live far from a supermarket,
and would a distance-only measure point at the same counties?

Run from the project root:  python scripts/prep_data.py
"""

import json
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "inputs" / "food_access.csv"
ERS_TRACTS = ROOT / "inputs" / "ers_lram2019" / "FoodAccessResearchAtlasData2019.csv"
WEB_DATA = ROOT / "web" / "data"
STATS_OUT = ROOT / "scripts" / "summary_stats.json"

# The four ERS distance thresholds, keyed the way I use them everywhere else.
THRESHOLDS = {"half": "1/2 Mile", "1": "1 Mile", "10": "10 Miles", "20": "20 Miles"}
HU = "Housing Data.Total Housing Units"

USPS = {
    "Alabama": "AL", "Alaska": "AK", "Arizona": "AZ", "Arkansas": "AR", "California": "CA",
    "Colorado": "CO", "Connecticut": "CT", "Delaware": "DE", "District of Columbia": "DC",
    "Florida": "FL", "Georgia": "GA", "Hawaii": "HI", "Idaho": "ID", "Illinois": "IL",
    "Indiana": "IN", "Iowa": "IA", "Kansas": "KS", "Kentucky": "KY", "Louisiana": "LA",
    "Maine": "ME", "Maryland": "MD", "Massachusetts": "MA", "Michigan": "MI", "Minnesota": "MN",
    "Mississippi": "MS", "Missouri": "MO", "Montana": "MT", "Nebraska": "NE", "Nevada": "NV",
    "New Hampshire": "NH", "New Jersey": "NJ", "New Mexico": "NM", "New York": "NY",
    "North Carolina": "NC", "North Dakota": "ND", "Ohio": "OH", "Oklahoma": "OK", "Oregon": "OR",
    "Pennsylvania": "PA", "Rhode Island": "RI", "South Carolina": "SC", "South Dakota": "SD",
    "Tennessee": "TN", "Texas": "TX", "Utah": "UT", "Vermont": "VT", "Virginia": "VA",
    "Washington": "WA", "West Virginia": "WV", "Wisconsin": "WI", "Wyoming": "WY",
}

# Census Bureau regions. Not in the CSV; added so I can summarise by region.
REGIONS = {
    "Northeast": "CT ME MA NH RI VT NJ NY PA",
    "Midwest": "IL IN MI OH WI IA KS MN MO NE ND SD",
    "South": "DE DC FL GA MD NC SC VA WV AL KY MS TN AR LA OK TX",
    "West": "AZ CO ID MT NV NM UT WY AK CA HI OR WA",
}
REGION_OF = {ab: region for region, abbrs in REGIONS.items() for ab in abbrs.split()}


def r2(x):
    """Round to 2 decimals as a plain float (keeps the JSON readable)."""
    return round(float(x), 2)


def pct(num, den):
    return 100.0 * num / den


# --------------------------------------------------------------------------- profile
def profile(raw):
    """Print a quick profile and return the facts I cite in the report."""
    num = raw.select_dtypes("number")
    people = "Low Access Numbers.People."
    monotonic_breaks = int(
        ((raw[people + "1/2 Mile"] < raw[people + "1 Mile"])
         | (raw[people + "1 Mile"] < raw[people + "10 Miles"])
         | (raw[people + "10 Miles"] < raw[people + "20 Miles"])).sum()
    )
    info = {
        "rows": int(len(raw)),
        "columns": int(raw.shape[1]),
        "states_incl_dc": int(raw["State"].nunique()),
        "missing_cells": int(raw.isna().sum().sum()),
        "negative_cells": int((num < 0).sum().sum()),
        "duplicate_state_county": int(raw.duplicated(["State", "County"]).sum()),
        "threshold_order_violations": monotonic_breaks,
        "population_min": int(raw["Population"].min()),
        "population_median": int(raw["Population"].median()),
        "population_max": int(raw["Population"].max()),
        "zero_counts": {
            "vehicle_half": int((raw["Vehicle Access.1/2 Mile"] == 0).sum()),
            "vehicle_1": int((raw["Vehicle Access.1 Mile"] == 0).sum()),
            "vehicle_10": int((raw["Vehicle Access.10 Miles"] == 0).sum()),
            "vehicle_20": int((raw["Vehicle Access.20 Miles"] == 0).sum()),
        },
    }
    print(f"rows={info['rows']}  columns={info['columns']}  states={info['states_incl_dc']}")
    print(f"missing={info['missing_cells']}  negative={info['negative_cells']}  "
          f"dupes={info['duplicate_state_county']}  order breaks={monotonic_breaks}")
    print("zero counts (vehicle columns):", info["zero_counts"])
    return info


# ----------------------------------------------------------------------------- clean
def clean(raw):
    """Keep the 12 columns I need, fix names, add abbreviations, regions and rates."""
    df = pd.DataFrame({
        "county": raw["County"].str.strip(),
        "state": raw["State"].str.strip(),
        "pop": raw["Population"].astype(int),
        "hu": raw[HU].astype(int),
    })
    for key, label in THRESHOLDS.items():
        df[f"nv_{key}"] = raw[f"Vehicle Access.{label}"].round().astype(int)
        df[f"far_{key}"] = raw[f"Low Access Numbers.People.{label}"].round().astype(int)

    # One county name arrives as mojibake ("Do_¡¾a Ana County"). Everything else is ASCII.
    non_ascii = df[~df["county"].map(str.isascii)]
    fixes = {}
    for idx, name in non_ascii["county"].items():
        if name.startswith("Do") and name.endswith("a Ana County"):
            fixes[idx] = "Doña Ana County"
    for idx, new in fixes.items():
        df.loc[idx, "county"] = new
    leftover = df[~df["county"].map(str.isascii) & ~df.index.isin(fixes)]
    assert leftover.empty, f"unexpected non-ASCII county names: {leftover['county'].tolist()}"

    df["st"] = df["state"].map(USPS)
    assert df["st"].notna().all(), "state name without a USPS abbreviation"
    df["region"] = df["st"].map(REGION_OF)
    assert df["region"].notna().all()

    for key in THRESHOLDS:
        df[f"nv_rate_{key}"] = pct(df[f"nv_{key}"], df["hu"])      # % of households
        df[f"far_share_{key}"] = pct(df[f"far_{key}"], df["pop"])  # % of population

    assert (df["hu"] > 0).all() and (df["pop"] > 0).all()
    return df, len(fixes)


# ----------------------------------------------------------------------- vintage check
def vintage_check(raw):
    """Compare the CORGIS counties with county sums of the ERS 2019 tract file (if downloaded)."""
    if not ERS_TRACTS.exists():
        print("ERS tract file not found, skipping the vintage check")
        return None
    cols = {
        "Pop2010": "Population", "OHU2010": HU,
        "lahunvhalf": "Vehicle Access.1/2 Mile", "lahunv1": "Vehicle Access.1 Mile",
        "lahunv10": "Vehicle Access.10 Miles", "lahunv20": "Vehicle Access.20 Miles",
        "lapophalf": "Low Access Numbers.People.1/2 Mile", "lapop1": "Low Access Numbers.People.1 Mile",
        "lapop10": "Low Access Numbers.People.10 Miles", "lapop20": "Low Access Numbers.People.20 Miles",
    }
    tracts = pd.read_csv(ERS_TRACTS, usecols=["State", "County", *cols], low_memory=False)
    for c in cols:
        tracts[c] = pd.to_numeric(tracts[c], errors="coerce")
    null_1mi = int(tracts["lahunv1"].isna().sum())
    sums = tracts.groupby(["State", "County"])[list(cols)].sum().reset_index()
    merged = raw.merge(sums, on=["State", "County"], how="left", indicator=True)
    both = merged[merged["_merge"] == "both"]
    identical = np.ones(len(both), dtype=bool)
    for ers_col, corgis_col in cols.items():
        identical &= (both[ers_col] - both[corgis_col]).abs().to_numpy() < 0.5
    out = {
        "ers_release": "2019 Food Access Research Atlas (Large Retailer Access Map), released April 2021",
        "ers_tracts": int(len(tracts)),
        "ers_tracts_null_at_1_mile": null_1mi,
        "counties_matched_by_name": int(len(both)),
        "counties_identical_on_all_12_columns": int(identical.sum()),
        "counties_unmatched_by_name": int((merged["_merge"] != "both").sum()),
    }
    print("vintage check:", out)
    return out


# ------------------------------------------------------------------------------ stats
def county_record(row, key="1"):
    return {
        "county": row["county"], "state": row["state"], "st": row["st"],
        "households": int(row["hu"]), "population": int(row["pop"]),
        "no_vehicle_far": int(row[f"nv_{key}"]),
        "rate_pct": r2(row[f"nv_rate_{key}"]),
        "pop_share_far_pct": r2(row[f"far_share_{key}"]),
    }


def state_table(df, key):
    g = df.groupby(["state", "st", "region"]).agg(
        counties=("county", "size"), hu=("hu", "sum"), pop=("pop", "sum"),
        nv=(f"nv_{key}", "sum"), far=(f"far_{key}", "sum"),
        median_county_rate=(f"nv_rate_{key}", "median"),
        min_county_rate=(f"nv_rate_{key}", "min"),
        max_county_rate=(f"nv_rate_{key}", "max"),
    ).reset_index()
    g["rate"] = pct(g["nv"], g["hu"])
    g["far_share"] = pct(g["far"], g["pop"])
    g["share_of_national"] = pct(g["nv"], g["nv"].sum())
    return g.sort_values("rate", ascending=False).reset_index(drop=True)


def concentration(df, key, sizes=(10, 25, 50, 100, 300)):
    """How much of the national total do the top-N counties hold, ranked by rate vs by count?"""
    half_up = lambda v: int(np.floor(v + 0.5))
    nv, rate = f"nv_{key}", f"nv_rate_{key}"
    total = df[nv].sum()
    by_count = df.sort_values([nv, rate], ascending=False)
    by_rate = df.sort_values([rate, nv], ascending=False)
    out = {"national_total": int(total), "top_n": {}}
    for n in sizes:
        c, r = by_count.head(n), by_rate.head(n)
        both = c.loc[c.index.isin(r.index)]
        out["top_n"][str(n)] = {
            "by_count_households": int(c[nv].sum()),
            "by_count_share_pct": r2(pct(c[nv].sum(), total)),
            "by_rate_households": int(r[nv].sum()),
            "by_rate_share_pct": r2(pct(r[nv].sum(), total)),
            "counties_in_both": int(len(both)),
            # size of the places each list points to (median total households per county)
            "by_count_median_households": half_up(c["hu"].median()),
            "by_rate_median_households": half_up(r["hu"].median()),
        }
        if 0 < len(both) <= 3:
            out["top_n"][str(n)]["in_both_names"] = [f"{row.county}, {row.st}" for row in both.itertuples()]
    cum = by_count[nv].cumsum() / total
    n_half = int((cum < 0.5).sum() + 1)
    out["counties_holding_half"] = n_half
    out["counties_holding_half_pct_of_counties"] = r2(pct(n_half, len(df)))
    n_half_rate = int((by_rate[nv].cumsum() / total < 0.5).sum() + 1)
    out["counties_needed_for_half_if_ranked_by_rate"] = n_half_rate
    return out


def build_stats(df, profile_info, n_name_fixes, vintage):
    s = {"profile": profile_info}
    s["profile"]["county_names_repaired"] = n_name_fixes
    s["profile"]["columns_kept"] = 12
    s["profile"]["counties_under_1000_households"] = int((df["hu"] < 1000).sum())
    if vintage:
        s["source_check"] = vintage

    # ---- national totals for all four thresholds
    hu_total, pop_total = int(df["hu"].sum()), int(df["pop"].sum())
    s["national"] = {"households": hu_total, "population": pop_total, "by_threshold": {}}
    for key in THRESHOLDS:
        s["national"]["by_threshold"][key] = {
            "no_vehicle_far_households": int(df[f"nv_{key}"].sum()),
            "rate_pct": r2(pct(df[f"nv_{key}"].sum(), hu_total)),
            "rate_pct_3dp": round(float(pct(df[f"nv_{key}"].sum(), hu_total)), 3),
            "people_far": int(df[f"far_{key}"].sum()),
            "pop_share_far_pct": r2(pct(df[f"far_{key}"].sum(), pop_total)),
            "counties_with_zero": int((df[f"nv_{key}"] == 0).sum()),
        }

    # ---- distribution of the county rate at 1 mile (this drove the axis decisions)
    rate = df["nv_rate_1"]
    q = rate.quantile([0.05, 0.25, 0.5, 0.75, 0.9, 0.95, 0.99])
    nat_rate = pct(df["nv_1"].sum(), hu_total)
    s["county_rate_1mi"] = {
        "min": r2(rate.min()), "p05": r2(q[0.05]), "q1": r2(q[0.25]), "median": r2(q[0.5]),
        "q3": r2(q[0.75]), "p90": r2(q[0.9]), "p95": r2(q[0.95]), "p99": r2(q[0.99]),
        "max": r2(rate.max()), "mean": r2(rate.mean()), "skewness": r2(rate.skew()),
        "counties_at_zero": int((rate == 0).sum()),
        "counties_above_10pct": int((rate > 10).sum()),
        "counties_above_15pct": int((rate > 15).sum()),
        "counties_above_national_rate": int((rate > nat_rate).sum()),
        "share_of_axis_used_by_95pct_of_counties_linear": r2(pct(q[0.95], rate.max())),
        "count_median": int(df["nv_1"].median()), "count_max": int(df["nv_1"].max()),
        "count_skewness": r2(df["nv_1"].skew()),
    }
    s["pop_share_far_1mi"] = {
        "median": r2(df["far_share_1"].median()), "q1": r2(df["far_share_1"].quantile(0.25)),
        "q3": r2(df["far_share_1"].quantile(0.75)), "skewness": r2(df["far_share_1"].skew()),
    }

    # ---- extremes
    top_rate = df.sort_values("nv_rate_1", ascending=False).head(15)
    top_count = df.sort_values("nv_1", ascending=False).head(15)
    s["top_counties_by_rate_1mi"] = [county_record(r) for _, r in top_rate.iterrows()]
    s["top_counties_by_count_1mi"] = [county_record(r) for _, r in top_count.iterrows()]
    top10 = top_rate.head(10)
    s["top10_by_rate_1mi_summary"] = {
        "in_alaska": int((top10["st"] == "AK").sum()),
        "outside_alaska": [f"{r.county}, {r.st}" for r in top10[top10["st"] != "AK"].itertuples()],
        "combined_no_vehicle_far": int(top10["nv_1"].sum()),
        "combined_households": int(top10["hu"].sum()),
        "largest_single_county": county_record(top_count.iloc[0]),
    }

    # ---- states and regions at 1 mile
    st = state_table(df, "1")
    s["states_1mi"] = [{
        "rank_by_rate": i + 1, "state": r.state, "st": r.st, "region": r.region, "counties": int(r.counties),
        "households": int(r.hu), "no_vehicle_far": int(r.nv), "rate_pct": r2(r.rate),
        "share_of_national_pct": r2(r.share_of_national),
        "median_county_rate_pct": r2(r.median_county_rate),
        "min_county_rate_pct": r2(r.min_county_rate), "max_county_rate_pct": r2(r.max_county_rate),
        "pop_share_far_pct": r2(r.far_share),
    } for i, r in enumerate(st.itertuples())]
    s["states_1mi_summary"] = {
        "states_above_national_rate": int((st["rate"] > nat_rate).sum()),
        "top5_by_rate": st.head(5)["st"].tolist(),
        "bottom3_by_rate": st.tail(3)["st"].tolist(),
        "top5_by_count": st.sort_values("nv", ascending=False).head(5)["st"].tolist(),
        "south_states_in_top10_by_rate": int((st.head(10)["region"] == "South").sum()),
    }
    reg = df.groupby("region").agg(hu=("hu", "sum"), nv=("nv_1", "sum"), counties=("county", "size")).reset_index()
    reg["rate"] = pct(reg["nv"], reg["hu"])
    s["regions_1mi"] = [{
        "region": r.region, "counties": int(r.counties), "households": int(r.hu),
        "no_vehicle_far": int(r.nv), "rate_pct": r2(r.rate), "share_of_national_pct": r2(pct(r.nv, reg["nv"].sum())),
    } for r in reg.sort_values("rate", ascending=False).itertuples()]

    # ---- does distance alone find the same counties?
    s["distance_vs_no_vehicle"] = {}
    for key in THRESHOLDS:
        a, b = df[f"far_share_{key}"], df[f"nv_rate_{key}"]
        s["distance_vs_no_vehicle"][key] = {
            "pearson_r": r2(a.corr(b)), "spearman_rho": r2(a.corr(b, method="spearman")),
        }
    far90 = df[df["far_share_1"] >= 90]
    low = far90[far90["nv_rate_1"] < nat_rate]
    s["remote_counties_1mi"] = {
        "definition": "counties where at least 90% of residents live more than 1 mile from a supermarket",
        "counties": int(len(far90)),
        "rate_min": r2(far90["nv_rate_1"].min()), "rate_median": r2(far90["nv_rate_1"].median()),
        "rate_max": r2(far90["nv_rate_1"].max()),
        "below_national_rate": int(len(low)),
        "below_national_rate_pct": r2(pct(len(low), len(far90))),
        "with_zero_households": int((far90["nv_1"] == 0).sum()),
        "below_national_top_states": low["st"].value_counts().head(5).to_dict(),
        "examples_all_far_no_carless": [
            f"{r.county}, {r.st}" for r in far90[(far90["far_share_1"] == 100) & (far90["nv_1"] == 0)].itertuples()
        ],
    }
    p95 = rate.quantile(0.95)
    near_high = df[(df["far_share_1"] < df["far_share_1"].median()) & (df["nv_rate_1"] >= p95)]
    s["near_but_carless_1mi"] = {
        "definition": "counties below the median share of residents beyond 1 mile, yet in the top 5% for the no-vehicle rate",
        "counties": int(len(near_high)),
        "examples": [county_record(r) for _, r in near_high.sort_values("nv_rate_1", ascending=False).head(6).iterrows()],
    }

    # ---- rate versus count (the Step 7 task)
    s["concentration"] = {key: concentration(df, key) for key in THRESHOLDS}

    # ---- the other thresholds, for the V2 walk-through
    s["thresholds"] = {}
    for key in ("half", "10", "20"):
        stt = state_table(df, key)
        by_count = stt.sort_values("nv", ascending=False).head(5)
        top_c = df.sort_values(f"nv_{key}", ascending=False).head(5)
        top_r = df.sort_values(f"nv_rate_{key}", ascending=False).head(5)
        s["thresholds"][key] = {
            "top5_states_by_rate": [{"st": r.st, "rate_pct": r2(r.rate), "no_vehicle_far": int(r.nv)} for r in stt.head(5).itertuples()],
            "top5_states_by_count": [{"st": r.st, "no_vehicle_far": int(r.nv), "share_of_national_pct": r2(r.share_of_national)} for r in by_count.itertuples()],
            "top5_counties_by_count": [county_record(r, key) for _, r in top_c.iterrows()],
            "top5_counties_by_rate": [county_record(r, key) for _, r in top_r.iterrows()],
            "states_with_zero": int((stt["nv"] == 0).sum()),
        }
    ak = df[df["st"] == "AK"]
    s["alaska"] = {
        "counties": int(len(ak)),
        "rate_1mi_min": r2(ak["nv_rate_1"].min()), "rate_1mi_max": r2(ak["nv_rate_1"].max()),
        "share_of_national_pct": {key: r2(pct(ak[f"nv_{key}"].sum(), df[f"nv_{key}"].sum())) for key in THRESHOLDS},
        "no_vehicle_far": {key: int(ak[f"nv_{key}"].sum()) for key in THRESHOLDS},
        "share_of_us_households_pct": r2(pct(ak["hu"].sum(), hu_total)),
    }

    # ---- counties I discuss by name in Step 8
    def pick(county, st_abbr):
        row = df[(df["county"] == county) & (df["st"] == st_abbr)].iloc[0]
        rec = county_record(row)
        rec["rank_by_rate"] = int((df["nv_rate_1"] > row["nv_rate_1"]).sum() + 1)
        rec["rank_by_count"] = int((df["nv_1"] > row["nv_1"]).sum() + 1)
        rec["no_vehicle_far_10mi"] = int(row["nv_10"])
        return rec
    s["named_counties"] = {
        "holmes_oh": pick("Holmes County", "OH"), "lagrange_in": pick("LaGrange County", "IN"),
        "lancaster_pa": pick("Lancaster County", "PA"), "maricopa_az": pick("Maricopa County", "AZ"),
        "mcdowell_wv": pick("McDowell County", "WV"), "petersburg_va": pick("Petersburg city", "VA"),
        "los_angeles_ca": pick("Los Angeles County", "CA"), "new_york_ny": pick("New York County", "NY"),
    }
    return s


# ------------------------------------------------------------------------------ export
def export_web(df, stats):
    WEB_DATA.mkdir(parents=True, exist_ok=True)
    fields = ["county", "state", "st", "region", "pop", "hu",
              "nv_half", "nv_1", "nv_10", "nv_20", "far_half", "far_1", "far_10", "far_20"]
    rows = df[fields].values.tolist()
    (WEB_DATA / "counties.json").write_text(
        json.dumps({"fields": fields, "rows": rows}, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8")

    meta = {
        "title": "Car-less and far from a supermarket",
        "source": "USDA Economic Research Service, Food Access Research Atlas (2019 release, "
                  "Large Retailer Access Map), county roll-up from the CORGIS Food Access dataset v3.0.0.",
        "vintage": "2019 store directory, 2010 Census population and housing units, 2014-18 ACS vehicle availability.",
        "thresholds": {"half": "1/2 mile", "1": "1 mile", "10": "10 miles", "20": "20 miles"},
        "counties": int(len(df)),
        "national": stats["national"],
        "distance_vs_no_vehicle": stats["distance_vs_no_vehicle"],
    }
    (WEB_DATA / "meta.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")

    out = df[["state", "st", "region", "county", "pop", "hu"]
             + [f"nv_{k}" for k in THRESHOLDS] + [f"far_{k}" for k in THRESHOLDS]
             + [f"nv_rate_{k}" for k in THRESHOLDS] + [f"far_share_{k}" for k in THRESHOLDS]].copy()
    rate_cols = [c for c in out.columns if "rate" in c or "share" in c]
    out[rate_cols] = out[rate_cols].round(3)
    out.to_csv(WEB_DATA / "food_access_subset.csv", index=False, encoding="utf-8")


def main():
    raw = pd.read_csv(SRC, encoding="utf-8")
    profile_info = profile(raw)
    vintage = vintage_check(raw)
    df, n_fixes = clean(raw)
    stats = build_stats(df, profile_info, n_fixes, vintage)
    export_web(df, stats)
    STATS_OUT.write_text(json.dumps(stats, indent=2, ensure_ascii=False), encoding="utf-8")

    nat = stats["national"]["by_threshold"]["1"]
    print(f"\nnational, 1 mile: {nat['no_vehicle_far_households']:,} households ({nat['rate_pct']}%)")
    print(f"county rate median {stats['county_rate_1mi']['median']}%, max {stats['county_rate_1mi']['max']}%")
    print(f"wrote {STATS_OUT.relative_to(ROOT)} and {len(list(WEB_DATA.iterdir()))} files in web/data/")


if __name__ == "__main__":
    main()
