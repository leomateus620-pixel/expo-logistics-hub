const assert = require('node:assert/strict');
const path = require('node:path');
const { build } = require('esbuild');
const { launch } = require('./browser-common.cjs');

// Exercise the production shader against a parcel and an opaque building in
// WebGL. Reading the framebuffer catches a sprite culled by depth even when
// its Three.js visible flag and projected size are both correct.
function renderCases(three, groundSprite, lotSurfaceDepthBias) {
  const renderer = new three.WebGLRenderer({ antialias: true });
  renderer.setSize(innerWidth, innerHeight);
  const context = renderer.getContext();
  const scene = new three.Scene();
  const camera = new three.PerspectiveCamera(38, innerWidth / innerHeight, .1, 720);
  const parcel = new three.Mesh(new three.PlaneGeometry(90, 90), new three.MeshBasicMaterial({
    color: 0x739455, ...lotSurfaceDepthBias,
  }));
  parcel.rotation.x = -Math.PI / 2;
  const ink = groundSprite(new three.SpriteMaterial({ color: 0xff00ff, transparent: true, depthWrite: false }));
  const marker = new three.Sprite(ink);
  marker.position.y = .095;
  const building = new three.Mesh(new three.BoxGeometry(15, 3, 15), new three.MeshBasicMaterial({ color: 0x555555 }));
  building.position.y = 1.5;
  scene.add(parcel, marker, building);
  const buffer = new Uint8Array(64 * 64 * 4);
  function countInk() {
    renderer.render(scene, camera);
    context.readPixels(Math.floor(innerWidth / 2) - 32, Math.floor(innerHeight / 2) - 32, 64, 64,
      context.RGBA, context.UNSIGNED_BYTE, buffer);
    let count = 0;
    for (let i = 0; i < buffer.length; i += 4) {
      if (buffer[i] > 180 && buffer[i + 1] < 80 && buffer[i + 2] > 180) count++;
    }
    return count;
  }
  const rows = [];
  for (const distance of [24, 55, 100]) {
    for (const tilt of [.13, .88]) {
      camera.near = distance / 240;
      camera.position.set(0, Math.cos(tilt) * distance, Math.sin(tilt) * distance);
      camera.lookAt(marker.position);
      camera.updateProjectionMatrix();
      marker.scale.setScalar(20 * 2 * distance / (camera.projectionMatrix.elements[5] * innerHeight));
      building.visible = false;
      const visible = countInk();
      ink.depthTest = false;
      const reference = countInk();
      ink.depthTest = true;
      const offset = ink.polygonOffset;
      ink.polygonOffset = false;
      const uncorrected = countInk();
      ink.polygonOffset = offset;
      building.visible = true;
      rows.push({ distance, tilt, visible, reference, uncorrected, behindBuilding: countInk() });
    }
  }
  ink.dispose();
  parcel.geometry.dispose();
  parcel.material.dispose();
  building.geometry.dispose();
  building.material.dispose();
  renderer.dispose();
  return rows;
}

(async () => {
  const bundle = await build({
    stdin: {
      resolveDir: path.resolve(__dirname, '../..'),
      contents: `import * as three from 'three';
        import { groundSprite, lotSurfaceDepthBias } from './src/features/commercial-map/components/canvas/groundMarkerProjection';
        window.checkCessionDepth = () => (${renderCases.toString()})(three, groundSprite, lotSurfaceDepthBias);`,
    },
    format: 'iife', bundle: true, write: false, logLevel: 'silent',
  });
  const browser = await launch();
  try {
    for (const viewport of [{ width: 1280, height: 691 }, { width: 390, height: 743 }]) {
      const page = await browser.newPage({ viewport });
      await page.addScriptTag({ content: bundle.outputFiles[0].text });
      const rows = await page.evaluate(() => window.checkCessionDepth());
      for (const row of rows) {
        assert(row.reference > 300, JSON.stringify(row));
        assert.equal(row.visible, row.reference, JSON.stringify(row));
        assert.equal(row.behindBuilding, 0, JSON.stringify(row));
      }
      assert(rows.some(row => row.uncorrected < row.reference / 2), 'The control must reproduce the clipping');
      console.log(viewport.width, rows);
      await page.close();
    }
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
