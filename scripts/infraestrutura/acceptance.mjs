// Local reproducible checks. All SQL drivers create their own database on the
// private test socket. Never pass a production DSN, service key or recipient.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdir, stat, writeFile } from "node:fs/promises";
import { resolve, join, isAbsolute } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { isInfraMigration } from "./local-db.mjs";

const scripts = fileURLToPath(new URL(".", import.meta.url));
const root = resolve(scripts, "../..");
const plans = {
  banco: [
    "upgrade",
    "access-review",
    "admin-rights",
    "service",
    "service-review",
    "field-roster",
    "files",
    "times",
    "park",
    "map-plan",
    "networks",
    "energy",
    "interference",
    "works",
    "work-checklist",
    "stock-setup",
    "stock-flow",
    "stock-orders",
    "stock-loan",
    "stock-reconciliation",
    "stock-volume",
    "documents-safety",
    "documents-permissions",
    "documents-files",
    "documents-letters",
    "history",
    "report-lines",
  ],
  operacao: [
    "journey",
    "service-browser",
    "experience-flows",
    "painting",
    "experience-fronts",
    "experience-vendors",
    "experience-stock",
    "experience-custody",
    "stock-pickup-browser",
    "declaration",
    "energy-browser",
    "water-browser",
    "experience-hydro",
    "network-sheets",
    "network-sheet-cache",
    "field-roster-browser",
    "experience-safety",
    "experience-letters",
    "experience-evidence",
    "experience-history",
    "experience-reports",
    "experience-tv",
  ],
  navegacao: [
    "admin-browser",
    "experience-scope",
    "experience-reader",
    "experience-navigation",
    "menus",
    "experience-layout",
  ],
  parque: [
    "map-plan",
    "map-browser",
    "map-network-highlights",
    "map-atlas-recovery",
    "map-works",
    "map-works-mobile",
    "map-checklist",
    "map-checklist-mobile",
    "map-isolation",
    "parity",
    "compare-map",
  ],
  webkit: [
    "experience-layout",
    "experience-fronts",
    "experience-reports",
    "energy-browser",
    "experience-hydro",
  ],
};
const [plan, ...selected] = process.argv.slice(2);
if (
  !Object.hasOwn(plans, plan) ||
  !selected.every((entry) => plans[plan].includes(entry))
) {
  throw new Error(
    "Use acceptance.mjs " +
      Object.keys(plans).join("|") +
      " [programas sem extensão da mesma série]",
  );
}
const { T, INFRA_TEST_SOCKET: socket } = process.env;
assert(
  T &&
    isAbsolute(T) &&
    socket &&
    isAbsolute(socket) &&
    (await stat(socket)).mode % 64 === 0,
  "Set T and INFRA_TEST_SOCKET to absolute paths in an isolated test directory",
);
const inventory = join(T, "inventory.json");
const registered = join(T, "registered.json");
assert(
  (await stat(inventory)).isFile() && (await stat(registered)).isFile(),
  "Required local reference inventories",
);
// The private coordinates are required for full acceptance. A missing sheet
// must stop a map scenario before it could be reported as an empty result.
const needsPlan =
  !selected.length ||
  selected.some((name) =>
    [
      "upgrade",
      "map-plan",
      "admin-browser",
      "map-network-highlights",
      "map-atlas-recovery",
      "network-sheets",
      "network-sheet-cache",
      "networks",
      "map-works",
      "map-works-mobile",
      "map-checklist",
      "map-checklist-mobile",
      "interference",
      "energy-browser",
      "experience-hydro",
      "water-browser",
    ].includes(name),
  );
const privatePlan = process.env.INFRA_PRIVATE_PLAN || join(T, "private-input");
let planHash;
if (needsPlan) {
  const input = join(privatePlan, "park-vectors.json");
  assert(
    isAbsolute(privatePlan) &&
      ((await stat(privatePlan)).mode & 0o077) === 0 &&
      ((await stat(input)).mode & 0o077) === 0,
    "Prepare o pacote privado da A0 conforme docs/infraestrutura-2028/MAPA.md.",
  );
  planHash = createHash("sha256")
    .update(await readFile(input))
    .digest("hex");
  assert(
    planHash ===
      "6ae987864c36859bfa2bb6a8d5dd238ea9a03ab8f79e98dc948298817054e3ce",
    "Pacote da A0 divergente.",
  );
}
function trackedTree() {
  const paths = [
    "src",
    "drizzle/migrations",
    "scripts/infraestrutura",
    "package.json",
    "bun.lock",
  ];
  const git = (...args) =>
    spawnSync("git", args, { cwd: root, encoding: "utf8" });
  const state = git("status", "--short", "--", ...paths);
  if (state.status !== 0 || state.stdout.trim()) return null;
  const tree = git("ls-tree", "HEAD", "--", ...paths);
  return tree.status === 0 && tree.stdout
    ? createHash("sha256").update(tree.stdout).digest("hex")
    : null;
}
const treeHash = trackedTree();
const target = resolve(
  process.env.INFRA_EVIDENCE || join(T, "evidencias"),
  plan,
);
await mkdir(target, { recursive: true, mode: 0o700 });
const journal = JSON.parse(
  await readFile(join(root, "drizzle/migrations/meta/_journal.json"), "utf-8"),
);
const migrationHashes = {};
for (const { tag } of journal.entries.filter(({ tag }) =>
  isInfraMigration(tag),
)) {
  migrationHashes[tag] = createHash("sha256")
    .update(await readFile(join(root, "drizzle/migrations", tag + ".sql")))
    .digest("hex");
}
assert(Object.hasOwn(migrationHashes, "0076_infra_work_checklist"));
const results = [];
const list = selected.length ? selected : plans[plan];
const start = new Date().toISOString();
for (const entry of list) {
  const name = entry.replace(/^(map-(?:works|checklist))-mobile$/, "$1");
  const dest = join(target, entry === "compare-map" ? "parity" : entry);
  await mkdir(dest, { recursive: true, mode: 0o700 });
  const args = ["energy", "networks", "map-plan"].includes(entry)
    ? [inventory]
    : [];
  const env = {
    ...process.env,
    T,
    INFRA_EVIDENCE: dest,
    INFRA_NAV_INVENTORY: registered,
    INFRA_INVENTORY: inventory,
    INFRA_LAYOUT_ENGINE: plan === "webkit" ? "webkit" : "chrome",
    INFRA_REPORT_ENGINE: plan === "webkit" ? "webkit" : "chrome",
    INFRA_LAYOUT_ALL: plan === "navegacao" ? "1" : "0",
    INFRA_A11Y: "1",
    INFRA_TEST_TV: entry === "experience-tv" ? "1" : "0",
    INFRA_ENERGY_AXE: "1",
    INFRA_HYDRO_AXE: "1",
    INFRA_ROOM_PEAK: "1",
    INFRA_FINDER: "1",
    MOBILE: name !== entry ? "1" : "0",
  };
  for (const key of [
    "INFRA_MENUS",
    "INFRA_LAYOUT_ROUTES",
    "INFRA_LAYOUT_FOCUS",
    "DATABASE_URL",
    "SUPABASE_SERVICE_ROLE_KEY",
  ])
    delete env[key];
  console.log("•", plan, entry);
  const before = Date.now();
  const child = spawn(
    process.execPath,
    [join(scripts, name + ".mjs"), ...args],
    { cwd: root, env, stdio: "inherit" },
  );
  const exit = await new Promise((done, failed) => {
    child.once("close", (code) => done(code ?? 1));
    child.once("error", failed);
  });
  results.push({ entry, exit, durationMs: Date.now() - before });
  await writeFile(
    join(target, selected.length ? "selecao.json" : "resultados.json"),
    JSON.stringify(
      {
        start,
        plan,
        node: process.version,
        migrationHashes,
        treeHash,
        planHash,
        results,
      },
      null,
      2,
    ),
    { mode: 0o600 },
  );
  if (exit) console.error("Falhou", entry, exit);
}
console.table(results);
if (treeHash && trackedTree() !== treeHash)
  throw new Error("Código alterado durante a execução. Repita a série.");
if (results.some((r) => r.exit !== 0)) process.exitCode = 1;
