// Optical check of the real sun vector. The isolated test platform and pole
// never enter the product scene, the camera controller or the visual assets.
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { setup } = require("./ultra-views.cjs");
const { shots, instrument } = require("./daylight-review.cjs");

function measure({ elevation, azimuth }) {
  const { gl, scene, camera } = window.reviewRoot();
  const slab = scene.getObjectByName("lajes-passeio-patio-mirante");
  const sun = scene.getObjectByName("CommercialMapAuthoritativeSunLight");
  const xyz = sun
    .getWorldPosition(sun.position.clone())
    .sub(sun.target.getWorldPosition(sun.position.clone()))
    .normalize();
  const deg = Math.PI / 180;
  const origin = !elevation;
  if (origin) {
    elevation = Math.asin(xyz.y) / deg;
    azimuth = Math.atan2(xyz.x, -xyz.z) / deg;
  } else {
    const c = Math.cos(elevation * deg);
    xyz.set(
      c * Math.sin(azimuth * deg),
      Math.sin(elevation * deg),
      -c * Math.cos(azimuth * deg),
    );
  }
  const study = new scene.constructor();
  const light = sun.clone(false);
  light.target.position.set(0, 0, 0);
  light.position.copy(xyz).multiplyScalar(6);
  const shadow = light.shadow;
  shadow.camera.clearViewOffset();
  Object.assign(shadow.camera, {
    left: -1.35,
    right: 1.35,
    top: 1.35,
    bottom: -1.35,
    near: 0.1,
    far: 12,
  });
  shadow.camera.updateProjectionMatrix();
  light.castShadow = true;
  const material = slab.material.clone();
  const instance = (x, y, z, center) => {
    const object = new slab.constructor(slab.geometry, material, 1);
    object.setMatrixAt(
      0,
      object.matrix.clone().makeScale(x, y, z).setPosition(0, center, 0),
    );
    object.instanceMatrix.needsUpdate = true;
    return object;
  };
  const metre = 0.15,
    height = 3,
    gauge = 0.12;
  const floor = instance(3.4, 0.02, 3.4, -0.01),
    pole = instance(
      metre * gauge,
      metre * height,
      metre * gauge,
      (metre * height) / 2,
    );
  floor.receiveShadow = true;
  study.add(floor, pole, light, light.target);
  const eye = camera.clone(false);
  const canvas = document.createElement("canvas");
  const width = (canvas.width = gl.domElement.width);
  const pixels = (canvas.height = gl.domElement.height);
  const mid = 0.348,
    distance = 1.75;
  eye.up.set(0, 0, -1);
  eye.position.set(0, distance, mid);
  eye.lookAt(0, 0, mid);
  eye.clearViewOffset();
  Object.assign(eye, {
    near: 0.01,
    far: 20,
    fov: 48,
    zoom: 1,
    aspect: width / pixels,
  });
  eye.updateProjectionMatrix();
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const target = gl.getRenderTarget();
  const frame = (cast) => {
    pole.castShadow = cast;
    shadow.needsUpdate = true;
    gl.shadowMap.needsUpdate = true;
    gl.render(study, eye);
    ctx.drawImage(gl.domElement, 0, 0);
    return ctx.getImageData(0, 0, width, pixels).data;
  };
  try {
    gl.setRenderTarget(null);
    const plain = frame(false),
      withShadow = frame(true);
    const px = (2 * distance * Math.tan((eye.fov * deg) / 2)) / pixels;
    const street = xyz.clone().setY(0).normalize().negate();
    const equivalent = (height * Math.hypot(xyz.x, xyz.z)) / xyz.y;
    const half = gauge * (Math.abs(street.x) + Math.abs(street.z)) * 0.5;
    let peak = 0,
      far = 0,
      massX = 0,
      massZ = 0,
      hits = 0;
    for (let i = 1; i < plain.length; i += 4)
      peak = Math.max(peak, plain[i] - withShadow[i]);
    // Cast toggles, geometry and material fixed. Remove the projected
    // half-width of the square pole at the far edge of the binary mask.
    for (let i = 0; i < plain.length; i += 4) {
      if (plain[i + 1] - withShadow[i + 1] <= peak * 0.5) continue;
      const x = ((((i / 4) % width) + 0.5 - width / 2) * px) / metre;
      const z =
        ((Math.floor(i / 4 / width) + 0.5 - pixels / 2) * px + mid) / metre;
      massX += x;
      massZ += z;
      hits++;
      far = Math.max(far, x * street.x + z * street.z);
    }
    const direction = Math.atan2(-massX, massZ) / deg;
    const error = Math.abs(((direction - azimuth + 540) % 360) - 180);
    return {
      origin,
      elevation,
      azimuth,
      equivalent,
      measured: far - half,
      pixelM: px / metre,
      hits,
      error,
      peak,
      shadowSize: shadow.mapSize.x,
      png: canvas.toDataURL().split(",")[1],
    };
  } finally {
    gl.setRenderTarget(target);
    gl.shadowMap.needsUpdate = true;
    shadow.dispose();
    pole.dispose();
    floor.dispose();
    material.dispose();
    window.reviewRoot().invalidate();
  }
}

async function run(port, fixture, folder, build) {
  assert(["base", "candidate"].includes(build));
  fs.mkdirSync(folder, { recursive: true });
  const r = await setup(port, fixture, { rain: false, instrument });
  try {
    const { page } = r;
    await page.evaluate(
      (shot) => window.placeDay(shot),
      shots.find(([name]) => name === "arena-interna"),
    );
    await page.waitForTimeout(850);
    const samples =
      build === "base"
        ? [{}]
        : [
            {},
            { elevation: 50, azimuth: 0 },
            { elevation: 60, azimuth: 34 },
            { elevation: 50, azimuth: -146 },
          ];
    const rows = [];
    for (const settings of samples) {
      const { png, ...sample } = await page.evaluate(measure, settings);
      const file =
        build +
        "-" +
        (sample.origin ? "dia" : sample.elevation + "-" + sample.azimuth);
      fs.writeFileSync(
        path.join(folder, file + ".png"),
        Buffer.from(png, "base64"),
      );
      console.log(file, sample);
      if (sample.origin)
        assert(Math.abs(sample.elevation - (build === "base" ? 24 : 50)) < 0.1);
      assert(
        sample.hits > 150 &&
          sample.error < 2 &&
          Math.abs(sample.measured - sample.equivalent) < 0.1,
      );
      rows.push(
        [
          file,
          ...Object.values(sample).map((v) =>
            typeof v === "number" ? Number(v.toFixed(5)) : v,
          ),
        ].join(","),
      );
    }
    fs.writeFileSync(
      path.join(folder, build + ".csv"),
      "take,actualSun,elevation,azimuth,theoryM,rasterM,pixelM,pixels,directionErrorDeg,peakDeltaG,shadowSize\n" +
        rows.join("\n") +
        "\n",
    );
    assert.deepEqual(r.errors, []);
  } finally {
    await r.close();
  }
}
run(...process.argv.slice(2)).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
