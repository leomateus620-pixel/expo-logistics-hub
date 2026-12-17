// The flight and the tests share the same poses. Never use a capture loop
// as a frame-rate measurement. Supply FFMPEG only when exporting a movie.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { once } = require("node:events");
const { spawn } = require("node:child_process");
const { setup, enter, snapshot } = require("./ultra-views.cjs");
const { shots, instrument, capture } = require("./daylight-review.cjs");

const fps = 30;
const opening = [
  "abertura",
  [3.812713, 109.956256, 104.278563],
  [-2.2546345, 0.744, -0.383182],
  38,
];
const pose = (name) => shots.find((v) => v[0] === name);
const ease = (t) => t * t * (3 - 2 * t);
const mix = (a, b, t) => a + (b - a) * t;
const between = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
function travel(a, b, t) {
  return [
    b[0],
    between(a[1], b[1], t),
    between(a[2], b[2], t),
    mix(a[3] ?? 48, b[3] ?? 48, t),
  ];
}
function interpolate(keys, t) {
  const i = keys.findIndex(([u]) => u >= t);
  if (i < 0) return keys.at(-1)[1];
  if (i === 0) return keys[0][1];
  const [x, a] = keys[i - 1],
    [y, b] = keys[i];
  return travel(a, b, ease((t - x) / (y - x)));
}
const crane = ["panorama", [34, 42, 21], [-13, 0.55, 16], 44];
const street = ["avenida", [-24.33, 2.35, 34.62], [-26.53, 0.62, 35.14]];
const threshold = ["arena", [14.03, 0.435, -0.68], [14.78, 0.59, -2.4]];
const under = ["arena", [14.72, 0.44, -1.01], [15.62, 0.436, -2.32]];
const grove = pose("arvoredo");
const pavement = pose("arvoredo-sombra");
const route = [
  [0, opening],
  [1.2, opening],
  [4, crane],
  [6.75, pose("avenida")],
  [9.7, street],
  [11.8, pose("Q2-angulo")],
  [14, pose("Q2")],
  [15.2, pose("Q2")],
  [15.201, pose("P5")],
  [18.7, pose("P5-porta")],
  [19.8, pose("P5-porta")],
  [19.801, pose("arena")],
  [22.3, threshold],
  [23.9, under],
  [25.6, pose("arena-interna")],
  [25.601, grove],
  [29.3, pavement],
  [31.5, pavement],
];
function film(seconds) {
  return interpolate(route, seconds);
}
function trajectory(seconds) {
  // Continuous retreat and descent cross both hysteresis thresholds.
  if (seconds <= 31.5) return film(seconds);
  const t = (seconds - 31.5) / 28.5;
  const level = 0.5 - 0.5 * Math.cos(t * 2 * Math.PI);
  const h = Math.pow(121, level) - 1;
  const a = Math.PI * 2 * t;
  const target = pose("Q2")[2];
  const r = 1.61 + h * 0.95;
  return [
    "distancia",
    [target[0] + r * Math.cos(a), 0.37 + h, target[2] + r * Math.sin(a)],
    [target[0], target[1] + h * 0.08, target[2]],
  ];
}
async function measure({ frames, duration }) {
  const { scene, gl } = window.reviewRoot();
  const root = window.reviewRoot();
  const draw = () => new Promise((resolve) => requestAnimationFrame(resolve));

  const control = [];
  let prev = await draw();
  for (let i = 0; i < 60; i++) {
    const now = await draw();
    control.push(now - prev);
    prev = now;
  }
  const summary = (numbers) => {
    const a = [...numbers].sort((a, b) => a - b);
    const pct = (q) => +a[Math.ceil(q * a.length) - 1].toFixed(3);
    return {
      n: a.length,
      p50: pct(0.5),
      p95: pct(0.95),
      p99: pct(0.99),
      peak: pct(1),
      over50: a.filter((v) => v > 50).length,
    };
  };
  let start,
    previous,
    rendered = gl.info.render.frame;
  const elapsed = [],
    submitted = [],
    dpr = new Set(),
    state = {},
    stalls = [];
  const segment = {};
  const probe = window.profileDay(20);
  const stop = root.internal.subscribe(
    {
      current: () => {
        const now = performance.now();
        start ??= now;
        const k = Math.min(
          frames.length - 1,
          Math.floor(((now - start) / duration) * frames.length),
        );
        const [name, position, target, fov = 48] = frames[k];
        window.poseDay = { name, position, target, fov };
        state.pose = name;
        state.time = now - start;
      },
    },
    -0.5,
    scene.__r3f.root,
  );
  const before = scene.onAfterRender;
  let last;
  scene.onAfterRender = function (...args) {
    before.apply(this, args);
    if (args[2] !== root.camera) return;
    const value = performance.now();
    if (last !== undefined) submitted.push(value - last);
    last = value;
  };
  let calls = 0,
    triangles = 0,
    programs = 0,
    textures = 0;
  try {
    while ((state.time ?? 0) < duration) {
      root.invalidate();
      const now = await draw();
      if (gl.info.render.frame === rendered || start === undefined) continue;
      if (previous !== undefined) {
        const dt = now - previous;
        elapsed.push(dt);
        (segment[state.pose] ??= []).push(dt);
        if (dt > 50)
          stalls.push([state.pose, Math.round(state.time), Math.round(dt)]);
      }
      previous = now;
      rendered = gl.info.render.frame;
      dpr.add(gl.getPixelRatio());
      calls = Math.max(calls, gl.info.render.calls);
      triangles = Math.max(triangles, gl.info.render.triangles);
      programs = Math.max(programs, gl.info.programs.length);
      textures = Math.max(textures, gl.info.memory.textures);
    }
  } finally {
    stop();
    scene.onAfterRender = before;
  }
  const gpuTimer = await probe.finish();
  const gpu = probe.frames.map((f) => f.gpu).filter(Number.isFinite);
  // Aggregate after the measured interval. Label each leg by its destination.
  const sectors = {};
  for (const [name, intervals] of Object.entries(segment)) {
    const frames = probe.frames.filter((f) => f.sector === name);
    const samples = frames.map((f) => f.gpu).filter(Number.isFinite);
    sectors[name] = {
      ...summary(intervals),
      cpu: frames.length ? summary(frames.map((f) => f.cpu)) : null,
      gpu: samples.length ? summary(samples) : null,
      shadowFrames: frames.filter((f) => f.shadowCalls > 0).length,
    };
  }
  return {
    submissionMs: summary(probe.frames.map((f) => f.cpu)),
    gpuMs: gpu.length ? summary(gpu) : null,
    shadowFrames: probe.frames.filter((f) => f.shadowCalls > 0).length,
    sampledFrames: probe.frames.length,
    durationMs: state.time,
    control: summary(control),
    present: summary(elapsed),
    submit: submitted.length ? summary(submitted) : null,
    fps: +(
      (elapsed.length * 1000) /
      elapsed.reduce((a, b) => a + b, 0)
    ).toFixed(2),
    sectors,
    stalls,
    dpr: [...dpr],
    calls,
    triangles,
    programs,
    textures,
    gpuTimer,
  };
}
async function record(page, folder) {
  const ff = spawn(
    process.env.FFMPEG || "ffmpeg",
    [
      "-loglevel",
      "error",
      "-y",
      "-f",
      "image2pipe",
      "-framerate",
      String(fps),
      "-vcodec",
      "mjpeg",
      "-i",
      "pipe:0",
      "-an",
      "-vf",
      "pad=ceil(iw/2)*2:ceil(ih/2)*2:0:0",
      "-c:v",
      "libx264",
      "-threads",
      "2",
      "-pix_fmt",
      "yuv420p",
      "-crf",
      "15",
      "-preset",
      "fast",
      "-movflags",
      "+faststart",
      path.join(folder, "percurso.mp4"),
    ],
    { stdio: ["pipe", "ignore", "inherit"] },
  );
  const done = once(ff, "close");
  const count = 60 * fps;
  let previous;
  const transitions = [];
  let captured = 0;
  try {
    for (let i = 0; i < count; i++) {
      const view = trajectory(i / fps);
      const value = await page.evaluate(
        (view) =>
          new Promise((resolve) => {
            window.placeDay(view);
            const root = window.reviewRoot();
            const stop = root.internal.subscribe(
              {
                current: () => {
                  stop();
                  queueMicrotask(() => {
                    const district =
                      root.scene.getObjectByName("residential-Q2");
                    const sun = root.scene.getObjectByName(
                      "CommercialMapAuthoritativeSunLight",
                    );
                    const area = sun.shadow.camera.view;
                    resolve([
                      root.camera.position.toArray(),
                      root.gl.domElement
                        .toDataURL("image/jpeg", 0.97)
                        .split(",")[1],
                      {
                        detail: district.getObjectByName("Q2-detail").visible,
                        casts:
                          district.getObjectByName("Q2-masonry").castShadow,
                        window: area?.enabled ? area.width : 0,
                      },
                    ]);
                  });
                },
              },
              0,
              root.scene.__r3f.root,
            );
          }),
        view,
      );
      assert(
        value[0].every((v, k) => Math.abs(v - view[1][k]) < 0.0001),
        "camera " + i,
      );
      const signature = JSON.stringify(value[2]);
      if (signature !== previous) {
        transitions.push({
          frame: i,
          time: i / fps,
          eye: value[0],
          ...value[2],
        });
        previous = signature;
      }
      if (!ff.stdin.write(Buffer.from(value[1], "base64")))
        await once(ff.stdin, "drain");
      captured++;
      if (i % 150 === 0) console.log("frame", i, count);
    }
  } finally {
    ff.stdin.end();
  }
  assert.equal((await done)[0], 0);
  const retreat = transitions.filter((t) => t.frame > 31.5 * fps);
  assert(
    retreat.filter(
      (t) => t.detail !== transitions[transitions.indexOf(t) - 1].detail,
    ).length >= 2,
  );
  return { captured, fps, transitions };
}
async function run(
  port,
  inventory,
  folder,
  quality = "detail",
  mode = "motion",
) {
  fs.mkdirSync(folder, { recursive: true });
  // A separate stress run after hydration, with a real touch viewport
  // and a slowed renderer thread. The GPU is still the host's GPU.
  const mobile = process.env.MAP_REVIEW_MOBILE === "1";
  if (mobile) assert(mode === "motion" && process.env.ENGINE !== "webkit");
  const r = await setup(port, inventory, {
    rain: false,
    instrument,
    ...(mobile
      ? {
          viewport: { width: 390, height: 844 },
          hasTouch: true,
          isMobile: true,
          deviceScaleFactor: 2,
        }
      : {}),
    prepareTables(t) {
      if (quality !== "ultra-realistic")
        t.commercial_map_user_preferences[0].quality = quality;
    },
  });
  const report = {
    quality,
    mode,
    browser: r.browser.version(),
    engine: r.browser.browserType().name(),
    cpu: mobile ? 3 : 1,
    errors: r.errors,
  };
  const { page } = r;
  try {
    if (quality === "ultra-realistic") await enter(page);
    report.opening = await snapshot(page);
    if (mobile) {
      const cdp = await page.context().newCDPSession(page);
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: report.cpu });
    }
    await page.evaluate((p) => window.placeDay(p), opening);
    await page.waitForTimeout(640);
    if (mode === "motion") {
      const seconds = Number(process.env.SECONDS_QA || 60);
      assert(Number.isFinite(seconds) && seconds >= 1);
      report.viewport = await page.evaluate(() => {
        const { gl } = window.reviewRoot();
        return {
          css: [innerWidth, innerHeight],
          devicePixelRatio,
          drawingBuffer: [gl.domElement.width, gl.domElement.height],
          touch: navigator.maxTouchPoints,
        };
      });
      if (mobile)
        assert(report.viewport.touch && report.viewport.devicePixelRatio === 2);
      const frames = Array.from({ length: 60 * 120 + 1 }, (_, i) =>
        trajectory(i / 120),
      );
      report.motion = await page.evaluate(measure, {
        frames,
        duration: seconds * 1000,
      });
      console.log(quality, report.motion.fps, report.motion.present);
    } else if (mode === "preview") {
      for (let t = 0; t < 31.5; t += 0.6) {
        await page.evaluate((s) => window.placeDay(s), film(t));
        await page.waitForTimeout(190);
        await capture(
          page,
          path.join(
            folder,
            String(Math.round(t * 10)).padStart(3, "0") + ".png",
          ),
        );
      }
    } else if (mode === "movie") report.movie = await record(page, folder);
    else throw Error("Expected motion, preview or movie");
    report.end = await snapshot(page);
    assert.equal(report.end.health.status, "ready");
    assert.deepEqual(report.end.inventory, report.opening.inventory);
    assert.deepEqual(r.fixture.mutations, []);
    assert.deepEqual(r.errors, []);
  } finally {
    fs.writeFileSync(
      path.join(folder, mode + ".json"),
      JSON.stringify(report, null, 2),
    );
    await r.close();
  }
}
if (require.main === module)
  run(...process.argv.slice(2)).catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
module.exports = { film, trajectory };
