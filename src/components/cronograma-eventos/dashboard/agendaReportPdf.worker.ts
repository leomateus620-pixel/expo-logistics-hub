import regular from "@/assets/fonts/hind-regular.ttf?inline";
import bold from "@/assets/fonts/hind-bold.ttf?inline";
import display from "@/assets/fonts/archivo-black.ttf?inline";
import type { ReportDocument } from "./agendaReport";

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

self.onmessage = async ({ data }: MessageEvent<ReportDocument>) => {
  try {
    const [{ createAgendaReportPdf }, symbol] = await Promise.all([
      import("./agendaReportPdf"),
      loadSymbol().catch(() => undefined),
    ]);
    const bytes = createAgendaReportPdf(data, {
      regular: regular.split(",")[1],
      bold: bold.split(",")[1],
      display: display.split(",")[1],
      symbol,
    });
    self.postMessage(bytes, { transfer: [bytes] });
  } catch {
    self.postMessage(null);
  }
};
