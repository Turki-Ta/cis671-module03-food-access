/* app.js: shared selection state, the V1 / V2 layouts, takeaway titles and the presentation toggle. */
(function () {
  "use strict";
  const FA = window.FA;
  const fmt = FA.fmt, COL = FA.COL;
  const $ = (id) => document.getElementById(id);

  const state = {
    version: "v1",      // "v1" | "v2"
    present: false,
    threshold: "1",     // V2 only; V1 is fixed at 1 mile
    sort: "rate",
    focus: null,        // state abbreviation picked in the state view
    brushed: null,      // county ids picked with the scatterplot brush
    brushBox: null,     // where that brush box sits, as fractions of the plot
    n: 100,             // V2: counties per target list
    hover: null,
    pinned: null,       // county found with the search box
  };

  let data = null, model = null, views = {}, sets = null;

  /* ------------------------------------------------------------------ url hash <-> state */
  function readHash() {
    const p = new URLSearchParams(location.hash.replace(/^#/, ""));
    if (p.get("v") === "2") state.version = "v2";
    if (p.get("v") === "1") state.version = "v1";
    if (p.has("present")) state.present = p.get("present") !== "0";
    if (FA.THRESHOLDS.includes(p.get("t"))) state.threshold = p.get("t");
    if (p.get("state")) state.focus = p.get("state").toUpperCase();
    const n = parseInt(p.get("n"), 10);
    if (n >= 10 && n <= FA.MAX_N) state.n = n;
    if (["rate", "count", "name"].includes(p.get("sort"))) state.sort = p.get("sort");
  }
  function writeHash() {
    const p = new URLSearchParams();
    p.set("v", state.version === "v2" ? "2" : "1");
    if (state.present) p.set("present", "1");
    if (state.version === "v2") { p.set("t", state.threshold); p.set("n", state.n); }
    if (state.focus) p.set("state", state.focus);
    if (state.sort !== "rate") p.set("sort", state.sort);
    history.replaceState(null, "", "#" + p.toString());
  }

  const activeT = () => (state.version === "v1" ? "1" : state.threshold);

  /* ---------------------------------------------------------------------------- tooltip */
  const tip = $("tooltip");
  function row(label, value, current) {
    const div = document.createElement("div");
    div.className = "tt-row" + (current ? " current" : "");
    const a = document.createElement("span"), b = document.createElement("b");
    a.textContent = label; b.textContent = value;
    div.append(a, b);
    return div;
  }
  function showTip(event, build) {
    tip.textContent = "";
    build(tip);
    tip.hidden = false;
    const pad = 14, w = tip.offsetWidth, h = tip.offsetHeight;
    let left = event.clientX + pad, top = event.clientY + pad;
    if (left + w > window.innerWidth - 8) left = event.clientX - w - pad;
    if (top + h > window.innerHeight - 8) top = event.clientY - h - pad;
    tip.style.left = Math.max(8, left) + "px";
    tip.style.top = Math.max(8, top) + "px";
  }
  function countyTip(el, c) {
    const t = document.createElement("div");
    t.className = "tt-title";
    t.textContent = c.county + ", " + c.state;
    el.appendChild(t);
    if (state.version === "v2") {
      // V2: all four thresholds, so one county's distance profile is readable without switching
      FA.THRESHOLDS.forEach((T) => {
        const nv = c["nv_" + T];
        el.appendChild(row("No vehicle, beyond " + FA.T_LABEL[T], fmt.int(nv) + " (" + fmt.pct((100 * nv) / c.hu) + ")", T === model.T));
      });
    } else {
      el.appendChild(row("No vehicle, beyond 1 mile", fmt.int(c.nv) + " households (" + fmt.pct(c.rate) + ")", true));
    }
    el.appendChild(row("Residents beyond " + model.label, fmt.pct(c.share)));
    el.appendChild(row("Households", fmt.int(c.hu)));
    if (c.hu < 1000) {
      const note = document.createElement("div");
      note.className = "tt-note";
      note.textContent = "Fewer than 1,000 households: the rate moves a lot with a few households.";
      el.appendChild(note);
    }
  }
  function stateTip(el, s) {
    const t = document.createElement("div");
    t.className = "tt-title";
    t.textContent = s.state;
    el.appendChild(t);
    el.appendChild(row("No vehicle, beyond " + model.label, fmt.int(s.nv) + " households (" + fmt.pct(s.rate) + ")", true));
    el.appendChild(row("Rank among states and DC", s.rank + " of " + model.states.length));
    el.appendChild(row("Median county", fmt.pct(s.median)));
    el.appendChild(row("Highest county", s.top.county + " " + fmt.pct(s.top.rate)));
    const note = document.createElement("div");
    note.className = "tt-note";
    note.textContent = "Click to " + (state.focus === s.st ? "release" : "focus on") + " this state.";
    el.appendChild(note);
  }

  /* ----------------------------------------------------------------------- interaction */
  function onHover(id, event, stateRow) {
    if (id !== state.hover) { state.hover = id; applyHighlights(false); }
    if (id != null && event) showTip(event, (el) => countyTip(el, model.counties[id]));
    else if (stateRow && event) showTip(event, (el) => stateTip(el, stateRow));
    else tip.hidden = true;
  }
  function onToggleState(st) {
    state.focus = state.focus === st ? null : st;
    applyHighlights(true);
  }
  function onBrush(ids, box) {
    state.brushed = ids && ids.length ? ids : null;
    state.brushBox = state.brushed ? box : null;
    applyHighlights(true);
  }
  function onN(n) {
    if (n === state.n) return;
    state.n = n;
    $("n-slider").value = n;
    $("n-value").textContent = n;
    sets = FA.targetSets(model, state.n);
    views.coverage.setN(n);
    applyHighlights(true);
  }

  /* ----------------------------------------------------------- what gets which colour */
  function buildHighlight() {
    const marks = new Map();
    let ring = null;
    if (state.version === "v1") {
      if (state.brushed) state.brushed.forEach((id) => marks.set(id, { fill: COL.rate }));
    } else {
      sets.countIds.forEach((id) => marks.set(id, { fill: COL.count }));
      sets.rateIds.forEach((id) => marks.set(id, sets.countIds.has(id) ? { fill: COL.rate, stroke: COL.count } : { fill: COL.rate }));
      if (state.brushed) ring = new Set(state.brushed);
    }
    return { focus: state.focus, marks, ring, hover: state.hover, pinned: state.pinned };
  }

  function applyHighlights(textToo) {
    const h = buildHighlight();
    views.strips.highlight(h);
    views.scatter.highlight(h);
    if (textToo) { updateText(); writeHash(); }
  }

  /* --------------------------------------------------------- titles, legends, tables */
  function selectionSummary() {
    if (state.brushed) return { kind: "brush", ...FA.summarise(model, state.brushed) };
    if (state.focus && model.stateBy.has(state.focus)) {
      const s = model.stateBy.get(state.focus);
      return { kind: "state", name: s.state, ...FA.summarise(model, s.counties.map((c) => c.id)) };
    }
    return { kind: "all", ...FA.summarise(model, model.counties.map((c) => c.id)) };
  }

  function updateText() {
    const T = model.label, nat = model.nat;
    $("page-sub").textContent = "Households with no vehicle that live more than " + T
      + " from the nearest supermarket, across " + fmt.int(model.counties.length) + " U.S. counties. Nationally: "
      + fmt.int(nat.nv) + " households, " + fmt.pct(nat.rate) + " of all households.";

    // --- state view
    const focus = state.focus && model.stateBy.get(state.focus);
    if (focus) {
      $("t-states").textContent = focus.state + ": " + fmt.pct(focus.rate) + " of households (" + fmt.int(focus.nv)
        + ") have no vehicle and live more than " + T + " from a supermarket. The U.S. rate is " + fmt.pct(nat.rate) + ".";
    } else {
      const top = model.statesByRate.slice(0, 3).map((s) => s.state);
      $("t-states").textContent = top[0] + ", " + top[1] + " and " + top[2]
        + " have the highest shares of households with no vehicle living more than " + T + " from a supermarket";
    }
    const sortNote = { rate: "statewide rate", count: "households affected", name: "name" }[state.sort];
    $("s-states").textContent = "One row per state, sorted by " + sortNote + ". The axis is a square-root scale so the bulk of counties below 10% stays readable."
      + (state.version === "v2" ? " Bars on the right give the number of households." : "");

    // --- scatter
    const sel = selectionSummary();
    if (sel.kind === "brush") {
      $("t-scatter").textContent = "Brushed selection: " + fmt.int(sel.n) + (sel.n === 1 ? " county holds " : " counties hold ")
        + fmt.int(sel.nv) + " affected households, " + fmt.pct(sel.share) + " of the U.S. total";
    } else if (state.version === "v2") {
      const common = sets.both === 0 ? "no county" : sets.both === 1 ? "1 county" : sets.both + " counties";
      $("t-scatter").textContent = "Two lists of " + sets.n + ", " + common + " in common: the highest-rate counties are small (median "
        + fmt.int(sets.rateMedianHu) + " households), the highest-count counties are larger (median " + fmt.int(sets.countMedianHu) + ")";
    } else if (focus) {
      $("t-scatter").textContent = focus.state + "'s " + focus.n + (focus.n === 1 ? " county" : " counties") + " range from "
        + fmt.pct(focus.min) + " to " + fmt.pct(focus.max) + " (" + focus.top.county + ")";
    } else if (model.remote.n >= 20) {
      $("t-scatter").textContent = "Distance alone is a loose guide: where 90% or more of residents live beyond " + T
        + ", the car-less share of households still runs from " + fmt.pct(model.remote.min) + " to " + fmt.pct(model.remote.max);
    } else {
      $("t-scatter").textContent = "Counties far from supermarkets are not always the ones with car-less households";
    }
    $("s-scatter").textContent = "Each circle is a county. Left to right: how many residents live far from a supermarket. Bottom to top: how many households are far and also have no vehicle. Rank correlation "
      + model.rho.toFixed(2) + "." + (state.version === "v1" ? " Drag a box to select counties." : "");

    // --- V1: table of the current selection
    if (state.version === "v1") {
      const rows = sel.list.slice().sort((a, b) => b.rate - a.rate).slice(0, 6);
      const where = sel.kind === "brush" ? "the brushed selection (" + fmt.int(sel.n) + " counties)"
        : sel.kind === "state" ? sel.name : "the United States";
      FA.table($("c-table"),
        [{ text: "Highest-rate counties in " }, { strong: where },
          { text: ". Selection total: " + fmt.int(sel.nv) + " households, " + fmt.pct(sel.rate) + " of its households." }],
        rows, [
          { head: "County", cell: (c) => c.label },
          { head: "No vehicle, beyond 1 mile", cell: (c) => fmt.int(c.nv), num: true },
          { head: "% of households", cell: (c) => fmt.pct(c.rate), num: true },
          { head: "Residents beyond 1 mile", cell: (c) => fmt.pct(c.share), num: true },
          { head: "Households", cell: (c) => fmt.int(c.hu), num: true },
        ], (id) => onHover(id, null, null));
    }

    // --- V2: coverage curve text and the two lists
    if (state.version === "v2") {
      $("t-coverage").textContent = "The " + sets.n + " highest-rate counties hold " + fmt.pct(sets.rateShare)
        + " of affected households; the " + sets.n + " highest-count counties hold " + fmt.pct(sets.countShare);
      $("s-coverage").textContent = fmt.int(sets.rateHouseholds) + " versus " + fmt.int(sets.countHouseholds) + " households beyond "
        + T + "; " + sets.both + (sets.both === 1 ? " county is" : " counties are") + " on both lists. Drag across the chart to change the list length.";
      views.coverage.setCustom(state.brushed ? { n: sel.n, share: sel.share } : null);

      const box = $("c-lists");
      const perList = window.innerHeight < 900 ? 3 : 5;
      const cols = [
        { head: "County", cell: (c) => c.label },
        { head: "Households", cell: (c) => fmt.int(c.nv), num: true },
        { head: "Rate", cell: (c) => fmt.pct(c.rate), num: true },
      ];
      box.innerHTML = "";
      const a = document.createElement("div"), b = document.createElement("div");
      box.append(a, b);
      FA.table(a, [{ swatch: COL.count }, { strong: "Most households" }, { text: " (top " + perList + " of " + sets.n + ")" }],
        model.byCount.slice(0, perList), cols, (id) => onHover(id, null, null));
      FA.table(b, [{ swatch: COL.rate }, { strong: "Highest rate" }, { text: " (top " + perList + " of " + sets.n + ")" }],
        model.byRate.slice(0, perList), cols, (id) => onHover(id, null, null));
    }

    $("hint").textContent = state.version === "v1"
      ? "Click a state row to focus it. Drag a box on the scatterplot to select counties. Hover for details."
      : "Click a state row to focus it. Drag across the coverage chart to change the list length. Drag a box on the scatterplot to test your own set.";
    $("clear-btn").disabled = !(state.focus || state.brushed || state.pinned != null);
  }

  function legends() {
    const stateItems = [
      { type: "dot", fill: COL.context, opacity: 0.6, label: "County" },
      { type: "tick", fill: COL.ink, label: "Statewide rate" },
      { type: "line", stroke: "#6b7480", label: "U.S. rate" },
      { type: "dot", fill: COL.ink, label: "Counties in the focused state" },
    ];
    if (state.version === "v1") {
      FA.legend($("l-states"), stateItems.concat([{ type: "dot", fill: COL.rate, label: "Brushed counties" }]));
      FA.legend($("l-scatter"), [
        { type: "dot", fill: COL.context, opacity: 0.6, label: "County" },
        { type: "dot", fill: COL.ink, label: "Focused state" },
        { type: "dot", fill: COL.rate, label: "Brushed counties" },
        { type: "line", stroke: "#6b7480", label: "U.S. rate" },
      ]);
    } else {
      const setItems = [
        { type: "dot", fill: COL.rate, label: "On the highest-rate list" },
        { type: "dot", fill: COL.count, label: "On the most-households list" },
        { type: "dot", fill: COL.rate, stroke: COL.count, label: "On both" },
      ];
      FA.legend($("l-states"), stateItems.slice(0, 3).concat(setItems,
        [{ type: "ring", stroke: COL.ink, label: "Your brushed set" }, { type: "bar", fill: "#6b7480", label: "Households affected" }]));
      FA.legend($("l-scatter"), [{ type: "dot", fill: COL.context, opacity: 0.6, label: "County" }].concat(setItems,
        [{ type: "dot", fill: COL.ink, label: "Focused state" }]));
      FA.legend($("l-coverage"), [
        { type: "line", stroke: COL.count, width: 2.5, label: "Counties ranked by number of affected households" },
        { type: "line", stroke: COL.rate, width: 2.5, label: "Counties ranked by rate" },
        { type: "diamond", stroke: COL.ink, label: "Your brushed set" },
      ]);
    }
  }

  /* ------------------------------------------------------------------- full rebuild */
  function card(id, withTable) {
    const sec = document.createElement("section");
    sec.className = "card";
    sec.id = "card-" + id;
    const h2 = document.createElement("h2"); h2.id = "t-" + id;
    const sub = document.createElement("p"); sub.className = "sub"; sub.id = "s-" + id;
    const leg = document.createElement("div"); leg.className = "legend"; leg.id = "l-" + id;
    sec.append(h2, sub, leg);
    const chart = document.createElement("div"); chart.className = "chart"; chart.id = "c-" + id;
    sec.appendChild(chart);
    if (id === "coverage") {
      const lists = document.createElement("div"); lists.className = "lists"; lists.id = "c-lists";
      sec.appendChild(lists);
    }
    if (withTable) {
      const t = document.createElement("div"); t.className = "tablewrap"; t.id = "c-table";
      sec.appendChild(t);
    }
    return sec;
  }

  function render() {
    model = FA.model(data, activeT());
    sets = FA.targetSets(model, state.n);
    if (state.focus && !model.stateBy.has(state.focus)) state.focus = null;
    state.hover = null;
    tip.hidden = true;

    document.body.classList.toggle("v1", state.version === "v1");
    document.body.classList.toggle("v2", state.version === "v2");
    document.body.classList.toggle("present", state.present);
    document.querySelectorAll("#version-switch button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.version === state.version)));
    document.querySelectorAll("#threshold-switch button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.t === state.threshold)));
    $("present-toggle").setAttribute("aria-pressed", String(state.present));
    $("present-toggle").textContent = state.present ? "Exit presentation view" : "Presentation view";
    $("sort-select").value = state.sort;
    $("n-slider").value = state.n;
    $("n-value").textContent = state.n;

    const main = $("main");
    main.innerHTML = "";
    if (state.version === "v1") {
      main.append(card("states"), card("scatter", true));
    } else {
      main.append(card("states"), card("scatter"), card("coverage"));
    }

    // text first: the titles and table decide how much height is left for the charts
    legends();
    views = {};
    if (state.version === "v2") {
      views.coverage = { setCustom() {}, setN() {} };
    }
    views.strips = { highlight() {} };
    views.scatter = { highlight() {}, clearBrush() {} };
    updateText();

    views.strips = FA.strips($("c-states"), model, { showCounts: state.version === "v2", sort: state.sort, onHover, onToggleState });
    views.scatter = FA.scatter($("c-scatter"), model, {
      sizeByCount: state.version === "v2", onHover, onBrush, brushBox: state.brushBox,
      extraLabels: state.version === "v1" && model.T === "1"
        ? model.counties.filter((c) => ["Holmes County, OH", "LaGrange County, IN"].includes(c.label)) : [],
    });
    if (state.version === "v2") {
      views.coverage = FA.coverage($("c-coverage"), model, { n: state.n, onN });
    }
    applyHighlights(true);
  }

  /* --------------------------------------------------------------------- wiring */
  function setPresent(on) {
    state.present = on;
    render();
    const toast = $("toast");
    if (on) {
      toast.hidden = false;
      clearTimeout(setPresent.timer);
      setPresent.timer = setTimeout(() => (toast.hidden = true), 2200);
    } else {
      toast.hidden = true;
    }
  }

  // A brushed set belongs to one scatterplot: it is dropped when the version or the distance threshold changes,
  // and kept through a resize, a re-sort or the presentation toggle.
  function dropBrush() { state.brushed = null; state.brushBox = null; }

  function wire() {
    document.querySelectorAll("#version-switch button").forEach((b) => b.addEventListener("click", () => {
      if (state.version !== b.dataset.version) { state.version = b.dataset.version; dropBrush(); render(); }
    }));
    document.querySelectorAll("#threshold-switch button").forEach((b) => b.addEventListener("click", () => {
      if (state.threshold !== b.dataset.t) { state.threshold = b.dataset.t; dropBrush(); render(); }
    }));
    $("present-toggle").addEventListener("click", (e) => { e.currentTarget.blur(); setPresent(!state.present); });
    $("sort-select").addEventListener("change", (e) => { state.sort = e.target.value; render(); });
    $("n-slider").addEventListener("input", (e) => onN(+e.target.value));
    $("clear-btn").addEventListener("click", () => {
      state.focus = null; state.pinned = null;
      dropBrush();
      $("county-search").value = "";
      views.scatter.clearBrush();
      applyHighlights(true);
    });

    const byLabel = new Map(data.counties.map((c) => [c.label.toLowerCase(), c.id]));
    const list = $("county-list");
    data.counties.forEach((c) => {
      const o = document.createElement("option");
      o.value = c.label;
      list.appendChild(o);
    });
    const search = $("county-search");
    const applySearch = () => {
      const id = byLabel.get(search.value.trim().toLowerCase());
      state.pinned = id == null ? null : id;
      applyHighlights(true);
    };
    search.addEventListener("change", applySearch);
    search.addEventListener("input", () => { if (byLabel.has(search.value.trim().toLowerCase()) || search.value === "") applySearch(); });

    document.addEventListener("keydown", (e) => {
      const typing = /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName);
      if (e.key === "Escape" && state.present) setPresent(false);
      else if (!typing && (e.key === "p" || e.key === "P")) setPresent(!state.present);
    });

    let timer = null;
    window.addEventListener("resize", () => { clearTimeout(timer); timer = setTimeout(render, 150); });
    window.addEventListener("hashchange", () => { readHash(); dropBrush(); render(); });
  }

  FA.load().then((d) => {
    data = d;
    $("source-line").textContent = "Source: " + d.meta.source + " " + d.meta.vintage
      + " Distance is straight-line from home to the nearest supermarket, supercenter or large grocery store.";
    readHash();
    wire();
    render();
    window.FA_READY = true;
  }).catch((err) => {
    $("main").textContent = "Could not load the data files. Serve the web/ folder over http (for example: python -m http.server).";
    console.error(err);
  });
})();
