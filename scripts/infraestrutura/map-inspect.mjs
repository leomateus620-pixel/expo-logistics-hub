import assert from "node:assert/strict";
import { origin } from "./browser-db.mjs";

export async function inspect(page) {
  await page.addInitScript(() => {
    const dev = (window.__THREE_DEVTOOLS__ = new EventTarget()),
      scenes = [];
    dev.addEventListener("observe", (e) => {
      if (e.detail.isScene) scenes.push(new WeakRef(e.detail));
    });
    window.root = () =>
      scenes
        .map((x) => x.deref()?.__r3f?.root?.getState())
        .find((s) => s?.controls && s.gl.domElement.isConnected);
    window.sceneMetrics = () => {
      const s = window.root();
      return (
        s && {
          camera: s.camera.position.toArray(),
          target: s.controls.target.toArray(),
          calls: s.gl.info.render.calls,
          triangles: s.gl.info.render.triangles,
          geometry: s.gl.info.memory.geometries,
          textures: s.gl.info.memory.textures,
          canvases: document.querySelectorAll(
            "canvas[data-commercial-map-ready=true]",
          ).length,
        }
      );
    };
  });
  page.on("console", (m) => {
    if (m.type() === "error")
      console.log(
        m.text().slice(0, 550),
        new URL(m.location().url || origin).pathname,
      );
  });
  page.on("pageerror", (e) => console.log(e.stack?.slice(0, 700)));
  const ready = async () => {
    const timer = setInterval(
      async () =>
        console.log(
          "pulse",
          await page
            .evaluate(() => ({
              ready: document.querySelector("canvas[data-commercial-map-ready]")
                ?.dataset.commercialMapReady,
              root: !!window.root(),
              body: document.body.innerText.slice(-125),
              canvas:
                document.querySelector("canvas")?.dataset
                  .commercialMapReadiness,
            }))
            .catch(() => null),
        ),
      9000,
    );
    try {
      await page.waitForFunction(
        () =>
          document.querySelector(".if-park-limited") ||
          (window.root() &&
            document.querySelector("canvas[data-commercial-map-ready=true]") &&
            !document.querySelector("[data-map-boot]")),
        null,
        { timeout: 95000 },
      );
    } finally {
      clearInterval(timer);
    }
    assert.equal(await page.locator(".if-park-limited").count(), 0);
    console.log("ready", await page.evaluate(() => window.sceneMetrics()));
  };

  return ready;
}
