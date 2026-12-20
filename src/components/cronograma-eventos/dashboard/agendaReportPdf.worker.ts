import regular from "@/assets/fonts/hind-regular.ttf?inline";
import bold from "@/assets/fonts/hind-bold.ttf?inline";
import type { ReportDocument } from "./agendaReport";

self.onmessage = async ({ data }: MessageEvent<ReportDocument>) => {
  try {
    const { createAgendaReportPdf } = await import("./agendaReportPdf");
    const bytes = createAgendaReportPdf(data, {
      regular: regular.split(",")[1],
      bold: bold.split(",")[1],
    });
    self.postMessage(bytes, { transfer: [bytes] });
  } catch {
    self.postMessage(null);
  }
};
