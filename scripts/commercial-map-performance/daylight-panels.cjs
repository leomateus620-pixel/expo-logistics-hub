// Optical controls only. Reuse live materials in the same renderer, with
// two known panel widths and no competing illumination from the rest of the city.
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { setup } = require("./ultra-views.cjs");
const { shots, instrument } = require("./daylight-review.cjs");

function panel({ finish, width, degrees, distance, metre }) {
  const { gl, scene, camera } = window.reviewRoot();
  const floor = finish === "piso";
  const slab = scene.getObjectByName("lajes-passeio-patio-mirante");
  const source = floor
    ? slab
    : scene
        .getObjectByName("architecture-2026:B8")
        .getObjectByName(
          "pavilion-finish:" + (finish === "tijolo" ? "brick" : "cladding"),
        );
  if (!source?.material || !slab?.isInstancedMesh)
    throw new Error("Missing the real " + finish + " material or slab");
  const study = new scene.constructor();
  study.environment = scene.environment;
  study.environmentIntensity = scene.environmentIntensity;
  study.environmentRotation.copy(scene.environmentRotation);
  scene.traverseVisible((node) => {
    if (
      !node.isDirectionalLight &&
      !node.isHemisphereLight &&
      !node.isAmbientLight
    )
      return;
    const light = node.clone(false);
    node.getWorldPosition(light.position);
    light.castShadow = false;
    if (node.target) {
      node.target.getWorldPosition(light.target.position);
      study.add(light.target);
    }
    study.add(light);
  });
  const surface = new slab.constructor(slab.geometry, source.material, 1);
  const scale = floor
    ? [width * metre, 0.02, 13 * metre]
    : [width * metre, 6 * metre, 0.02];
  const matrix = surface.matrix.clone().makeScale(...scale);
  if (floor) matrix.setPosition(0, -0.01, 0);
  else matrix.setPosition(0, 0, -0.01);
  surface.setMatrixAt(0, matrix);
  surface.instanceMatrix.needsUpdate = true;
  study.add(surface);
  const eye = camera.clone(false);
  const angle = (degrees * Math.PI) / 180;
  eye.near = 0.01;
  eye.far = 20;
  eye.fov = 48;
  eye.zoom = 1;
  eye.clearViewOffset();
  eye.aspect = gl.domElement.width / gl.domElement.height;
  if (floor) {
    eye.up.set(0, 0, -1);
    eye.position.set(0, distance * Math.cos(angle), distance * Math.sin(angle));
  } else {
    eye.up.set(0, 1, 0);
    eye.position.set(0, distance * Math.sin(angle), distance * Math.cos(angle));
  }
  eye.lookAt(0, 0, 0);
  eye.updateProjectionMatrix();
  const target = gl.getRenderTarget();
  try {
    gl.setRenderTarget(null);
    gl.render(study, eye);
    return {
      png: gl.domElement.toDataURL().split(",")[1],
      map: source.material.map?.name,
      position: eye.position.toArray(),
      quaternion: eye.quaternion.toArray(),
      fov: eye.fov,
      buffer: [gl.domElement.width, gl.domElement.height],
      target: [0, 0, 0],
      across: [metre, 0, 0],
      down: floor ? [0, 0, metre] : [0, -metre, 0],
    };
  } finally {
    gl.setRenderTarget(target);
    surface.dispose();
    window.reviewRoot().invalidate();
  }
}

async function run(port, inventory, out) {
  fs.mkdirSync(out, { recursive: true });
  const { page, errors, close } = await setup(port, inventory, {
    rain: false,
    instrument,
  });
  const result = {};
  try {
    for (const finish of ["tijolo", "chapa", "piso"]) {
      const floor = finish === "piso";
      await page.evaluate(
        (shot) => window.placeDay(shot),
        shots.find(([name]) => name === (floor ? "arena-interna" : "P5-porta")),
      );
      await page.waitForTimeout(900);
      for (const width of floor ? [10, 18] : [5.33, 11.75])
        for (const degrees of [0, 30]) {
          const params = {
            finish,
            width,
            degrees,
            distance: floor ? 1.04 : 0.56,
            metre: 0.15,
          };
          const { png, ...projection } = await page.evaluate(panel, params);
          const name = [finish, width, degrees].join("-");
          if (!floor)
            assert.match(projection.map, /^pavilion-2026-shared-(brick|zinc)$/);
          result[name] = { ...params, ...projection };
          fs.writeFileSync(
            path.join(out, name + ".png"),
            Buffer.from(png, "base64"),
          );
        }
    }
    assert.deepEqual(errors, []);
    fs.writeFileSync(
      path.join(out, "panels.json"),
      JSON.stringify(result, null, 2),
    );
  } finally {
    await close();
  }
}
if (require.main === module)
  run(...process.argv.slice(2)).catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
