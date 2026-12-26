import { describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { primeArrivalLayers } from "@/features/alvorada/primeArrivalLayers";

describe("pré-aquecimento da chegada em Santa Rosa", () => {
  it.each([false, true])(
    "isola a Terra e restaura a cena mesmo com falha=%s",
    (failure) => {
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera();
      const earth = new THREE.Group();
      const surface = new THREE.Mesh();
      const marker = new THREE.Group();
      const label = new THREE.Sprite();
      const corridor = new THREE.Group();
      const cloud = new THREE.Mesh();
      marker.visible = corridor.visible = false;
      cloud.frustumCulled = false;
      marker.add(label);
      earth.add(surface, marker);
      corridor.add(cloud);
      scene.add(earth, corridor);

      const original = new THREE.Vector4(4, 8, 800, 300);
      const gl = {
        getScissor: (target: THREE.Vector4) => target.copy(original),
        getScissorTest: () => failure,
        setScissor: vi.fn(),
        setScissorTest: vi.fn(),
        render: vi.fn(() => {
          const visible: THREE.Object3D[] = [];
          scene.traverseVisible((object) => {
            if ("material" in object) visible.push(object);
          });
          expect(visible).toEqual([label, cloud]);
          expect(label.frustumCulled).toBe(false);
          expect(gl.setScissor).toHaveBeenLastCalledWith(0, 0, 1, 1);
          expect(gl.setScissorTest).toHaveBeenLastCalledWith(true);
          if (failure) throw new Error("draw failed");
        }),
      };
      const prime = () =>
        primeArrivalLayers(gl as unknown as THREE.WebGLRenderer, scene, camera);
      if (failure) expect(prime).toThrow("draw failed");
      else prime();

      expect(gl.render).toHaveBeenCalledExactlyOnceWith(scene, camera);
      expect(gl.setScissor).toHaveBeenLastCalledWith(original);
      expect(gl.setScissorTest).toHaveBeenLastCalledWith(failure);
      expect(earth.visible).toBe(true);
      expect(surface.visible).toBe(true);
      expect(marker.visible).toBe(false);
      expect(corridor.visible).toBe(false);
      expect(label.frustumCulled).toBe(true);
      expect(cloud.frustumCulled).toBe(false);
    },
  );
});
