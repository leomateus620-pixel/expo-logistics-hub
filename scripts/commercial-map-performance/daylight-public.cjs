// Reuse the anonymous park fixture and its loopback-only host mapping.
// The six camera placements are a test overlay, absent from the public UI.
const { launch, context } = require("../public-park/browser-common.cjs");
const { instrument, capture, shots } = require("./daylight-review.cjs");
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const selected = [
  "abertura",
  "Q2",
  "P5-porta",
  "trelica",
  "arvoredo",
  "italia",
];
async function run(port, out) {
  assert(/^\d+$/.test(port) && out);
  const browser = await launch(),
    result = {};
  try {
    for (const mobile of [false, true]) {
      const profile = mobile ? "phone" : "desk",
        dir = path.join(out, "public-" + port + "-" + profile);
      fs.mkdirSync(dir, { recursive: true });
      const ctx = await context(browser, mobile),
        page = await ctx.newPage();
      const errors = [];
      await page.addInitScript(instrument);
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("console", (e) => {
        if (e.type() === "error" && /THREE|shader|WebGL/i.test(e.text()))
          errors.push(e.text().slice(0, 600));
      });
      await page.goto("http://mapafenasoja.com:" + port + "/parque-completo", {
        waitUntil: "commit",
      });
      await page
        .locator(".park-scene[data-ready=true] canvas")
        .waitFor({ timeout: 75000 });
      await page.waitForTimeout(1500);
      await page.evaluate(() => {
        window.reviewRoot = window.qaRoot;
      });
      const poses = {};
      for (const shot of shots.filter((s) => selected.includes(s[0]))) {
        await page.evaluate((s) => window.placeDay(s), shot);
        await page.waitForTimeout(700);
        const pose = await page.evaluate(() => {
          const { gl, camera } = window.reviewRoot();
          return {
            position: camera.position.toArray(),
            quaternion: camera.quaternion.toArray(),
            lens: camera.projectionMatrix.toArray(),
            size: [gl.domElement.width, gl.domElement.height],
            dpr: gl.getPixelRatio(),
            execution: gl.domElement.dataset.commercialMapExecution,
            ...window.measureDay(),
          };
        });
        if (shot[1])
          assert(
            shot[1].every((v, i) => Math.abs(v - pose.position[i]) < 0.0001),
          );
        if (mobile) assert.equal(pose.shadow[0], false);
        assert.deepEqual(pose.requests, []);
        poses[shot[0]] = pose;
        await capture(page, path.join(dir, shot[0] + ".png"));
      }
      assert.equal(Object.keys(poses).length, selected.length);
      assert.deepEqual(errors, []);
      result[profile] = poses;
      await ctx.close();
    }
    fs.writeFileSync(
      path.join(out, "public-" + port + ".json"),
      JSON.stringify(result, null, 2),
    );
  } finally {
    await browser.close();
  }
}
run(...process.argv.slice(2)).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
