// Local production builds only. Capture the application's own WebGL buffer.
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { setup, enter, snapshot, fronts, views } = require("./ultra-views.cjs");
const shots = [
  ["abertura"],
  ["avenida", [-24, 9, 18], [-22, 0, 31]],
  ["Q1", [-42, 3.8, 25.55], [-40.74, 0.4, 31]],
  ["Q2-angulo", [-25.28, 0.42, 36.3], [-26.68, 0.43, 35.21]],
  ["Q2-coberturas", [-24.1, 2.91, 35.54], [-27.48, 0.54, 35.1]],
  ["Q2", [-25.07, 0.37, 35.27], [-26.68, 0.4, 35.21]],
  ["Q3", [-17.3, 0.34, 26.79], [-17.64, 0.44, 28.84]],
  ["Q4", [-0.12, 0.57, 39.92], [-2.78, 0.55, 39.69]],
  ["Q5", [6.75, 0.35, 27.02], [6.5, 0.47, 29.18]],
  ["P5", [1.05, 0.66, -11.62], [-1.03, 0.84, -12.98]],
  ["P5-porta", [-1.53, 0.51, -11.27], [-1.33, 0.82, -12.78]],
  ["arena", [12.45, 0.43, -0.17], [14.4, 0.6, -2.7]],
  ["trelica", [13.7, 0.36, -0.96], [14.97, 0.62, -4.1]],
  ["arena-interna", [14.76, 0.443, -1.62], [15.95, 0.38, -2.25]],
  ["arvoredo", [-13.42, 0.36, 12.02], [-15, 0.51, 6.1]],
  ["arvoredo-sombra", [-14.23, 0.4, 11.9], [-17.2, 0.33, 9.93]],
  ["P14", [-12.64, 0.51, 22.13], [-15.15, 0.84, 21.55]],
  ["P7", [-25.91, 0.57, -9.86], [-26.38, 1.04, -13.1]],
  ["P7-oeste", [-29.6, 0.45, -12.12], [-26.5, 0.64, -13.6]],
  ["costeiros", [-49, 0.53, -3.12], [-52.18, 0.68, -0.54]],
  ["pecuaria", [-17.54, 0.62, -8.81], [-14, 0.85, -13]],
  ["mirante", [12.72, 0.52, -6.33], [14.95, 0.81, -7.64]],
  ["alameda", [13.2, 0.35, -2.5], [11, 0.65, 0.28]],
  ["arvoredo-oeste", [-15.44, 0.38, 11.25], [-18.33, 0.63, 7.63]],
  ["alemanha", [31.89, 0.39, 38.92], [28.52, 0.6, 38.93]],
  ["italia-escada", [36.77, 0.49, 33.3], [39.78, 0.69, 31.63]],
  ["polonia", [32.66, 0.4, 32.52], [29.15, 0.67, 31.6]],
  ["italia", [36.77, 0.49, 31.62], [39.78, 0.69, 31.63]],
  ["afro", [36.47, 0.45, 37.54], [39.9, 0.66, 39.03]],
  ["praca", [34.5, 8, 45], [34.5, 0, 35]],
  ["arco", [22.9, 1.2, -1.1], [38, 2, -3.6]],
  ["RBS", [19.75, 7, 23.6], [21, 0.4, 33.72]],
  ["C1", [11.56, 0.42, 8.63], [14.7, 0.76, 7.25]],
  ...fronts.filter(
    ([n]) =>
      n.startsWith("C-frente-") ||
      ["C-corredor-b11", "D-copas", "C-janelas-b3"].includes(n),
  ),
  ...views.filter(([n]) => ["C-casa", "D-rural", "E-buenos-aires"].includes(n)),
];
function instrument() {
  // Queries are asynchronous. Do not block frame presentation with a
  // readback, and never mix elapsed queries from two profiler owners.
  window.profileDay = (period, forceShadows = false) => {
    const root = window.reviewRoot(),
      { gl, scene } = root;
    const ctx = gl.getContext();
    const ext = ctx.getExtension("EXT_disjoint_timer_query_webgl2");
    const pending = [],
      frames = [];
    const map = gl.shadowMap;
    const original = map.render;
    let active,
      disjoint = false,
      skipped = 0;
    map.render = function (...args) {
      const { calls, triangles } = gl.info.render;
      const result = original.apply(this, args);
      if (active) {
        active.shadowCalls += gl.info.render.calls - calls;
        active.shadowTriangles += gl.info.render.triangles - triangles;
      }
      return result;
    };
    function flush() {
      if (!ext) return;
      disjoint ||= ctx.getParameter(ext.GPU_DISJOINT_EXT);
      while (
        pending.length &&
        ctx.getQueryParameter(pending[0].query, ctx.QUERY_RESULT_AVAILABLE)
      ) {
        const { frame, query } = pending.shift();
        frame.gpu = ctx.getQueryParameter(query, ctx.QUERY_RESULT) / 1e6;
        ctx.deleteQuery(query);
      }
    }
    const stop = root.internal.subscribe(
      {
        current: () => {
          if (forceShadows && frames.length % 4 === 0) map.needsUpdate = true;
          const frame = { shadowCalls: 0, shadowTriangles: 0 };
          let query;
          if (ext && frames.length % period === 0) {
            flush();
            if (!ctx.getQuery(ext.TIME_ELAPSED_EXT, ctx.CURRENT_QUERY)) {
              query = ctx.createQuery();
              ctx.beginQuery(ext.TIME_ELAPSED_EXT, query);
            } else skipped++;
          }
          active = frame;
          const start = performance.now();
          queueMicrotask(() => {
            frame.cpu = performance.now() - start;
            frame.sector = window.poseDay?.name;
            frame.calls = gl.info.render.calls;
            frame.triangles = gl.info.render.triangles;
            if (query) {
              ctx.endQuery(ext.TIME_ELAPSED_EXT);
              pending.push({ query, frame });
            }
            frames.push(frame);
            active = null;
          });
        },
      },
      -1.5,
      scene.__r3f.root,
    );
    return {
      frames,
      async finish() {
        stop();
        map.render = original;
        for (let i = 0; pending.length && i < 30; i++) {
          await new Promise((resolve) => requestAnimationFrame(resolve));
          flush();
        }
        for (const { query } of pending) ctx.deleteQuery(query);
        if (disjoint) for (const frame of frames) delete frame.gpu;
        return {
          supported: !!ext,
          disjoint,
          skipped,
          timedOut: pending.length,
        };
      },
    };
  };
  window.costDay = async () => {
    const root = window.reviewRoot(),
      probe = window.profileDay(1, true);
    while (probe.frames.length < 16) {
      root.invalidate();
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
    const timer = await probe.finish();
    return { timer, frames: probe.frames };
  };
  window.placeDay = ([name, position, target, fov = 48]) => {
    const root = window.reviewRoot();
    window.poseDay = { position, target, fov };
    if (position && !window.holdDay)
      window.holdDay = root.internal.subscribe(
        {
          current: ({ camera, controls }) => {
            const p = window.poseDay;
            camera.position.fromArray(p.position);
            controls.target.fromArray(p.target);
            camera.lookAt(controls.target);
            camera.updateMatrixWorld(true);
            camera.fov = p.fov;
            camera.zoom = 1;
            camera.clearViewOffset();
            camera.updateProjectionMatrix();
          },
        },
        -0.45,
        root.scene.__r3f.root,
      );
    root.invalidate(4);
  };
  // Opt-in controls for validation. Never install them in the application.
  window.studyDay = (study) => {
    const root = window.reviewRoot(),
      scene = root.scene;
    const saved = new Map();
    let grey;
    const previous = scene.onBeforeRender;
    if (study === "diffuse") {
      scene.onBeforeRender = function (...args) {
        previous.apply(this, args);
        scene.traverseVisible((node) => {
          if (
            !(node.isDirectionalLight || node.isHemisphereLight) ||
            !node.intensity
          )
            return;
          if (!saved.has(node)) saved.set(node, node.intensity);
          node.intensity =
            saved.get(node) * (node.isDirectionalLight ? 0.12 : 2.2);
        });
      };
    } else if (study === "neutral") {
      let ctor;
      scene.traverse((node) => {
        if (
          node.material?.isMeshStandardMaterial &&
          !node.material.isMeshPhysicalMaterial
        )
          ctor = node.material.constructor;
      });
      grey = new ctor({ roughness: 0.8, metalness: 0 });
      grey.customProgramCacheKey = () => "diagnostic-neutral-v1";
      grey.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          "#include <color_fragment>",
          "diffuseColor.rgb = vec3(.49);",
        );
      };
      scene.traverse((node) => {
        if (
          !node.isMesh ||
          !node.material?.isMeshStandardMaterial ||
          node.material.alphaTest ||
          node.material.transparent
        )
          return;
        saved.set(node, node.material);
        node.material = grey;
      });
    }
    root.invalidate(3);
    window.restoreDay = () => {
      scene.onBeforeRender = previous;
      for (const [node, original] of saved) {
        if (node.isLight) node.intensity = original;
        else node.material = original;
      }
      root.invalidate(3);
      grey?.dispose();
      saved.clear();
    };
  };
  window.measureDay = () => {
    const { gl, scene } = window.reviewRoot();
    const light = scene.getObjectByName("CommercialMapAuthoritativeSunLight");
    const dir = light.position.clone().sub(light.target.position).normalize();
    const sky = scene.getObjectByName("CommercialMapPhysicalSunriseSky")
      .material.uniforms;
    const lights = [];
    // Approximation for material textures referenced by the scene. It excludes
    // transient render targets, buffer storage and the driver's bookkeeping.
    const seen = new Set();
    let materialBytes = 0;
    function track(t) {
      if (!t?.isTexture || seen.has(t.uuid) || t.isRenderTargetTexture) return;
      seen.add(t.uuid);
      const img = t.isCubeTexture ? t.image[0] : t.image;
      if (!img?.width || !img.height) return;
      const faces = t.isCubeTexture ? 6 : 1;
      if (t.isCompressedTexture && t.mipmaps?.length) {
        materialBytes +=
          t.mipmaps.reduce((s, l) => s + (l.data?.byteLength || 0), 0) * faces;
        return;
      }
      const count =
        t.format === 1028
          ? 1
          : t.format === 1030
            ? 2
            : t.format === 1022
              ? 3
              : 4;
      const bytes = t.type === 1015 ? 4 : t.type === 1016 ? 2 : 1;
      materialBytes +=
        img.width *
        img.height *
        (img.depth || 1) *
        faces *
        count *
        bytes *
        (t.generateMipmaps ? 4 / 3 : 1);
    }
    scene.traverse((node) => {
      if (!node.material) return;
      for (const m of Array.isArray(node.material)
        ? node.material
        : [node.material]) {
        for (const source of Object.values(m))
          if (source?.isTexture) track(source);
        if (m.uniforms)
          for (const u of Object.values(m.uniforms)) track(u.value);
      }
    });
    scene.traverseVisible((o) => {
      if (o.isLight && o.intensity)
        lights.push([
          o.type,
          o.color.getHexString(),
          o.intensity,
          o.groundColor?.getHexString(),
        ]);
    });
    return {
      headquarters: scene.getObjectByName(
        "sede-fenasoja-reference-reconstruction",
      )?.userData.b12Asset,
      materialBytes: Math.round(materialBytes),
      materialTextures: seen.size,
      lights,
      sun: dir.toArray(),
      shadowTarget: light.target.position.toArray(),
      altitude: (Math.asin(dir.y) * 180) / Math.PI,
      sky: sky.sunPosition?.value?.toArray(),
      exposure: gl.toneMappingExposure,
      output: gl.outputColorSpace,
      environment: scene.environmentIntensity,
      shadowWindow: light.shadow.camera.view,
      shadow: [
        gl.shadowMap.enabled,
        light.castShadow,
        light.shadow.mapSize.x,
        light.shadow.normalBias,
      ],
      requests: performance
        .getEntriesByType("resource")
        .filter((e) => /\.gl(b|tf)|ultra-realistic/.test(e.name))
        .map((e) => new URL(e.name).pathname),
      bytes: performance
        .getEntriesByType("resource")
        .reduce((sum, e) => sum + e.transferSize, 0),
    };
  };
}
async function capture(page, file) {
  const png = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const root = window.reviewRoot();
        const stop = root.internal.subscribe(
          {
            current: () => {
              stop();
              queueMicrotask(() =>
                resolve(root.gl.domElement.toDataURL().split(",")[1]),
              );
            },
          },
          0,
          root.scene.__r3f.root,
        );
        root.invalidate();
      }),
  );
  fs.writeFileSync(file, Buffer.from(png, "base64"));
}
// Optional full-image projections from daylight-fit.py. Resize the browser
// around the actual canvas so no crop or stretch can mask a discrepancy.
async function fitBuffer(page, width, height) {
  for (let i = 0; i < 4; i++) {
    const { viewport, buffer, dpr } = await snapshot(page);
    if (buffer[0] === width && buffer[1] === height) return;
    await page.setViewportSize({
      width: viewport[0] + Math.round((width - buffer[0]) / dpr),
      height: viewport[1] + Math.round((height - buffer[1]) / dpr),
    });
    await page.waitForTimeout(750);
  }
  assert.deepEqual((await snapshot(page)).buffer, [width, height]);
}

async function review(port, inventory, dir, quality = "detail") {
  fs.mkdirSync(dir, { recursive: true });
  const r = await setup(port, inventory, {
    rain: false,
    instrument,
    prepareTables(t) {
      if (quality !== "ultra-realistic")
        t.commercial_map_user_preferences[0].quality = quality;
    },
  });
  const { page } = r;
  try {
    if (quality === "ultra-realistic") await enter(page);
    const result = {};
    const extra = process.env.SITES
      ? JSON.parse(fs.readFileSync(process.env.SITES, "utf8"))
      : [];
    const sequence = [...shots, ...extra];
    const study = process.env.STUDY;
    for (const shot of sequence) {
      if (process.env.POSES && !new RegExp(process.env.POSES).test(shot[0]))
        continue;
      if (shot.length === 6) await fitBuffer(page, shot[4], shot[5]);
      await page.evaluate((s) => window.placeDay(s), shot);
      await page.waitForTimeout(620);
      if (shot[0] === "C-casa") {
        await page.waitForFunction(
          () =>
            window
              .reviewRoot()
              .scene.getObjectByName("sede-fenasoja-reference-reconstruction")
              ?.userData.b12Asset?.status !== "loading",
          null,
          { timeout: 25000 },
        );
        await page.waitForTimeout(900);
      }
      if (study) {
        await page.evaluate((mode) => window.studyDay(mode), study);
        await page.waitForTimeout(250);
      }
      const snap = await snapshot(page);
      assert.equal(snap.health.status, "ready");
      if (shot.length === 6) {
        assert.deepEqual(snap.buffer, shot.slice(4));
        assert.equal(snap.fov, shot[3]);
      }
      if (shot[1])
        assert(
          shot[1].every((v, i) => Math.abs(v - snap.position[i]) < 0.0001),
          shot[0] + " camera",
        );
      result[shot[0]] = {
        ...snap,
        ...(await page.evaluate(() => window.measureDay())),
      };
      assert(/^[A-Za-z0-9_-]+$/.test(shot[0]));
      await capture(page, path.join(dir, shot[0] + ".png"));
      if (process.env.COST === "1")
        result[shot[0]].cost = await page.evaluate(() => window.costDay());
      if (study) await page.evaluate(() => window.restoreDay());
    }
    fs.writeFileSync(
      path.join(dir, "poses.json"),
      JSON.stringify(result, null, 2),
    );
    assert.deepEqual(r.errors, []);
  } finally {
    await r.close();
  }
}
module.exports = { shots, instrument, capture };
if (require.main === module)
  review(...process.argv.slice(2)).catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
