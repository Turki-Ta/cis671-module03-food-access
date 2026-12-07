/* views.js: the three D3 views. Each builder draws once and returns { highlight(h) } for cheap updates.
   h = { focus: "WV"|null, marks: Map(id -> {fill, stroke}), ring: Set(id), hover: id|null, pinned: id|null } */
(function () {
  "use strict";
  const FA = (window.FA = window.FA || {});
  const fmt = FA.fmt;

  const COL = { ink: "#1f2933", muted: "#5b6570", context: "#9aa1ab", rate: "#d55e00", count: "#0072b2" };
  FA.COL = COL;

  // Tick values that read well on a square-root axis.
  function rateTicks(max) {
    return [0, 1, 2, 5, 10, 20, 40, 60, 80, 100].filter((v) => v <= max);
  }

  // Small deterministic vertical offset so counties with similar rates do not stack exactly.
  function jitter(id, amp) {
    return (((id * 9301 + 49297) % 233280) / 233280 - 0.5) * 2 * amp;
  }

  function sortStates(model, sort) {
    const s = model.states.slice();
    if (sort === "name") return s.sort((a, b) => d3.ascending(a.state, b.state));
    if (sort === "count") return s.sort((a, b) => b.nv - a.nv);
    return s.sort((a, b) => b.rate - a.rate);
  }

  /* ------------------------------------------------------------------ view A: one row per state */
  FA.strips = function (el, model, opts) {
    el.innerHTML = "";
    const W = el.clientWidth, H = el.clientHeight;
    const showCounts = !!opts.showCounts;
    const m = { top: 38, right: showCounts ? 204 : 50, bottom: 4, left: 122 };
    const iw = W - m.left - m.right, ih = H - m.top - m.bottom;
    const states = sortStates(model, opts.sort);

    const y = d3.scaleBand().domain(states.map((s) => s.st)).range([0, ih]);
    const rowH = y.bandwidth();
    const x = d3.scaleSqrt().domain([0, model.rateMax]).range([0, iw]);
    const cy = (c) => y(c.st) + rowH / 2 + jitter(c.id, Math.max(0, rowH / 2 - 4));

    const svg = d3.select(el).append("svg").attr("width", W).attr("height", H)
      .attr("role", "img")
      .attr("aria-label", "One row per state. Dots are counties placed by the share of households with no vehicle living more than "
        + model.label + " from a supermarket.");
    const g = svg.append("g").attr("transform", `translate(${m.left},${m.top})`);

    // axis: ticks along the top, hairline grid behind the rows
    const ticks = rateTicks(model.rateMax);
    g.append("g").attr("class", "grid").selectAll("line").data(ticks).join("line")
      .attr("x1", (d) => Math.round(x(d)) + 0.5).attr("x2", (d) => Math.round(x(d)) + 0.5).attr("y1", -4).attr("y2", ih);
    g.append("g").selectAll("text").data(ticks).join("text").attr("class", "tick-label")
      .attr("x", (d) => x(d)).attr("y", -8).attr("text-anchor", "middle").text((d) => d);
    g.append("text").attr("class", "col-head").attr("x", -8).attr("y", -8).attr("text-anchor", "end").text("% of households");

    // rows
    const row = g.append("g").selectAll("g.row").data(states, (d) => d.st).join("g")
      .attr("class", "row").attr("transform", (d) => `translate(0,${y(d.st)})`);
    row.append("rect").attr("class", "row-bg").attr("x", -m.left).attr("width", W).attr("height", rowH);
    row.append("text").attr("class", "row-label").attr("x", -8).attr("y", rowH / 2).attr("dy", "0.35em")
      .attr("text-anchor", "end").text((d) => d.state);

    // counties (context layer)
    g.append("g").attr("class", "base").selectAll("circle").data(model.counties).join("circle")
      .attr("cx", (c) => x(c.rate)).attr("cy", cy).attr("r", 2.4)
      .attr("fill", COL.context).attr("fill-opacity", 0.5).style("pointer-events", "none");

    // U.S. reference line with its label on a second header line
    const natX = Math.round(x(model.nat.rate)) + 0.5;
    g.append("line").attr("class", "ref-line").attr("x1", natX).attr("x2", natX).attr("y1", -22).attr("y2", ih);
    g.append("text").attr("class", "ref-label").attr("x", natX + 4).attr("y", -25).text("U.S. " + fmt.pct(model.nat.rate));

    // statewide rate as a number at the right (the tick itself is drawn last, above the highlights)
    const overlay = g.append("g").style("pointer-events", "none");
    overlay.selectAll("text.row-val").data(states).join("text").attr("class", "row-val")
      .attr("x", iw + 42).attr("y", (d) => y(d.st) + rowH / 2).attr("dy", "0.35em").attr("text-anchor", "end")
      .text((d) => fmt.pct(d.rate));
    g.append("text").attr("class", "col-head").attr("x", iw + 42).attr("y", -8).attr("text-anchor", "end").text("Rate");

    // V2: number of households as an aligned bar, so rate and count can be read side by side
    if (showCounts) {
      const bx = iw + 54, bw = 92;
      const b = d3.scaleLinear().domain([0, d3.max(states, (s) => s.nv)]).range([0, bw]);
      const bh = Math.min(8, rowH - 5);
      overlay.selectAll("rect.count-bar").data(states).join("rect").attr("class", "count-bar")
        .attr("x", bx).attr("y", (d) => y(d.st) + (rowH - bh) / 2).attr("height", bh)
        .attr("width", (d) => Math.max(0.5, b(d.nv))).attr("fill", "#6b7480").attr("rx", 1.5);
      overlay.selectAll("text.count-val").data(states).join("text").attr("class", "count-val")
        .attr("x", (d) => bx + b(d.nv) + 4).attr("y", (d) => y(d.st) + rowH / 2).attr("dy", "0.35em")
        .text((d) => fmt.int(d.nv));
      g.append("line").attr("class", "ref-line").attr("x1", bx - 0.5).attr("x2", bx - 0.5).attr("y1", -4).attr("y2", ih)
        .attr("stroke", "#c5cbd2");
      g.append("text").attr("class", "col-head").attr("x", bx).attr("y", -8).text("Households affected");
    }

    const gSel = g.append("g").attr("class", "layer-set").style("pointer-events", "none");
    // statewide tick with a thin white edge so it survives on top of highlighted dots
    g.append("g").style("pointer-events", "none").selectAll("rect").data(states).join("rect").attr("class", "state-tick")
      .attr("x", (d) => x(d.rate) - 1.5).attr("y", (d) => y(d.st) + 1.5).attr("width", 3)
      .attr("height", Math.max(4, rowH - 3)).attr("fill", COL.ink).attr("stroke", "#fff").attr("stroke-width", 0.8);
    const gHover = g.append("g").style("pointer-events", "none");

    // interaction: the whole row is the hit target; within it, snap to the nearest county dot
    function nearest(s, mx) {
      let best = null, bd = 7;
      for (const c of s.counties) {
        const d = Math.abs(x(c.rate) - mx);
        if (d < bd) { bd = d; best = c; }
      }
      return best;
    }
    row.attr("tabindex", 0).attr("role", "button")
      .attr("aria-label", (d) => `${d.state}: ${fmt.pct(d.rate)} of households, ${fmt.int(d.nv)} households. Press Enter to select.`)
      .on("pointermove", function (event, d) {
        const [mx] = d3.pointer(event, g.node());
        const c = mx >= -2 && mx <= iw + 2 ? nearest(d, mx) : null;
        opts.onHover(c ? c.id : null, event, c ? null : d);
      })
      .on("pointerleave", () => opts.onHover(null, null, null))
      .on("click", function (event, d) { this.blur(); opts.onToggleState(d.st); })
      .on("keydown", (event, d) => {
        if (event.key === "Enter" || event.key === " ") { event.preventDefault(); opts.onToggleState(d.st); }
      });

    function highlight(h) {
      row.classed("is-focus", (d) => d.st === h.focus);
      const pts = [];
      if (h.focus && model.stateBy.has(h.focus)) {
        model.stateBy.get(h.focus).counties.forEach((c) => pts.push({ c, fill: COL.ink, stroke: null, r: 2.8 }));
      }
      h.marks.forEach((mk, id) => pts.push({ c: model.counties[id], fill: mk.fill, stroke: mk.stroke, r: 3 }));
      gSel.selectAll("circle").data(pts).join("circle")
        .attr("cx", (d) => x(d.c.rate)).attr("cy", (d) => cy(d.c)).attr("r", (d) => d.r)
        .attr("fill", (d) => d.fill).attr("stroke", (d) => d.stroke || "#fff")
        .attr("stroke-width", (d) => (d.stroke ? 1.6 : 0.6));

      const rings = [];
      if (h.ring) h.ring.forEach((id) => rings.push({ c: model.counties[id], w: 0.9, r: 3.6, o: 0.7 }));
      [h.pinned, h.hover].forEach((id) => { if (id != null) rings.push({ c: model.counties[id], w: 2, r: 6, o: 1 }); });
      gHover.selectAll("circle").data(rings).join("circle")
        .attr("cx", (d) => x(d.c.rate)).attr("cy", (d) => cy(d.c)).attr("r", (d) => d.r)
        .attr("fill", "none").attr("stroke", COL.ink).attr("stroke-width", (d) => d.w).attr("stroke-opacity", (d) => d.o);
    }

    return { highlight };
  };

  /* ---------------------------------------------- view B: distance-only share vs no-vehicle rate */
  FA.scatter = function (el, model, opts) {
    el.innerHTML = "";
    const W = el.clientWidth, H = el.clientHeight;
    const sized = !!opts.sizeByCount;
    const m = { top: 26, right: 20, bottom: 40, left: 46 };
    const iw = W - m.left - m.right, ih = H - m.top - m.bottom;

    const x = d3.scaleLinear().domain([0, 100]).range([0, iw]);
    const y = d3.scaleSqrt().domain([0, model.rateMax]).range([ih, 0]);
    const rScale = d3.scaleSqrt().domain([0, model.maxNv]).range([1.6, sized ? Math.min(15, iw / 28) : 1.6]);
    const r = (c) => (sized ? rScale(c.nv) : 2.6);

    const svg = d3.select(el).append("svg").attr("width", W).attr("height", H)
      .attr("role", "img")
      .attr("aria-label", "Scatterplot of counties: share of residents living more than " + model.label
        + " from a supermarket against the share of households that are also without a vehicle.");
    const g = svg.append("g").attr("transform", `translate(${m.left},${m.top})`);

    // grid and axes
    const yt = rateTicks(model.rateMax), xt = [0, 20, 40, 60, 80, 100];
    const grid = g.append("g").attr("class", "grid");
    grid.selectAll("line.h").data(yt).join("line").attr("x1", 0).attr("x2", iw)
      .attr("y1", (d) => Math.round(y(d)) + 0.5).attr("y2", (d) => Math.round(y(d)) + 0.5);
    grid.selectAll("line.v").data(xt).join("line").attr("y1", 0).attr("y2", ih)
      .attr("x1", (d) => Math.round(x(d)) + 0.5).attr("x2", (d) => Math.round(x(d)) + 0.5);
    g.append("g").selectAll("text").data(yt).join("text").attr("class", "tick-label")
      .attr("x", -7).attr("y", (d) => y(d)).attr("dy", "0.35em").attr("text-anchor", "end").text((d) => d + "%");
    g.append("g").selectAll("text").data(xt).join("text").attr("class", "tick-label")
      .attr("x", (d) => x(d)).attr("y", ih + 16).attr("text-anchor", "middle").text((d) => d + "%");
    const narrow = iw < 640;
    g.append("text").attr("class", "axis-title").attr("x", -m.left + 2).attr("y", -11)
      .text(narrow
        ? "No vehicle and beyond " + model.label + " (% of households, square-root scale)"
        : "Households with no vehicle and more than " + model.label + " from a supermarket (% of households, square-root scale)");
    g.append("text").attr("class", "axis-title").attr("x", iw).attr("y", ih + 33).attr("text-anchor", "end")
      .text(narrow
        ? "Residents beyond " + model.label + " from a supermarket (% of county population)"
        : "Residents living more than " + model.label + " from a supermarket (% of county population)");

    // counties: big bubbles first so small ones stay visible
    const data = sized ? model.counties.slice().sort((a, b) => b.nv - a.nv) : model.counties;
    const base = g.append("g").attr("class", "base");
    base.selectAll("circle").data(data).join("circle")
      .attr("cx", (c) => x(c.share)).attr("cy", (c) => y(c.rate)).attr("r", r)
      .attr("fill", COL.context).attr("fill-opacity", sized ? 0.34 : 0.42)
      .attr("stroke", "#fff").attr("stroke-width", sized ? 0.5 : 0);

    // bubble size key, in the empty top-left corner
    let keyBoxes = [];
    if (sized) {
      // space the key occupies (its title row, then the circles), so county labels stay out of it
      const kr = rScale(model.maxNv);
      keyBoxes = [[0, -14, 196, 32], [0, 18, kr * 6 + 74, kr * 2 + 40]];
      const key = g.append("g").attr("transform", "translate(14,12)").style("pointer-events", "none");
      const steps = [0.1, 0.4, 1].map((f) => {
        const raw = model.maxNv * f, mag = Math.pow(10, Math.floor(Math.log10(Math.max(raw, 1))));
        return Math.max(1, Math.round(raw / mag) * mag);
      });
      const rMax = rScale(steps[2]);
      key.append("text").attr("class", "col-head").attr("x", 0).attr("y", 0).text("Circle area = households affected");
      let cx = rMax;
      steps.forEach((v) => {
        const rr = rScale(v);
        key.append("circle").attr("cx", cx).attr("cy", 12 + rMax).attr("r", rr)
          .attr("fill", COL.context).attr("fill-opacity", 0.34).attr("stroke", "#7d858f").attr("stroke-width", 0.8);
        key.append("text").attr("class", "tick-label").attr("x", cx).attr("y", 12 + rMax * 2 + 13)
          .attr("text-anchor", "middle").text(fmt.int(v));
        cx += rMax * 2 + 22;
      });
    }

    const gFocus = g.append("g").attr("class", "layer-focus").style("pointer-events", "none");
    const gSel = g.append("g").attr("class", "layer-set").style("pointer-events", "none");

    // U.S. reference line, drawn above the bubbles so its label stays readable
    const natY = Math.round(y(model.nat.rate)) + 0.5;
    g.append("line").attr("class", "ref-line").attr("x1", 0).attr("x2", iw).attr("y1", natY).attr("y2", natY);
    g.append("text").attr("class", "ref-label dot-label").attr("x", 6).attr("y", natY - 5)
      .text("U.S. rate " + fmt.pct(model.nat.rate));
    const gRing = g.append("g").attr("class", "layer-ring").style("pointer-events", "none");
    const gLabel = g.append("g").attr("class", "layer-label").style("pointer-events", "none");

    // brush on top; it also carries the nearest-point hover
    const delaunay = d3.Delaunay.from(model.counties, (c) => x(c.share), (c) => y(c.rate));
    const gBrush = g.append("g").attr("class", "brush");
    let frame = null;
    // the brush reaches a few pixels past the plot so counties sitting on an edge (0% or 100%) can be boxed
    const brush = d3.brush().extent([[-6, -6], [iw + 6, ih + 6]]).on("brush end", (event) => {
      if (!event.sourceEvent) return;
      const s = event.selection;
      if (frame) cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (!s) { opts.onBrush(null, null); return; }
        const [[x0, y0], [x1, y1]] = s;
        const ids = [];
        for (const c of model.counties) {
          const px = x(c.share), py = y(c.rate);
          if (px >= x0 && px <= x1 && py >= y0 && py <= y1) ids.push(c.id);
        }
        // the box is handed back as fractions of the plot so it can be redrawn after a resize
        opts.onBrush(ids, [x0 / iw, y0 / ih, x1 / iw, y1 / ih]);
      });
    });
    gBrush.call(brush);
    if (opts.brushBox) {
      const b = opts.brushBox;
      gBrush.call(brush.move, [[b[0] * iw, b[1] * ih], [b[2] * iw, b[3] * ih]]);
    }
    gBrush.on("pointermove.hover", (event) => {
      const [mx, my] = d3.pointer(event, g.node());
      const i = delaunay.find(mx, my);
      const c = model.counties[i];
      const near = c && Math.hypot(x(c.share) - mx, y(c.rate) - my) <= Math.max(26, r(c) + 6);
      opts.onHover(near ? c.id : null, event, null);
    }).on("pointerleave.hover", () => opts.onHover(null, null, null));

    // selective direct labels with a simple collision test
    function placeLabels(items, bubbles) {
      const placed = keyBoxes.slice();
      const overlaps = ([bx, by, bw, bh]) => placed.some((p) => bx < p[0] + p[2] && bx + bw > p[0] && by < p[1] + p[3] && by + bh > p[1]);
      const hitsBubble = ([bx, by, bw, bh], own) => bubbles.some(([cx, cy, cr, id]) => {
        if (id === own) return false;
        const dx = Math.max(bx - cx, 0, cx - (bx + bw)), dy = Math.max(by - cy, 0, cy - (by + bh));
        return dx * dx + dy * dy < cr * cr;
      });
      const out = [];
      for (const it of items) {
        const c = it.c, px = x(c.share), py = y(c.rate), rr = r(c) + 4;
        const w = c.label.length * 6.1 + 4, hgt = 13;
        // next to the mark if there is room; otherwise lift the label into the empty band above, on a leader line
        const beside = [
          { x: px + rr, y: py + 4, anchor: "start", box: [px + rr, py - 8, w, hgt] },
          { x: px - rr, y: py + 4, anchor: "end", box: [px - rr - w, py - 8, w, hgt] },
          { x: px, y: py - rr - 2, anchor: "middle", box: [px - w / 2, py - rr - 14, w, hgt] },
        ];
        const lifted = d3.range(34, 260, 14).map((dy) => {
          const lx = Math.max(w / 2 + 2, Math.min(iw - w / 2, px));
          return { x: lx, y: py - dy, anchor: "middle", box: [lx - w / 2, py - dy - 11, w, hgt], leader: [px, py - r(c), px, py - dy + 4] };
        });
        const tries = it.leader ? lifted : beside.concat(lifted);
        for (const t of tries) {
          const [bx, by, bw, bh] = t.box;
          if (bx < 0 || bx + bw > iw + m.right - 2 || by < -m.top + 14) continue;
          if (overlaps(t.box) || hitsBubble(t.box, c.id)) continue;
          // a leader line must not run through a label that is already placed
          const stem = t.leader ? [t.leader[0] - 1, t.leader[3], 2, t.leader[1] - t.leader[3]] : null;
          if (stem && overlaps(stem)) continue;
          placed.push(t.box);
          if (stem) placed.push(stem);
          out.push({ c, x: t.x, y: t.y, anchor: t.anchor, strong: it.strong, leader: t.leader });
          break;
        }
      }
      return out;
    }

    function highlight(h) {
      base.attr("opacity", h.focus ? 0.4 : 1);

      const focusList = h.focus && model.stateBy.has(h.focus) ? model.stateBy.get(h.focus).counties : [];
      gFocus.selectAll("circle").data(focusList, (c) => c.id).join("circle")
        .attr("cx", (c) => x(c.share)).attr("cy", (c) => y(c.rate)).attr("r", (c) => Math.max(2.8, r(c)))
        .attr("fill", COL.ink).attr("fill-opacity", sized ? 0.55 : 0.85).attr("stroke", "#fff").attr("stroke-width", 0.6);

      const pts = [];
      h.marks.forEach((mk, id) => pts.push({ c: model.counties[id], mk }));
      if (sized) pts.sort((a, b) => b.c.nv - a.c.nv);
      gSel.selectAll("circle").data(pts, (d) => d.c.id).join("circle")
        .attr("cx", (d) => x(d.c.share)).attr("cy", (d) => y(d.c.rate)).attr("r", (d) => Math.max(2.8, r(d.c)))
        .attr("fill", (d) => d.mk.fill).attr("fill-opacity", sized ? 0.78 : 0.9)
        .attr("stroke", (d) => d.mk.stroke || "#fff").attr("stroke-width", (d) => (d.mk.stroke ? 1.8 : 0.6));

      const rings = [];
      [h.pinned, h.hover].forEach((id) => { if (id != null) rings.push({ c: model.counties[id], w: 2, pad: 3 }); });
      gRing.selectAll("circle").data(rings).join("circle")
        .attr("cx", (d) => x(d.c.share)).attr("cy", (d) => y(d.c.rate)).attr("r", (d) => Math.max(2.8, r(d.c)) + d.pad)
        .attr("fill", "none").attr("stroke", COL.ink).attr("stroke-width", (d) => d.w);

      // label order = priority: hovered and searched counties first, then the story points
      const want = [];
      const seen = new Set();
      const push = (c, strong, leader) => { if (c && !seen.has(c.id)) { seen.add(c.id); want.push({ c, strong, leader }); } };
      if (h.hover != null) push(model.counties[h.hover], true);
      if (h.pinned != null) push(model.counties[h.pinned], true);
      if (h.focus && focusList.length) {
        focusList.slice().sort((a, b) => b.rate - a.rate).slice(0, 3).forEach((c) => push(c, false));
      } else {
        model.byRate.slice(0, sized ? 3 : 4).forEach((c) => push(c, false));
        (opts.extraLabels || []).forEach((c) => push(c, false));
        if (sized) model.byCount.slice(0, 2).forEach((c) => push(c, false, true));
      }
      const bubbles = pts.filter((d) => r(d.c) >= 4).map((d) => [x(d.c.share), y(d.c.rate), r(d.c) + 1, d.c.id]);
      const labels = placeLabels(want, bubbles);
      gLabel.selectAll("line").data(labels.filter((d) => d.leader), (d) => d.c.id).join("line").attr("class", "leader")
        .attr("x1", (d) => d.leader[0]).attr("y1", (d) => d.leader[1]).attr("x2", (d) => d.leader[2]).attr("y2", (d) => d.leader[3]);
      gLabel.selectAll("text").data(labels, (d) => d.c.id).join("text")
        .attr("class", (d) => "dot-label" + (d.strong ? " strong" : ""))
        .attr("x", (d) => d.x).attr("y", (d) => d.y).attr("text-anchor", (d) => d.anchor).text((d) => d.c.label);
    }

    function clearBrush() { gBrush.call(brush.move, null); }

    return { highlight, clearBrush };
  };

  /* --------------------------------- view C (V2): how much of the U.S. total do the top-n counties hold? */
  FA.coverage = function (el, model, opts) {
    el.innerHTML = "";
    const W = el.clientWidth, H = el.clientHeight;
    const m = { top: 22, right: 22, bottom: 40, left: 46 };
    const iw = W - m.left - m.right, ih = H - m.top - m.bottom;
    const N = FA.MAX_N;

    const yMaxRaw = model.cumCount[N];
    const yMax = [20, 30, 40, 50, 60, 70, 80, 90, 100].find((v) => v >= yMaxRaw + 8) || 100;
    const x = d3.scaleLinear().domain([0, N]).range([0, iw]);
    const y = d3.scaleLinear().domain([0, yMax]).range([ih, 0]);

    const svg = d3.select(el).append("svg").attr("width", W).attr("height", H)
      .attr("role", "img")
      .attr("aria-label", "Cumulative share of affected households covered by the first n counties, ranked by number and ranked by rate.");
    const g = svg.append("g").attr("transform", `translate(${m.left},${m.top})`);

    const yt = y.ticks(5), xt = [0, 100, 200, 300, 400, 500];
    const grid = g.append("g").attr("class", "grid");
    grid.selectAll("line.h").data(yt).join("line").attr("x1", 0).attr("x2", iw)
      .attr("y1", (d) => Math.round(y(d)) + 0.5).attr("y2", (d) => Math.round(y(d)) + 0.5);
    g.append("g").selectAll("text").data(yt).join("text").attr("class", "tick-label")
      .attr("x", -7).attr("y", (d) => y(d)).attr("dy", "0.35em").attr("text-anchor", "end").text((d) => d + "%");
    g.append("g").selectAll("text").data(xt).join("text").attr("class", "tick-label")
      .attr("x", (d) => x(d)).attr("y", ih + 16).attr("text-anchor", "middle").text((d) => d);
    g.append("text").attr("class", "axis-title").attr("x", -m.left + 2).attr("y", -9)
      .text("Share of all affected U.S. households covered");
    g.append("text").attr("class", "axis-title").attr("x", iw).attr("y", ih + 33).attr("text-anchor", "end")
      .text("Number of counties targeted (of " + fmt.int(model.counties.length) + ")");

    const idx = d3.range(0, N + 1);
    const line = (cum) => d3.line().x((k) => x(k)).y((k) => y(cum[k]))(idx);
    g.append("path").attr("d", line(model.cumCount)).attr("fill", "none").attr("stroke", COL.count)
      .attr("stroke-width", 2).attr("stroke-linejoin", "round");
    g.append("path").attr("d", line(model.cumRate)).attr("fill", "none").attr("stroke", COL.rate)
      .attr("stroke-width", 2).attr("stroke-linejoin", "round");

    // direct labels at the line ends
    // Direct labels at the line ends when there is room; the legend above the chart always names the lines.
    // The curves rise to the right, so a label sitting above a line end never crosses that line.
    const yEndCount = y(model.cumCount[N]), yEndRate = y(model.cumRate[N]);
    if (yEndCount >= 18 && yEndRate - yEndCount >= 30) {
      g.append("text").attr("class", "line-label").attr("x", iw - 2).attr("y", yEndCount - 9)
        .attr("text-anchor", "end").text("ranked by number of households");
      g.append("text").attr("class", "line-label").attr("x", iw - 2).attr("y", yEndRate - 9)
        .attr("text-anchor", "end").text("ranked by rate");
    }

    const gHandle = g.append("g").style("pointer-events", "none");
    const gCustom = g.append("g").style("pointer-events", "none");
    gHandle.append("line").attr("class", "ref-line handle-line").attr("y1", 0).attr("y2", ih);
    gHandle.append("circle").attr("class", "h-count").attr("r", 5).attr("fill", COL.count).attr("stroke", "#fff").attr("stroke-width", 2);
    gHandle.append("circle").attr("class", "h-rate").attr("r", 5).attr("fill", COL.rate).attr("stroke", "#fff").attr("stroke-width", 2);
    gHandle.append("text").attr("class", "handle-label l-count");
    gHandle.append("text").attr("class", "handle-label l-rate");
    gHandle.append("text").attr("class", "handle-label l-n").attr("y", ih + 16).attr("text-anchor", "middle");
    gHandle.append("rect").attr("class", "n-bg").attr("y", ih + 5).attr("height", 14).attr("fill", "#fff").lower();

    function setN(n) {
      const hx = Math.round(x(n)) + 0.5;
      const right = hx < iw - 130;
      gHandle.select(".handle-line").attr("x1", hx).attr("x2", hx).attr("y1", y(model.cumCount[n]));
      gHandle.select(".h-count").attr("cx", hx).attr("cy", y(model.cumCount[n]));
      gHandle.select(".h-rate").attr("cx", hx).attr("cy", y(model.cumRate[n]));
      const yc = y(model.cumCount[n]), yr = y(model.cumRate[n]);
      const close = Math.abs(yc - yr) < 16;
      gHandle.select(".l-count").attr("x", hx + (right ? 9 : -9)).attr("y", yc + (close ? -7 : 4))
        .attr("text-anchor", right ? "start" : "end").text(fmt.pct(model.cumCount[n]));
      gHandle.select(".l-rate").attr("x", hx + (right ? 9 : -9)).attr("y", yr + (close ? 15 : 4))
        .attr("text-anchor", right ? "start" : "end").text(fmt.pct(model.cumRate[n]));
      gHandle.select(".l-n").attr("x", hx).text(n + " counties");
      gHandle.select(".n-bg").attr("x", hx - 38).attr("width", 76);
    }

    function setCustom(sel) {
      gCustom.selectAll("*").remove();
      if (!sel || !sel.n) return;
      const over = sel.n > N;
      const px = x(Math.min(sel.n, N)), py = y(Math.min(sel.share, yMax));
      gCustom.append("path").attr("d", d3.symbol(d3.symbolDiamond, 90)())
        .attr("transform", `translate(${px},${py})`).attr("fill", "#fff").attr("stroke", COL.ink).attr("stroke-width", 2);
      const left = px > iw * 0.6;
      gCustom.append("text").attr("class", "handle-label").attr("x", px + (left ? -10 : 10)).attr("y", py + 4)
        .attr("text-anchor", left ? "end" : "start").text(fmt.pct(sel.share) + (over ? " (more than " + N + " counties)" : ""));
    }

    // drag anywhere on the plot to move the handle
    let dragging = false;
    const toN = (event) => {
      const [mx] = d3.pointer(event, g.node());
      return Math.max(10, Math.min(N, Math.round(x.invert(mx) / 5) * 5));
    };
    g.append("rect").attr("class", "drag-overlay").attr("width", iw).attr("height", ih + 20).attr("fill", "transparent")
      .on("pointerdown", function (event) { dragging = true; this.setPointerCapture(event.pointerId); opts.onN(toN(event)); })
      .on("pointermove", (event) => { if (dragging) opts.onN(toN(event)); })
      .on("pointerup pointercancel", function (event) { dragging = false; this.releasePointerCapture(event.pointerId); });

    setN(opts.n);
    return { setN, setCustom };
  };

  /* ------------------------------------------------------------------------- small HTML helpers */
  FA.legend = function (el, items) {
    el.innerHTML = "";
    items.forEach((it) => {
      const span = document.createElement("span");
      const svg = d3.select(span).append("svg").attr("width", 16).attr("height", 12);
      if (it.type === "dot") {
        svg.append("circle").attr("cx", 8).attr("cy", 6).attr("r", 4).attr("fill", it.fill)
          .attr("fill-opacity", it.opacity == null ? 1 : it.opacity)
          .attr("stroke", it.stroke || "none").attr("stroke-width", it.stroke ? 1.8 : 0);
      } else if (it.type === "ring") {
        svg.append("circle").attr("cx", 8).attr("cy", 6).attr("r", 4.2).attr("fill", "none").attr("stroke", it.stroke).attr("stroke-width", 1.4);
      } else if (it.type === "tick") {
        svg.append("rect").attr("x", 6.75).attr("y", 0.5).attr("width", 2.5).attr("height", 11).attr("fill", it.fill);
      } else if (it.type === "line") {
        svg.append("line").attr("x1", 1).attr("x2", 15).attr("y1", 6).attr("y2", 6).attr("stroke", it.stroke).attr("stroke-width", it.width || 1);
      } else if (it.type === "diamond") {
        svg.append("path").attr("d", "M8,1.5 L12,6 L8,10.5 L4,6 Z").attr("fill", "#fff").attr("stroke", it.stroke).attr("stroke-width", 1.6);
      } else if (it.type === "bar") {
        svg.append("rect").attr("x", 1).attr("y", 3).attr("width", 14).attr("height", 6).attr("rx", 1.5).attr("fill", it.fill);
      }
      span.appendChild(document.createTextNode(it.label));
      el.appendChild(span);
    });
  };

  /* A compact table of counties. cols: [{head, cell(c), num}] */
  FA.table = function (el, caption, rows, cols, onHover) {
    el.innerHTML = "";
    const cap = document.createElement("p");
    cap.className = "cap";
    caption.forEach((part) => {
      if (part.swatch) {
        const sw = document.createElement("span");
        sw.className = "swatch";
        sw.style.background = part.swatch;
        cap.appendChild(sw);
        cap.appendChild(document.createTextNode(" "));
      } else if (part.strong) {
        const b = document.createElement("strong");
        b.textContent = part.strong;
        cap.appendChild(b);
      } else {
        cap.appendChild(document.createTextNode(part.text));
      }
    });
    el.appendChild(cap);

    const table = document.createElement("table");
    table.className = "mini";
    const htr = table.createTHead().insertRow();
    cols.forEach((col) => {
      const th = document.createElement("th");
      th.textContent = col.head;
      if (col.num) th.className = "num";
      htr.appendChild(th);
    });
    const body = table.createTBody();
    rows.forEach((c) => {
      const tr = body.insertRow();
      cols.forEach((col) => {
        const td = tr.insertCell();
        td.textContent = col.cell(c);
        if (col.num) td.className = "num";
      });
      tr.addEventListener("pointerenter", () => onHover(c.id));
      tr.addEventListener("pointerleave", () => onHover(null));
    });
    el.appendChild(table);
  };
})();
