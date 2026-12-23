/** Geometric input to extract.py. No RPC and no CRM data are needed. */
import { writeFile } from "node:fs/promises";
import {
  COMMERCIAL_ELECTRICAL_NODES as n,
  COMMERCIAL_ELECTRICAL_CONNECTIONS as edges,
} from "../../../src/features/commercial-map/data/electricalInfrastructure";
import {
  HYDROLOGICAL_NODES as w,
  HYDROLOGICAL_PIPE_SEGMENTS as pipes,
} from "../../../src/features/commercial-map/data/hydrologicalInfrastructure";
if (!process.argv[2])
  throw new Error("Especifique o arquivo de geometria temporário.");
await writeFile(process.argv[2], JSON.stringify({ n, edges, w, pipes }));
