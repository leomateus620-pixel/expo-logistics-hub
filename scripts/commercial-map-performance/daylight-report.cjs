// Aggregate the local browser probes without storing any RPC fixture or URL.
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const [root, output, section] = process.argv.slice(2);
const read = (file) =>
  JSON.parse(fs.readFileSync(path.join(root, file), "utf8"));
const profiles = ["detail", "auto", "fluidity"];
const builds = ["base", "candidate"];
const round = (value) =>
  typeof value === "number" ? Number(value.toFixed(3)) : value;
function csv(name, rows) {
  assert(rows.length);
  const keys = Object.keys(rows[0]);
  for (const row of rows)
    for (const key of keys)
      assert(
        typeof row[key] !== "number" || Number.isFinite(row[key]),
        name + " " + key,
      );
  const escape = (v) => {
    const text = String(round(v) ?? "");
    return /[,\n"]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text;
  };
  fs.mkdirSync(output, { recursive: true });
  const lines = [
    keys.join(","),
    ...rows.map((row) => keys.map((k) => escape(row[k])).join(",")),
  ];
  fs.writeFileSync(path.join(output, name + ".csv"), lines.join("\n") + "\n");
  console.log(name, rows.length);
}
function median(values) {
  const a = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!a.length) return null;
  const middle = Math.floor(a.length / 2);
  return (a[middle] + a[Math.floor((a.length - 1) / 2)]) / 2;
}

function entries() {
  const rows = [];
  let inventory, selected;
  for (const profile of profiles)
    for (let pair = 1; pair <= 10; pair++)
      for (const build of builds)
        for (const cold of [true, false]) {
          const result = read(
            `management/${profile}-${pair}-${build}/${cold ? "cold" : "result"}.json`,
          );
          const { times: t, resources, marks, final } = result;
          assert(
            t.valid &&
              t.selectedFrame >= t.nativeClick &&
              result.reopen === !cold,
          );
          assert(!result.failure && !result.errors.length);
          inventory ??= final.execution.inventory;
          selected ??= result.selected;
          assert(inventory && selected);
          assert.deepEqual(final.execution.inventory, inventory);
          assert.equal(result.selected, selected);
          const span = (key) =>
            marks[key + ":end"] >= marks[key + ":start"]
              ? marks[key + ":end"] - marks[key + ":start"]
              : null;
          const viaGesture = resources.filter(
            ([, start]) => start <= t.gestureFrame,
          );
          const exclusive = viaGesture.filter(([url]) =>
            /\.gl(?:b|tf)(?:$|\?)|^\/maps\/(?:headquarters-b12|ultra-realistic)\/|^\/assets\/ultra(?:Park-|Assets\.worker-)/i.test(
              url,
            ),
          );
          assert.deepEqual(exclusive, []);
          rows.push({
            profile,
            pair,
            build,
            cache: cold ? "cold" : "warm",
            tier: final.runtime.qualityTier,
            dpr: final.dpr,
            firstGestureMs: t.gestureFrame,
            dragMs: t.gestureFrame - t.pointer,
            highlightMs: t.selectedFrame - t.nativeClick,
            sheetMs: t.sheetFrame - t.nativeClick,
            priceMs: result.priceFrame - t.nativeClick,
            initiatedTransferBytes: viaGesture.reduce(
              (sum, r) => sum + r[4],
              0,
            ),
            exclusive: exclusive.length,
            dataReadyMs: marks["essential-data:end"],
            rendererMs: span("renderer:create"),
            sceneMs: span("critical-scene"),
            geometryMs: span("geometry-preparation"),
            contextMs: span("webgl-context"),
            texturesMs: span("textures"),
            uploadMs: span("texture-upload"),
            compileMs: span("compile-direct"),
            shadowMs: span("shadow-preparation"),
            readyMs: marks["commercial-map-ready"],
            firstDrawMs: marks["first-draw"],
            hydrationMs: marks["secondary-hydration-complete"],
          });
        }
  csv("gestao", rows);
}
function publicEntries() {
  const rows = [];
  for (const kind of ["desk", "mobile"]) {
    const { cpuThrottle, rows: samples } = read("park-" + kind + ".json");
    for (const build of builds)
      for (const cache of ["cold", "warm"]) {
        const set = samples.filter(
          (row) => row.build === build && row.cache === cache,
        );
        assert.equal(set.length, 10);
        for (const r of set) {
          const m = r.milestones;
          assert(m.valid && Number.isFinite(m.gestureFrame));
          assert.equal(r.throughGestureAssets.b12.requests, 0);
          if (kind === "mobile") assert.equal(r.touchPick.matched, true);
          const start = kind === "mobile" ? m.detailTouch : m.detailEnter;
          assert(m.detailFrame >= start);
          rows.push({
            kind,
            cpuThrottle,
            pair: r.round,
            build,
            cache,
            tier: r.tier,
            dpr: r.rendererDpr,
            firstGestureMs: m.gestureFrame,
            readyMs: m.ready,
            readyBytes: m.readyBytes,
            detailMs: m.detailFrame - start,
            detailRpcMs: r.detailRpc
              ? r.detailRpc.endMs - r.detailRpc.startMs
              : null,
            b12: r.throughGestureAssets.b12.requests,
            rasters: r.throughGestureAssets.rasters.requests,
            materials: r.throughGestureAssets.materials.requests,
          });
        }
      }
  }
  csv("parque-publico", rows);
}
function motion(flight = "motion") {
  const rows = [],
    segments = [];
  const mobile = flight === "mobile";
  const webkit = flight === "webkit";
  const suffix = mobile ? "-celular" : webkit ? "-webkit" : "";
  const modes = mobile
    ? ["auto", "fluidity"]
    : webkit
      ? ["auto"]
      : [...profiles, "ultra-realistic"];
  let browser;
  for (const profile of modes)
    for (let pair = 1; pair <= 3; pair++)
      for (const build of builds) {
        const report = read(
          `${flight}/${profile}-${pair}-${build}/motion.json`,
        );
        const { motion: m } = report;
        browser ??= report.browser;
        assert.equal(report.browser, browser);
        assert.equal(report.engine, webkit ? "webkit" : "chromium");
        assert.equal(report.cpu, mobile ? 3 : 1);
        assert.equal(report.viewport.devicePixelRatio, mobile ? 2 : 1);
        assert.deepEqual(
          report.viewport.css,
          mobile ? [390, 844] : [1366, 768],
        );
        if (mobile) assert(report.viewport.touch > 0);
        assert(
          m.durationMs >= 60000 &&
            report.quality === profile &&
            !report.errors.length,
        );
        assert.deepEqual(report.opening.inventory, report.end.inventory);
        assert.equal(report.end.health.status, "ready");
        const parts = Object.entries(m.sectors);
        assert.equal(
          parts.reduce((sum, [, values]) => sum + values.n, 0),
          m.present.n,
        );
        for (const [destination, values] of parts) {
          segments.push({
            profile,
            pair,
            build,
            destination,
            frames: values.n,
            p50: values.p50,
            p95: values.p95,
            p99: values.p99,
            worst: values.peak,
            over50: values.over50,
            submissionP95: values.cpu?.p95,
            gpuSamples: values.gpu?.n,
            gpuP50: values.gpu?.p50,
            gpuP95: values.gpu?.p95,
            shadowFrames: values.shadowFrames,
          });
        }
        rows.push({
          profile,
          pair,
          build,
          seconds: m.durationMs / 1000,
          dpr: m.dpr.join(" / "),
          rafControlP50: m.control.p50,
          frames: m.present.n,
          fps: m.fps,
          p50: m.present.p50,
          p95: m.present.p95,
          p99: m.present.p99,
          over50: m.present.over50,
          worst: m.present.peak,
          submissionP50: m.submissionMs.p50,
          submissionP95: m.submissionMs.p95,
          submitIntervalP95: m.submit?.p95,
          gpuSamples: m.gpuMs?.n ?? 0,
          disjoint: m.gpuTimer?.disjoint,
          timedOut: m.gpuTimer?.timedOut,
          gpuP50: m.gpuMs?.p50,
          gpuP95: m.gpuMs?.p95,
          shadowFrames: m.shadowFrames,
          peakCalls: m.calls,
          peakTriangles: m.triangles,
          peakTextures: m.textures,
          peakPrograms: m.programs,
          engine: report.engine,
          version: report.browser,
          cpuThrottling: report.cpu,
          viewport: report.viewport.css.join("x"),
          screenDpr: report.viewport.devicePixelRatio,
          buffer: report.viewport.drawingBuffer.join("x"),
        });
      }
  csv("percurso" + suffix, rows);
  csv("trechos" + suffix, segments);
}
function shots() {
  const a = read("cost-base/poses.json"),
    b = read("cost-candidate/poses.json");
  const rows = [],
    cameras = [];
  assert.deepEqual(Object.keys(a), Object.keys(b));
  for (const name of Object.keys(a)) {
    const before = a[name],
      after = b[name];
    const camera = { name };
    for (const key of [
      "position",
      "target",
      "quaternion",
      "fov",
      "lens",
      "buffer",
      "dpr",
      "near",
      "far",
      "inventory",
    ]) {
      assert.deepEqual(before[key], after[key], name + " " + key);
      if (key !== "inventory")
        camera[key] = Array.isArray(before[key])
          ? before[key].map((x) => Number(x.toFixed(8))).join(" ")
          : before[key].toFixed(8);
    }
    cameras.push(camera);
    for (const build of builds) {
      const x = build === "base" ? before : after;
      const f = x.cost.frames;
      const lit = f.filter((r) => r.shadowCalls > 0),
        cached = f.filter((r) => !r.shadowCalls);
      assert(x.health.status === "ready" && f.length >= 16);
      rows.push({
        name,
        build,
        angle: x.altitude,
        exposure: x.exposure,
        tier: x.tier,
        dpr: x.dpr,
        shadowSize: x.shadow[2],
        shadowWidth: x.shadowWindow?.enabled ? x.shadowWindow.width : null,
        frameSamples: f.length,
        shadowSamples: lit.length,
        gpuSamples: f.filter((r) => Number.isFinite(r.gpu)).length,
        disjoint: x.cost.timer.disjoint,
        gpuTimeouts: x.cost.timer.timedOut,
        drawCalls: median(f.map((r) => r.calls - r.shadowCalls)),
        triangles: median(f.map((r) => r.triangles - r.shadowTriangles)),
        shadowCalls: median(lit.map((r) => r.shadowCalls)),
        shadowTriangles: median(lit.map((r) => r.shadowTriangles)),
        geometries: x.geometries,
        programs: x.programs,
        textures: x.textures,
        materialBytesEstimate: x.materialBytes,
        cumulativeTransferBytes: x.bytes,
        headquarters: x.headquarters?.source,
        cpuCachedP50: median(cached.map((r) => r.cpu)),
        cpuUpdatedP50: median(lit.map((r) => r.cpu)),
        gpuCachedP50: median(cached.map((r) => r.gpu)),
        gpuUpdatedP50: median(lit.map((r) => r.gpu)),
      });
    }
  }
  csv("vistas", rows);
  csv("cameras", cameras);
}
// Compare the same simulated consultation and draft selection without
// exporting fixture ids, funds, buyers or the full contents of a panel.
function interactions() {
  const open = (file) => {
    const result = read(file);
    assert(!result.failure && !result.errors?.length, file);
    return result;
  };
  const visits = [],
    points = [],
    heights = [],
    thresholds = [];
  for (const profile of ["detail", "ultra"]) {
    const ultra = Number(profile === "ultra");
    const approaches = open(`soleiras-${ultra}/result.json`).approaches;
    assert.deepEqual(approaches.map((x) => x.id).sort(), ["B3", "B4", "B5"]);
    for (const { id, records } of approaches) {
      assert.equal(records.length, 9);
      for (const record of records) {
        assert.equal(record.owners, 1);
        thresholds.push({ profile, id, ...record });
      }
    }
    for (const touch of [0, 1]) {
      const viewport = touch ? "390x844" : "1366x768";
      const { projection, gesture, pavilions } = open(
        `plantas-${profile}/${viewport}/functional.json`,
      );
      assert.deepEqual(
        pavilions.map((p) => p.code),
        ["B1", "B2", "B3", "B4", "B5", "B6", "B8", "B10"],
      );
      for (const p of pavilions) {
        assert(p.position < 0.05 && p.target < 0.05 && projection.maxPx < 0.01);
        visits.push({
          profile,
          viewport,
          ...projection,
          dprBefore: gesture.dpr[0],
          dprAfter: gesture.dpr[1],
          code: p.code,
          module: p.module,
          positionError: p.position,
          targetError: p.target,
        });
      }
      const selection = open(`alturas-${touch}-${ultra}/result.json`).visits;
      assert.equal(selection.length, 4);
      for (const visit of selection) {
        assert.match(visit.title, /Lote 0?1 .*Quadra D/i);
        heights.push({
          profile,
          touch,
          y: visit.position[1],
          title: visit.title,
          sheetMs: visit.latency,
        });
      }
      const pair = builds.map((build) =>
        open(`vendas-${build}-${profile}-${touch}/commerce.json`),
      );
      // Projected click coordinates depend on layout timing, not identity.
      for (const mode of ["food", "explicitSelection"]) {
        const [before, after] = pair.map((result) =>
          result[mode].map(({ point, label, parent, position, subtotal }) => ({
            point,
            label,
            parent,
            position,
            subtotal,
          })),
        );
        assert.equal(after.length, 3);
        assert.deepEqual(before, after);
        for (const { point, parent, subtotal } of after) {
          assert.equal(Boolean(subtotal), mode === "explicitSelection");
          points.push({
            profile,
            touch,
            mode,
            code: point,
            parent,
            subtotalShown: Boolean(subtotal),
            equalToBase: true,
          });
        }
      }
      if (!touch) {
        const [before, after] = pair.map((result) =>
          [...result.statuses, result.changed].map(
            ({ code, id, entity, heading, status, info }) => ({
              code,
              id,
              entity,
              heading,
              status,
              info,
            }),
          ),
        );
        assert.equal(after.length, 6);
        assert.deepEqual(before, after);
        for (const { code, status } of after)
          points.push({
            profile,
            touch,
            mode: status,
            code,
            parent: "",
            subtotalShown: null,
            equalToBase: true,
          });
      }
    }
  }
  csv("plantas", visits);
  csv("consulta-simulada", points);
  csv("alturas", heights);
  csv("soleiras", thresholds);

  const [baseline, proposal] = builds.map((build) => {
    const { park, observations } = open(`filters-${build}/result.json`).filters;
    return [{ label: "Parque", legend: park }, ...observations];
  });
  const summary = [];
  assert.equal(baseline.length, proposal.length);
  for (const [i, { label, legend }] of proposal.entries()) {
    assert.equal(label, baseline[i].label);
    assert.deepEqual(legend, baseline[i].legend);
    assert(legend.statuses.length);
    for (const [field, value] of [
      ["Total", legend.total],
      ...legend.areas,
      ...legend.statuses.map((s) => s.split(": ")),
    ]) {
      summary.push({ scope: label, field, value, equalToBase: true });
    }
  }
  csv("legenda", summary);

  const stability = [];
  function add(series, index, state, scene, frames) {
    const { geometries, programs, textures, heap, sceneNodes } = scene;
    stability.push({
      series,
      cycle: index + 1,
      state,
      geometries,
      programs,
      textures,
      sceneNodes,
      jsHeapBytes: heap,
      idleFrames: frames,
    });
  }
  const light = open("cycles/result.json"),
    quality = open("life/lifecycle.json");
  assert.equal(light.cycles.length, 20);
  assert.equal(quality.cycles.length, 20);
  light.cycles.forEach((sample, i) => {
    assert.deepEqual(sample.end.inventory, light.initial.inventory);
    add("B8", i, sample.light, sample.end);
  });
  quality.cycles.forEach((sample, i) => {
    add("quality", i, "ultra", sample.activeScene, sample.idleFrames);
    add("quality", i, "restored", sample.after);
  });
  csv("estabilidade", stability);
}
const tasks = { entries, publicEntries, motion, shots };
if (!root || !output)
  throw Error("Expected results folder and CSV destination");
if (section === "mobile" || section === "webkit") motion(section);
else if (section === "interactions") interactions();
else if (section) tasks[section]();
else Object.values(tasks).forEach((task) => task());
