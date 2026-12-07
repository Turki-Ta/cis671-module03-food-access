/* data.js: load the county table and derive everything the views need for one distance threshold. */
(function () {
  "use strict";
  const FA = (window.FA = window.FA || {});

  FA.THRESHOLDS = ["half", "1", "10", "20"];
  FA.T_LABEL = { half: "1/2 mile", 1: "1 mile", 10: "10 miles", 20: "20 miles" };
  FA.MAX_N = 500;

  const int = d3.format(",");
  FA.fmt = {
    int: (v) => int(Math.round(v)),
    // two decimals below 1% so the small 10- and 20-mile rates do not all read "0.0%"
    pct: (v) => (v === 0 ? "0%" : v < 0.005 ? "<0.01%" : (v < 1 ? v.toFixed(2) : v.toFixed(1)) + "%"),
    pct0: (v) => Math.round(v) + "%",
  };

  FA.load = async function () {
    const [raw, meta] = await Promise.all([d3.json("data/counties.json"), d3.json("data/meta.json")]);
    const counties = raw.rows.map((row, id) => {
      const c = { id };
      raw.fields.forEach((f, j) => (c[f] = row[j]));
      c.label = c.county + ", " + c.st;
      return c;
    });
    return { counties, meta };
  };

  const cache = new Map();

  FA.model = function (data, T) {
    if (cache.has(T)) return cache.get(T);

    const counties = data.counties.map((c) => ({
      ...c,
      nv: c["nv_" + T],                       // households with no vehicle, beyond T
      rate: (100 * c["nv_" + T]) / c.hu,      // ... as % of the county's households
      share: (100 * c["far_" + T]) / c.pop,   // % of residents beyond T (distance-only measure)
    }));

    const nat = {
      nv: d3.sum(counties, (c) => c.nv),
      hu: d3.sum(counties, (c) => c.hu),
    };
    nat.rate = (100 * nat.nv) / nat.hu;

    const states = d3.groups(counties, (c) => c.st).map(([st, list]) => {
      const nv = d3.sum(list, (c) => c.nv), hu = d3.sum(list, (c) => c.hu);
      const top = list.reduce((a, b) => (b.rate > a.rate ? b : a));
      return {
        st, state: list[0].state, region: list[0].region, counties: list, n: list.length,
        nv, hu, rate: (100 * nv) / hu, median: d3.median(list, (c) => c.rate),
        min: d3.min(list, (c) => c.rate), max: top.rate, top,
      };
    });
    const stateBy = new Map(states.map((s) => [s.st, s]));
    const statesByRate = states.slice().sort((a, b) => b.rate - a.rate);
    statesByRate.forEach((s, i) => (s.rank = i + 1));

    // Two ways to rank counties for targeting. Same tie-breaks as scripts/prep_data.py.
    const byCount = counties.slice().sort((a, b) => b.nv - a.nv || b.rate - a.rate || a.id - b.id);
    const byRate = counties.slice().sort((a, b) => b.rate - a.rate || b.nv - a.nv || a.id - b.id);
    const cum = (list) => {
      const out = [0];
      let run = 0;
      for (const c of list) { run += c.nv; out.push((100 * run) / nat.nv); }
      return out;
    };

    const maxRate = d3.max(counties, (c) => c.rate);
    const rateMax = [10, 20, 30, 40, 50, 60, 70, 80, 100].find((v) => v >= maxRate);
    const remote = counties.filter((c) => c.share >= 90);

    const model = {
      T, label: FA.T_LABEL[T], counties, nat, states, stateBy, statesByRate,
      byCount, byRate, cumCount: cum(byCount), cumRate: cum(byRate),
      rateMax, maxNv: d3.max(counties, (c) => c.nv),
      remote: { n: remote.length, min: d3.min(remote, (c) => c.rate), max: d3.max(remote, (c) => c.rate) },
      rho: data.meta.distance_vs_no_vehicle[T].spearman_rho,
    };
    cache.set(T, model);
    return model;
  };

  /* Top-n sets under the two targeting rules, plus what they cover. */
  FA.targetSets = function (model, n) {
    const rate = model.byRate.slice(0, n), count = model.byCount.slice(0, n);
    const rateIds = new Set(rate.map((c) => c.id)), countIds = new Set(count.map((c) => c.id));
    let both = 0;
    rateIds.forEach((id) => { if (countIds.has(id)) both += 1; });
    return {
      n, rateIds, countIds, both,
      rateShare: model.cumRate[n], countShare: model.cumCount[n],
      rateHouseholds: d3.sum(rate, (c) => c.nv), countHouseholds: d3.sum(count, (c) => c.nv),
      rateMedianHu: d3.median(rate, (c) => c.hu), countMedianHu: d3.median(count, (c) => c.hu),
    };
  };

  FA.summarise = function (model, ids) {
    const list = ids.map((id) => model.counties[id]);
    const nv = d3.sum(list, (c) => c.nv), hu = d3.sum(list, (c) => c.hu);
    return { n: list.length, nv, hu, rate: hu ? (100 * nv) / hu : 0, share: (100 * nv) / model.nat.nv, list };
  };
})();
