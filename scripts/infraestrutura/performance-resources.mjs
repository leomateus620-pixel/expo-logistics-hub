// Two real WebGL renderers, one document and one shared Three.js instance.
// Bundle the tested module in memory. No preview, user session or database.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { build } from "vite";

const { chromium } = createRequire(import.meta.url)(
  process.env.PLAYWRIGHT_MODULE || "playwright",
);
const entry = resolve("src/park-retention.test.js");
const output = await build({
  configFile: false,
  publicDir: false,
  logLevel: "error",
  resolve: { alias: { "@": resolve("src") } },
  plugins: [
    {
      name: "park-retention",
      resolveId: (id) => (id === entry ? id : null),
      load: (id) =>
        id === entry
          ? "import * as THREE from 'three';import {retainCommercialMapResources} from '@/features/commercial-map/utils/sceneShaderWarmup';window.qa={THREE,retainCommercialMapResources}"
          : null,
    },
  ],
  build: {
    write: false,
    lib: { entry, name: "ParkRetention", formats: ["iife"] },
  },
});
const bundle = (Array.isArray(output) ? output[0] : output).output.find(
  (x) => x.type === "chunk" && x.isEntry,
);
assert(bundle);
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage();
  await page.route("**/*", (route) => route.abort());
  await page.addScriptTag({ content: bundle.code });
  const result = await page.evaluate(async () => {
    const { THREE, retainCommercialMapResources: retain } = window.qa;
    const geometry = new THREE.PlaneGeometry(1, 1);
    const image = new THREE.DataTexture(
      new Uint8Array([255, 64, 0, 255]),
      1,
      1,
    );
    image.needsUpdate = true;
    const material = new THREE.MeshBasicMaterial({ map: image });
    const counts = { geometry: 0, material: 0, image: 0, owned: 0 };
    for (const [key, obj] of Object.entries({ geometry, material, image }))
      obj.addEventListener("dispose", () => counts[key]++);
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 5);
    camera.position.z = 1;
    const create = (defer = false) => {
      const gl = new THREE.WebGLRenderer();
      document.body.appendChild(gl.domElement);
      gl.setSize(32, 32);
      const scene = new THREE.Scene();
      const shared = new THREE.Mesh(geometry, material);
      if (!defer) scene.add(shared);
      const render = () => {
        gl.render(scene, camera);
        const context = gl.getContext(),
          pixel = new Uint8Array(4);
        context.readPixels(
          16,
          16,
          1,
          1,
          context.RGBA,
          context.UNSIGNED_BYTE,
          pixel,
        );
        return {
          pixel: [...pixel],
          calls: gl.info.render.calls,
          error: context.getError(),
        };
      };
      let release = retain(gl, scene);
      if (defer) scene.add(shared);
      return {
        render,
        scene,
        gl,
        replay() {
          release();
          release = retain(gl, scene);
        },
        async close() {
          gl.domElement.remove();
          release();
          gl.dispose();
          await Promise.resolve();
        },
      };
    };
    const a = create(),
      b = create(true);
    const owned = new THREE.MeshBasicMaterial();
    owned.addEventListener("dispose", () => counts.owned++);
    const independent = new THREE.Mesh(geometry, owned);
    a.scene.add(independent);
    a.gl.domElement.dispatchEvent(new Event("commercial-map-ready"));
    a.scene.remove(independent);
    owned.dispose();
    const first = b.render();
    a.render();
    a.replay();
    await Promise.resolve();
    await a.close();
    const active = { ...counts },
      second = b.render();
    await b.close();
    const final = { ...counts };
    const c = create();
    const third = c.render();
    await c.close();
    return { first, second, third, active, final, reused: counts };
  });
  assert.equal(result.first.calls, 1);
  assert.equal(result.first.error, 0);
  assert.equal(result.first.pixel[0], 255);
  assert.deepEqual(result.first, result.second);
  assert.deepEqual(result.first, result.third);
  assert.deepEqual(result.active, {
    geometry: 0,
    material: 0,
    image: 0,
    owned: 1,
  });
  assert.deepEqual(result.final, {
    geometry: 1,
    material: 1,
    image: 1,
    owned: 1,
  });
  assert.deepEqual(result.reused, {
    geometry: 2,
    material: 2,
    image: 2,
    owned: 1,
  });
  console.log("PASS WebGL, two renderers and remount", JSON.stringify(result));
} finally {
  await browser.close();
}
