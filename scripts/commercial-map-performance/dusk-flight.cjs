// A repeatable camera dolly for review. Every frame is rendered at its own
// perspective in the live demo. Movie frame rate is independent of GPU timing.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');

const flatten = ({ position, yaw, pitch, fov }) => [...position, yaw, pitch, fov];

// Monotone Hermite segments prevent overshoot into the parapet. Repeated
// keyframes produce a real hold with zero velocity at both ends.
function lens(keys, t) {
  const next = keys.findIndex(([time]) => time > t);
  if (next < 0) return keys.at(-1)[1];
  const at = next - 1;
  const dt = keys[next][0] - keys[at][0];
  const u = (t - keys[at][0]) / dt;
  return keys[at][1].map((a, channel) => {
    const b = keys[next][1][channel];
    const slope = (i) => (keys[i + 1][1][channel] - keys[i][1][channel]) / (keys[i + 1][0] - keys[i][0]);
    const tangent = (i) => {
      if (!i || i === keys.length - 1) return 0;
      const l = slope(i - 1),
        r = slope(i);
      return l * r > 0 ? (2 * l * r) / (l + r) : 0;
    };
    return a + (b - a) * u * u * (3 - 2 * u) + dt * u * (1 - u) * ((1 - u) * tangent(at) - u * tangent(next));
  });
}

function tracks({ A, B, C }) {
  const elevated = flatten(C),
    street = flatten(B),
    roof = flatten(A);
  const overhead = [8.72, 2.43, 20.11, 33, -1.72, 47];
  const ledge = [9.21, 1.45, 19.12, 32.6, 3.72, 56];
  const edge = [10.32, 0.736, 18.63, 23, 7.5, 55];
  const turn = [11.72, 0.46, 18.43, 15, 7.4, 49];
  const ride = [
    [0, elevated],
    [1.7, elevated],
    [3.2, [3.03, 4.51, 28.95, 36.41, -6.55, 35]],
    [4.8, [6.33, 3.57, 23.83, 35, -5.98, 40]],
    [6, overhead],
    [7, ledge],
    [8.25, roof],
    [10.4, roof],
    [12.45, edge],
    [13.9, turn],
    [16.15, street],
    [18.35, street],
    [20.9, [...B.position, B.yaw, 25, 56]],
    [21.35, [...B.position, B.yaw, 25, 56]],
    [23.4, street],
    [25.2, turn],
    [26.5, edge],
    [28.25, roof],
    [28.9, roof],
    [29.9, ledge],
    [30.75, overhead],
    [32.4, [5.7, 3.88, 24.67, 35, -6.05, 40]],
    [35.15, elevated],
    [36.5, elevated],
  ];
  const spin = [];
  for (let n = 0; n <= 8; n++) {
    const key = [A.position[0], 2.3, A.position[2], 45 * n, 14, 59];
    spin.push([n * 2.5, key], [n * 2.5 + 0.55, key]);
  }
  return [
    ['percurso', [1080, 1440], ride],
    ['giro', [1600, 900], spin],
  ];
}

// Do not accept a movie on the strength of a few contact-sheet samples.
// Decode every frame and reject broad black tiles, including one-frame
// failures that may only show up at grazing angles in the HDR path.
async function inspectMovie(file, count) {
  const decoder = spawn(
    process.env.FFMPEG || 'ffmpeg',
    [
      '-nostdin',
      '-loglevel',
      'error',
      '-xerror',
      '-i',
      file + '.mp4',
      '-an',
      '-vf',
      'scale=128:72:flags=area,format=gray',
      '-f',
      'rawvideo',
      'pipe:1',
    ],
    { stdio: ['ignore', 'pipe', 'inherit'] },
  );
  const finished = once(decoder, 'close');
  const frames = [];
  for await (const chunk of decoder.stdout) frames.push(chunk);
  const [code] = await finished;
  assert.equal(code, 0);
  const pixels = Buffer.concat(frames);
  const area = 128 * 72;
  assert.equal(pixels.length, count * area);
  let maxBlack = 0;
  for (let index = 0; index < count; index++) {
    let black = 0;
    for (let p = index * area; p < (index + 1) * area; p++) black += Number(pixels[p] < 3);
    maxBlack = Math.max(maxBlack, black / area);
    assert(black / area < 0.03, 'Unexpected blank region in ' + file + ' frame ' + index);
  }
  return { decoded: count, maxBlack };
}

module.exports = async function flight({ page, poses, out, resized }) {
  const preview = process.env.FILM_PREVIEW === '1';
  const fps = preview ? 4 : 30;
  for (const [name, format, keys] of tracks(poses)) {
    const size = format;
    const file = path.join(out, name);
    const count = Math.round(fps * keys.at(-1)[0]);
    const pose = (frame) => {
      const [x, y, z, yaw, pitch, fov] = lens(keys, frame / fps);
      return { position: [x, y, z], yaw, pitch, fov };
    };
    await resized(size);
    await page.evaluate((p) => window.place(p), pose(0));
    await page.waitForTimeout(1100);
    const encoder = spawn(
      process.env.FFMPEG || 'ffmpeg',
      [
        '-hide_banner',
        '-loglevel',
        'error',
        '-y',
        '-f',
        'image2pipe',
        '-framerate',
        String(fps),
        '-vcodec',
        'png',
        '-i',
        'pipe:0',
        '-an',
        '-vf',
        'scale=out_color_matrix=bt709:out_range=tv',
        '-colorspace',
        'bt709',
        '-color_primaries',
        'bt709',
        '-color_trc',
        'iec61966-2-1',
        '-c:v',
        'libx264',
        '-pix_fmt',
        'yuv420p',
        '-preset',
        preview ? 'veryfast' : 'medium',
        '-crf',
        preview ? '19' : '15',
        '-movflags',
        '+faststart',
        file + '.mp4',
      ],
      { stdio: ['pipe', 'ignore', 'inherit'] },
    );
    const finished = once(encoder, 'close');
    const samples = [];
    try {
      for (let f = 0; f < count; f++) {
        const state = pose(f);
        const evidence = !(f % fps) || f === count - 1;
        const frame = await page.evaluate(
          async ({ state, evidence }) => {
            window.place(state);
            const data = await window.readFrame('full');
            if (!evidence) return { data };
            const { gl } = window.reviewRoot();
            const light = window.readLight();
            return {
              data,
              dusk: light.dusk,
              world: light.world,
              ray: light.camera,
              size: [gl.domElement.width, gl.domElement.height],
              field: light.weight,
              status: gl.domElement.dataset.ultraState,
            };
          },
          { state, evidence },
        );
        const data = Buffer.from(frame.data, 'base64');
        if (!encoder.stdin.write(data)) await once(encoder.stdin, 'drain');
        if (evidence) {
          delete frame.data;
          assert.equal(frame.dusk, 1);
          assert.equal(frame.field, 1);
          assert.deepEqual(frame.world.slice(12, 15), state.position);
          if (samples.length) assert.deepEqual(frame.size, samples[0].size);
          samples.push({ index: f, ...frame });
          if (f % (fps * 5) === 0) console.log(name, f, '/', count);
        }
      }
    } finally {
      encoder.stdin.end();
      const [code] = await finished;
      assert.equal(code, 0);
    }
    const inspection = await inspectMovie(file, count);
    fs.writeFileSync(
      file + '.json',
      JSON.stringify({ fps, size, keys, count, samples, inspection }, null, 2) + '\n',
    );
  }
};
