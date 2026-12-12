// Debug renders keep actual Three resources, models, lighting and UV hooks.
// Override only the output, draw synchronously, then restore the live shader.
const fs = require('node:fs');
module.exports = async function passes(page, name, out) {
  const variants =
    name === 'torre'
      ? ['gradient', 'physical', 'balanced']
      : ['baseColor', 'normal', 'roughness', 'uv', 'depth', 'shadow'];
  if (process.env.PARK_OVERDRAW_ONLY === '1') variants.length = 0;
  if (name === 'brasilia' && variants.length) {
    const tiles = await page.evaluate(() => {
      const found = {};
      root().scene.traverseVisible((o) => {
        for (const m of [o.material].flat()) {
          for (const item of [m?.map, m?.bumpMap]) {
            const key = item?.name;
            if (
              !key ||
              found[key] ||
              !/^(park-natural-(asphalt|metal|grass|woodland)|pavilion-2026-shared-(paint|brick|zinc|siding)|internal-irregular-small-leaf-spray)$/.test(
                key,
              )
            )
              continue;
            const canvas = document.createElement('canvas');
            canvas.width = item.image.width;
            canvas.height = item.image.height;
            const ctx = canvas.getContext('2d');
            if (item.image.data) {
              if (item.image.data.length !== canvas.width * canvas.height * 4) continue;
              ctx.putImageData(
                new ImageData(new Uint8ClampedArray(item.image.data), canvas.width, canvas.height),
                0,
                0,
              );
            } else ctx.drawImage(item.image, 0, 0);
            found[key] = canvas.toDataURL();
          }
        }
      });
      return found;
    });
    for (const [key, data] of Object.entries(tiles))
      fs.writeFileSync(out + '/tile-' + key + '.png', Buffer.from(data.split(',')[1], 'base64'));
  }
  if (name === 'rural') {
    if (variants.length) variants.push('curved');
    // Potential overdraw before depth rejection. Keep the actual instancing,
    // face culling, projection and rasterization. Draw one red unit per card
    // fragment, including texels which the alpha test will discard.
    const stats = await page.evaluate(() => {
      const { gl, scene, camera } = root(),
        ctx = gl.getContext();
      const hidden = [],
        copies = new Map(),
        background = scene.background;
      const clear = gl.getClearColor({ copy: (color) => color.clone() }),
        alpha = gl.getClearAlpha();

      try {
        scene.traverseVisible((o) => {
          if (!o.material) return;
          if (o.material.name !== 'internal-small-leaf-diffuse') {
            hidden.push(o);
            return;
          }
          const m = o.material.clone();
          copies.set(o, o.material);
          o.material = m;
          m.transparent = true;
          m.blending = 2;
          m.depthWrite = false;
          m.depthTest = false;
          m.onBeforeCompile = (shader) => {
            shader.fragmentShader = 'void main(){gl_FragColor=vec4(1.0/255.0,0.,0.,1.);}';
          };
        });
        hidden.forEach((o) => (o.visible = false));
        scene.background = null;
        gl.setClearColor(0, 1);
        gl.render(scene, camera);
        const width = ctx.drawingBufferWidth,
          height = ctx.drawingBufferHeight;
        const pixels = new Uint8Array(width * height * 4);
        ctx.readPixels(0, 0, width, height, ctx.RGBA, ctx.UNSIGNED_BYTE, pixels);
        let covered = 0,
          multiple = 0,
          fragments = 0,
          maximum = 0;
        for (let i = 0; i < pixels.length; i += 4) {
          if (pixels[i] > 0) covered++;
          if (pixels[i] > 1) multiple++;
          maximum = Math.max(pixels[i], maximum);
          fragments += pixels[i];
        }
        return { width, height, covered, multiple, fragments, maximum, meshes: copies.size };
      } finally {
        hidden.forEach((o) => (o.visible = true));
        for (const [o, m] of copies) {
          o.material.dispose();
          o.material = m;
        }
        scene.background = background;
        gl.setClearColor(clear, alpha);
        gl.render(scene, camera);
      }
    });
    fs.writeFileSync(out + '/overdraw.json', JSON.stringify(stats, null, 2));
  }
  if (name === 'fachada') variants.push('noGrain', 'noNormal', 'noRoughness');
  for (const pass of variants) {
    const png = await page.evaluate((pass) => {
      const { gl, scene, camera } = root();
      const restore = new Map();
      const sky = scene.getObjectByName('CommercialMapPhysicalSunriseSky').material;
      const original = sky.fragmentShader;
      if (['gradient', 'physical', 'balanced'].includes(pass)) {
        sky.fragmentShader = original
          .replace('0.92 - 0.26 * skyRelief', { gradient: '1.0', physical: '0.0', balanced: '0.50' }[pass])
          .replace('0.68 * skyRelief', '0.0 * skyRelief')
          .replace('cloudColor, cloudDensity)', 'cloudColor, 0.0)');
        sky.needsUpdate = true;
      } else
        scene.traverseVisible((obj) => {
          if (!obj.isMesh) return;
          for (const m of [obj.material].flat()) {
            if (!m?.isMeshStandardMaterial && !m?.isMeshLambertMaterial) continue;
            if (restore.has(m)) continue;
            if (pass === 'curved' && m.name !== 'internal-small-leaf-diffuse') continue;
            if (pass.startsWith('no') && pass !== 'normal') {
              if (!m.normalMap || m.color?.getHexString() !== '616669') continue;
              const prop = { noGrain: 'map', noNormal: 'normalMap', noRoughness: 'roughnessMap' }[pass],
                value = m[prop];
              restore.set(m, () => {
                m[prop] = value;
                m.needsUpdate = true;
              });
              m[prop] = null;
              m.needsUpdate = true;
              continue;
            }
            const hook = m.onBeforeCompile,
              key = m.customProgramCacheKey,
              k = key.call(m);
            restore.set(m, () => {
              m.onBeforeCompile = hook;
              m.customProgramCacheKey = key;
              m.needsUpdate = true;
            });
            m.customProgramCacheKey = () => k + '|qa-' + pass;
            m.onBeforeCompile = function (s, r) {
              if (pass === 'curved') return;
              hook.call(this, s, r);
              if (!s.fragmentShader.includes('#include <opaque_fragment>')) return;
              const fields = {
                baseColor: 'pow(max(diffuseColor.rgb,vec3(0.)),vec3(.454545))',
                normal: 'normal*.5+.5',
                roughness: m.isMeshStandardMaterial ? 'vec3(roughnessFactor)' : 'vec3(0.)',
                uv: m.bumpMap ? 'vec3(fract(vBumpMapUv * 4.0),0.)' : m.map ? 'vec3(fract(vMapUv),.25)' : 'vec3(0.)',
                depth: 'vec3(1.-exp(-length(vViewPosition)*.065))',
                shadow: 'vec3(getShadowMask())',
              };
              if (pass === 'shadow')
                s.fragmentShader = s.fragmentShader.replace(
                  '#include <shadowmap_pars_fragment>',
                  '#include <shadowmap_pars_fragment>\n#include <shadowmask_pars_fragment>',
                );
              s.fragmentShader = s.fragmentShader.replace(
                '#include <opaque_fragment>',
                'gl_FragColor=vec4(' + fields[pass] + ',1.0); return;\n#include <opaque_fragment>',
              );
            };
            m.needsUpdate = true;
          }
        });
      try {
        gl.render(scene, camera);
        return gl.domElement.toDataURL();
      } finally {
        for (const reset of restore.values()) reset();
        if (sky.fragmentShader !== original) {
          sky.fragmentShader = original;
          sky.needsUpdate = true;
        }
        gl.render(scene, camera);
      }
    }, pass);
    fs.writeFileSync(out + '/' + name + '-' + pass + '.png', Buffer.from(png.split(',')[1], 'base64'));
  }
};
