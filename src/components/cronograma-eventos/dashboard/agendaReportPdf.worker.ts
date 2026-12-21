import regular from "@/assets/fonts/hind-regular.ttf?inline";
import bold from "@/assets/fonts/hind-bold.ttf?inline";
import display from "@/assets/fonts/archivo-black.ttf?inline";
import type { ReportDocument } from "./agendaReport";
import type { VisualReport } from "./agendaReportVisual";

async function loadSymbol() {
  const response = await fetch("/alvorada/fenasoja-symbol-official.png", {
    cache: "force-cache",
    credentials: "omit",
  });
  if (
    !response.ok ||
    !response.headers.get("content-type")?.startsWith("image/png")
  )
    return;
  return new Uint8Array(await response.arrayBuffer());
}

self.onmessage = async ({
  data,
}: MessageEvent<ReportDocument | VisualReport>) => {
  try {
    const symbol = await loadSymbol().catch(() => undefined);
    if ("kind" in data && !symbol)
      throw new Error("Símbolo oficial indisponível");
    const assets = {
      regular: regular.split(",")[1],
      bold: bold.split(",")[1],
      display: display.split(",")[1],
      symbol,
    };
    const bytes =
      "kind" in data
        ? (await import("./agendaReportVisualPdf")).createVisualReportPdf(
            data,
            assets,
          )
        : (await import("./agendaReportPdf")).createAgendaReportPdf(
            data,
            assets,
          );
    self.postMessage(bytes, { transfer: [bytes] });
  } catch {
    self.postMessage(null);
  }
};
