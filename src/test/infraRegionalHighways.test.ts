import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { RENDERED_EXTERIOR_ENTITIES } from "@/features/commercial-map/data/officialExterior2026";
import {
  packRoads,
  roadParts,
  roadTransferBuffers,
  unpackRoads,
  type PackedRoads,
} from "@/features/commercial-map/utils/territoryRoadBuffers";
import { createRoadPreparation } from "@/features/commercial-map/utils/territoryRoadPreparation";
import { buildTerritoryRoadGeometry } from "@/features/commercial-map/utils/territorialRoadGeometry";
import { buildUbiretamaRoadPresentation } from "@/features/commercial-map/utils/ubiretamaRoadPresentation";

const road = buildUbiretamaRoadPresentation(RENDERED_EXTERIOR_ENTITIES)!;
let packed: PackedRoads;
beforeAll(() => {
  const network = buildTerritoryRoadGeometry(road);
  try {
    packed = packRoads(road, network);
  } finally {
    for (const part of roadParts) network[part].dispose();
  }
});
afterEach(() => {
  vi.useRealTimers();
});

describe("preparação das rodovias da Infraestrutura", () => {
  it("reproduz cada atributo, índice, esfera e superfície selecionável após a transferência", () => {
    const copy = structuredClone(packed);
    const buffers = roadTransferBuffers(copy);
    const transferred = structuredClone(copy, { transfer: buffers });
    expect(buffers.every((buffer) => buffer.byteLength === 0)).toBe(true);
    // The local PG17 fixture returns these four independent cuts in UUID order.
    const [a, b, c, d] = road.transverseMouths;
    const view = { ...road, transverseMouths: [a, d, c, b] };
    const restored = unpackRoads(view, transferred)!;
    const control = buildTerritoryRoadGeometry(view);
    try {
      for (const part of roadParts) {
        const a = control[part],
          b = restored[part];
        expect(Object.keys(b.attributes)).toEqual(Object.keys(a.attributes));
        for (const name of [...Object.keys(a.attributes), "index"]) {
          const l = name === "index" ? a.index : a.getAttribute(name);
          const r = name === "index" ? b.index : b.getAttribute(name);
          expect(Boolean(l)).toBe(Boolean(r));
          if (!l || !r) continue;
          expect(l.itemSize).toBe(r.itemSize);
          expect(l.normalized).toBe(r.normalized);
          expect(l.array.constructor.name).toBe(r.array.constructor.name);
          expect(l.array.length).toBe(r.array.length);
          expect(
            Array.from(l.array).every((v, i) => Object.is(v, r.array[i])),
          ).toBe(true);
        }
        expect(b.boundingSphere).toEqual(a.boundingSphere);
        expect(b.boundingBox).toEqual(a.boundingBox);
        expect(b.groups).toEqual(a.groups);
        expect(b.drawRange).toEqual(a.drawRange);
      }
    } finally {
      for (const name of roadParts) {
        control[name].dispose();
        restored[name].dispose();
      }
    }
  });

  it("não reaproveita outra planta e mantém os objetos de dois mapas independentes", () => {
    const other = structuredClone(road);
    other.footprint[0][0][0][0] += 0.000001;
    expect(unpackRoads(other, packed)).toBeUndefined();
    const crossing = structuredClone(road);
    const first = crossing.transverseMouths.find((mouth) => mouth.length)!;
    first[0][0][0][1] += 0.000001;
    expect(unpackRoads(crossing, packed)).toBeUndefined();
    expect(unpackRoads(null, packed)).toBeUndefined();
    expect(unpackRoads(road, undefined)).toBeUndefined();
    const a = unpackRoads(road, packed)!;
    const b = unpackRoads({ ...road, entityId: "outro" }, packed)!;
    for (const name of roadParts) {
      const disposed = vi.fn();
      b[name].addEventListener("dispose", disposed);
      const first = b[name].getAttribute("position").getX(0);
      a[name].getAttribute("position").setX(0, first + 1);
      a[name].dispose();
      expect(disposed).not.toHaveBeenCalled();
      expect(b[name].getAttribute("position").getX(0)).toBe(first);
      expect(
        packed.parts[name].attributes.find((a) => a.name === "position")!
          .array[0],
      ).toBe(first);
      if (b[name].index)
        expect(b[name].index!.array.buffer).not.toBe(
          packed.parts[name].index!.buffer,
        );
      b[name].dispose();
      expect(disposed).toHaveBeenCalledOnce();
    }
  });

  it("compartilha um trabalho, cancela só no último fechamento e ignora resposta atrasada", async () => {
    const workers: Worker[] = [];
    const job = createRoadPreparation(() => {
      const worker = {
        terminate: vi.fn(),
        postMessage: vi.fn(),
      } as unknown as Worker;
      workers.push(worker);
      return worker;
    });
    const a = job.retain();
    a();
    const b = job.retain();
    const c = job.retain();
    await Promise.resolve();
    const first = workers[0];
    const stale = first.onmessage!.bind(first);
    expect(workers).toHaveLength(1);
    expect(first.postMessage).toHaveBeenCalledWith("prepare");
    b();
    b();
    await Promise.resolve();
    expect(first.terminate).not.toHaveBeenCalled();
    const canceled = job.wait();
    c();
    await canceled;
    expect(first.terminate).toHaveBeenCalledOnce();
    expect(first.onmessage).toBeNull();
    const close = job.retain();
    stale(new MessageEvent("message", { data: packed }));
    expect(job.current()).toBeUndefined();
    workers[1].onmessage!(new MessageEvent("message", { data: packed }));
    expect(workers[1].terminate).toHaveBeenCalledOnce();
    expect(job.current()).toBe(packed);
    close();
    job.retain()();
    expect(workers).toHaveLength(2);
  });

  it("preserva o caminho original quando o worker falha, demora demais ou é proibido", async () => {
    vi.useFakeTimers();
    for (const mode of [
      "timeout",
      "exception",
      "error",
      "messageerror",
      "unavailable",
    ]) {
      const worker = {
        terminate: vi.fn(),
        postMessage: vi.fn(),
      } as unknown as Worker;
      const job = createRoadPreparation(() => {
        if (mode === "exception") throw new Error("blocked");
        return worker;
      }, 20);
      const close = job.retain();
      const done = job.wait();
      if (mode === "timeout") vi.advanceTimersByTime(21);
      if (mode === "error") worker.onerror!(new ErrorEvent("error"));
      if (mode === "messageerror")
        worker.onmessageerror!(new MessageEvent("messageerror"));
      if (mode === "unavailable")
        worker.onmessage!(new MessageEvent("message", { data: null }));
      await done;
      expect(job.current()).toBeUndefined();
      expect(job.wait()).toBeUndefined();
      if (mode !== "exception") expect(worker.terminate).toHaveBeenCalledOnce();
      close();
    }
    expect(vi.getTimerCount()).toBe(0);
  });
});
