// Local QA only. The active R3F renderer owns colour, exposure and all frames.
// Nothing here is imported by the app, including the diagnostic camera override.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { setup, enter, snapshot } = require('./ultra-views.cjs');
const poses = require('./dusk-poses.json');

function instrument() {
  // Keep the native render path, even when holding a camera outside the orbit limits.
  window.place = (shot) => {
    const root = window.reviewRoot();
    if (!window.stopPose) {
      window.stopPose = root.internal.subscribe(
        {
          current: ({ camera, controls }) => {
            const { position, yaw, pitch, fov, target } = window.shot;
            const a = (yaw * Math.PI) / 180,
              b = (pitch * Math.PI) / 180;
            camera.position.fromArray(position);
            if (target) controls.target.fromArray(target);
            else
              controls.target
                .set(Math.sin(a) * Math.cos(b), Math.sin(b), -Math.cos(a) * Math.cos(b))
                .multiplyScalar(5)
                .add(camera.position);
            camera.lookAt(controls.target);
            camera.updateMatrixWorld(true);
            camera.fov = fov;
            camera.zoom = 1;
            camera.clearViewOffset();
            camera.updateProjectionMatrix();
          },
        },
        -0.45,
        root.scene.__r3f.root,
      );
    }
    window.shot = shot;
    root.invalidate(3);
  };

  // Read the actual output immediately after the frame owner (priority 1).
  // An extra sky-only pass for the mask is never used as the main photograph.
  window.readFrame = (layer) =>
    new Promise((resolve) => {
      const root = window.reviewRoot(),
        store = root.scene.__r3f.root;
      const hidden = [];
      const before = root.internal.subscribe(
        {
          current: ({ scene }) => {
            if (layer === 'sky')
              scene.traverseVisible((node) => {
                if (
                  node.geometry &&
                  !['CommercialMapPhysicalSunriseSky', 'CommercialMapWorldSpaceCelestialSun'].includes(
                    node.name,
                  )
                ) {
                  hidden.push(node);
                  node.visible = false;
                }
              });
          },
        },
        0.9,
        store,
      );
      const after = root.internal.subscribe(
        {
          current: ({ gl }) => {
            const uri = gl.domElement.toDataURL();
            for (const object of hidden) object.visible = true;
            before();
            after();
            if (hidden.length) root.invalidate();
            resolve(uri.slice(uri.indexOf(',') + 1));
          },
        },
        2,
        store,
      );
      root.invalidate();
    });

  window.readLight = () => {
    const { gl, camera, scene } = window.reviewRoot(),
      context = gl.getContext();
    // Orbit damping can leave the integer frame's matrix stale between frames.
    // Ray casting must use the very same transform as WebGLRenderer.render.
    camera.updateMatrixWorld(true);
    const sky = scene.getObjectByName('CommercialMapPhysicalSunriseSky');
    const u = sky.material.uniforms;
    const light = scene.getObjectByName('CommercialMapAuthoritativeSunLight');
    const disk = scene.getObjectByName('CommercialMapWorldSpaceCelestialSun');
    const source = light.position.clone().sub(light.target.position).normalize();
    const axis = source.clone().setY(0).normalize();
    const rad = 180 / Math.PI;
    function ray(v) {
      const { x, y, z } = v;
      const dot = v.dot(axis);
      return {
        direction: v.toArray(),
        local: Math.atan2(x, -z) * rad,
        geo: (360 + Math.atan2(-0.49705758 * x + 0.86771756 * z, 0.86771756 * x + 0.49705758 * z) * rad) % 360,
        elevation: Math.asin(y) * rad,
        dotXZ: dot / Math.hypot(x, z),
        facing: Math.max(0, dot) ** 3,
      };
    }
    const vector = (x, y, z) => source.clone().set(x, y, z);
    const through = (x, y) =>
      ray(
        vector(x * 2 - 1, 1 - y * 2, 0.5)
          .unproject(camera)
          .sub(camera.position)
          .normalize(),
      );
    const mark = (x, y, z) => {
      const p = vector(x, y, z).project(camera);
      return [(p.x + 1) / 2, (1 - p.y) / 2];
    };
    const ext = context.getExtension('WEBGL_debug_renderer_info');
    const origin = scene.getObjectByName('administrative-center-entrance:B11');
    const towards = (name) => {
      const point = scene.getObjectByName(name).getWorldPosition(vector(0, 0, 0));
      const start = origin.getWorldPosition(vector(0, 0, 0));
      return { start: start.toArray(), end: point.toArray(), ...ray(point.sub(start).setY(0).normalize()) };
    };
    return {
      world: camera.matrixWorld.toArray(),
      zoom: camera.zoom,
      offset: camera.view,
      aspect: camera.aspect,
      exposure: gl.toneMappingExposure,
      output: gl.outputColorSpace,
      shader: sky.material.name,
      drawingBuffer: context.drawingBufferColorSpace,
      displayP3: matchMedia('(color-gamut: p3)').matches,
      gpu: ext && context.getParameter(ext.UNMASKED_RENDERER_WEBGL),
      source: ray(source),
      propagation: source.clone().negate().toArray(),
      intensity: light.intensity,
      alignment: Math.max(
        source.distanceTo(u.sunPosition.value),
        source.distanceTo(disk.position.clone().sub(sky.position).normalize()),
      ),
      twilight: u.twilight.value.toArray(),
      dusk: u.twilight.value.x * u.twilight.value.y,
      texture: u.cloudFieldMap.value.name,
      density: u.cloudFieldWeight.value,
      field: u.duskField?.value.name,
      weight: u.duskDetail?.value,
      camera: through(0.5, 0.5),
      opening: through(355 / 1152, 860 / 1536),
      B12: towards('sede-fenasoja-reference-reconstruction'),
      C1: towards('centro-eventos-fenasoja-c1'),
      apex: mark(14.57, 1.244, 15.107),
      pole: mark(12.62, 1.816, 16.05),
      events: mark(15.15, 1.87, 7.28),
      lamp: scene.getObjectByName('luminarias-led-noturnas')?.material.emissiveIntensity,
      pools: scene.getObjectByName('pocas-de-luz-noturnas-irradiancia')?.visible,
      signature: scene.getObjectByName('sede-fenasoja-reference-reconstruction')?.userData.b12Asset?.source,
      resources: performance
        .getEntriesByType('resource')
        .filter((x) => /park-(cloud|dusk)/.test(x.name))
        .map((x) => [new URL(x.name).pathname, x.transferSize, x.encodedBodySize]),
    };
  };
}

async function review({ port, inventory, out, mode, quality, appearance, poente }) {
  const ultra = quality === 'ultra-realistic',
    failure = mode === 'photo-fallback';
  const { page, errors, fixture, close, browser } = await setup(port, inventory, {
    viewport: { width: 1152, height: 1605 },
    reducedMotion: 'reduce',
    instrument,
    prepareTables(tables) {
      Object.assign(tables.commercial_map_user_preferences[0], {
        quality: ultra ? 'detail' : quality,
        appearance,
      });
    },
  });
  const result = { mode, quality, appearance, browser: browser.version(), errors, frames: [] };
  const save = () => fs.writeFileSync(path.join(out, 'review.json'), JSON.stringify(result, null, 2) + '\n');
  const clock = page.locator('[data-commercial-map-control="light-clock"]:visible');
  const resized = async ([width, height]) => {
    // Account for the header changing height at the portrait breakpoint.
    const inset = () => page.evaluate(() => innerHeight - window.reviewRoot().gl.domElement.clientHeight);
    const matches = (size) => {
      const c = window.reviewRoot().gl.domElement;
      return c.clientWidth === size[0] && c.clientHeight === size[1];
    };
    for (let attempt = 0; attempt < 2; attempt++) {
      await page.setViewportSize({ width, height: height + (await inset()) });
      try {
        await page.waitForFunction(matches, [width, height], { timeout: 2000 });
        return;
      } catch (error) {
        if (attempt) throw error;
      }
    }
  };
  const capture = async (name, pose, mask = false) => {
    await resized(pose.size);
    await page.evaluate((p) => window.place(p), pose);
    await page.waitForTimeout(540);
    if (ultra)
      await page.waitForFunction(() => window.reviewRoot().gl.domElement.dataset.ultraState === 'active');
    const frame = { name, ...(await snapshot(page)), ...(await page.evaluate(() => window.readLight())) };
    result.frames.push(frame);
    assert.equal(frame.health.status, 'ready');
    assert.equal(frame.health.contextLosses, 0);
    assert.deepEqual(frame.position, pose.position);
    assert.deepEqual(frame.world.slice(12, 15), pose.position);
    if (pose.yaw !== undefined) {
      assert(Math.abs(Math.sin(((frame.camera.local - pose.yaw) * Math.PI) / 360)) < 1e-6);
      assert(Math.abs(frame.camera.elevation - pose.pitch) < 1e-5);
    }
    assert.equal(frame.dusk, 1);
    assert.equal(frame.rain, 0);
    assert(frame.alignment < 1e-5);
    if (frame.weight !== undefined) assert.equal(frame.weight, Number(!failure));
    for (const layer of mask ? ['full', 'sky'] : ['full']) {
      const data = await page.evaluate((k) => window.readFrame(k), layer);
      fs.writeFileSync(
        path.join(out, name + (layer === 'sky' ? '-sky' : '') + '.png'),
        Buffer.from(data, 'base64'),
      );
    }
    console.log(
      name,
      frame.source.local,
      frame.camera.local,
      frame.opening.local,
      frame.weight,
      frame.health.path,
    );
    save();
  };
  try {
    if (failure)
      await page.route('**/park-dusk-*.webp', (r) =>
        r.fulfill({ status: 200, contentType: 'image/webp', body: 'invalid' }),
      );
    result.atOpening = await page.evaluate(() => window.readLight());
    assert.deepEqual(result.atOpening.resources, []);
    if (ultra) await enter(page);
    for (const target of ['dawn', 'day', 'dusk']) {
      await clock.click();
      assert.equal(await clock.getAttribute('data-light'), target);
      await page.waitForFunction((t) => {
        const u = window.reviewRoot().scene.getObjectByName('CommercialMapPhysicalSunriseSky')
          .material.uniforms;
        return u.twilight.value.x === Number(t !== 'day') && u.twilight.value.y === Number(t === 'dusk');
      }, target);
      if (target === 'dawn') result.dawn = await page.evaluate(() => window.readLight());
    }
    if (!failure)
      await page.waitForFunction(() => {
        const u = window.reviewRoot().scene.getObjectByName('CommercialMapPhysicalSunriseSky')
          .material.uniforms;
        return (u.duskDetail ?? u.cloudFieldWeight).value === 1;
      });
    // At A, the parapet immediately behind the lens would hide the reverse shot.
    const roof = { ...poses.A, position: [poses.A.position[0], 2.3, poses.A.position[2]] };
    if (!failure && mode === 'photo') {
      result.channels = await page.evaluate(async () => {
        const t = window.reviewRoot().scene.getObjectByName('CommercialMapPhysicalSunriseSky').material.uniforms
          .duskField?.value;
        if (!t) return null;
        const { width, height } = t.image;
        const ctx = new OffscreenCanvas(width, height).getContext('2d');
        ctx.drawImage(t.image, 0, 0);
        const hash = await crypto.subtle.digest('SHA-256', ctx.getImageData(0, 0, width, height).data);
        return {
          width,
          height,
          colorSpace: t.colorSpace,
          mips: t.generateMipmaps,
          rgba: Array.from(new Uint8Array(hash), (v) => v.toString(16).padStart(2, '0')).join(''),
        };
      });
      if (result.channels) {
        const bytes = await require('sharp')('public/maps/materials/park-dusk-v1.webp')
          .ensureAlpha()
          .raw()
          .toBuffer();
        assert.equal(
          result.channels.rgba,
          require('node:crypto').createHash('sha256').update(bytes).digest('hex'),
        );
        assert.equal(result.channels.colorSpace, '');
        assert(result.channels.mips);
      }
    }
    if (mode === 'panorama') {
      for (const yaw of [0, 45, 90, 135, 180, 225, 270, 315, 359, 360]) {
        await capture('az-' + yaw, { ...roof, yaw, pitch: 14, size: [1280, 720] });
      }
      await capture('zenith', { ...roof, pitch: 89, size: [1280, 720] });
      await capture('wide', { ...poses.A, fov: 75, size: [1280, 720] });
      await capture('tele', { ...poses.A, fov: 29 });
    } else if (mode === 'flight') {
      await require('./dusk-flight.cjs')({ page, poses, out, resized });
    } else {
      for (const [name, p] of Object.entries(poses)) await capture(name, p, true);
      await capture('oposto', { ...roof, yaw: poses.A.yaw - 180 });
      await capture('poente', { position: poente[0], target: poente[1], size: [1366, 768], fov: 38 });
    }
    assert.deepEqual(errors, []);
    assert.deepEqual(fixture.mutations, []);
  } catch (e) {
    result.failure = e.message;
    await page.screenshot({ path: path.join(out, 'failure.png') }).catch(() => {});
    throw e;
  } finally {
    save();
    await close();
  }
}
module.exports = { review };
