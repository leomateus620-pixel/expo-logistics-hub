import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { ReportSection } from './shared';

export function buildGastroPdf({
  title,
  period,
  operator,
  sections,
}: {
  title: string;
  period: string;
  operator: string;
  sections: ReportSection[];
}) {
  const doc = new jsPDF({ orientation: 'landscape' });
  const stamp = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();
  doc.setProperties({ title: 'Fenasoja 2028 · ' + title });
  let y = 15;
  function paragraph(text: string, size: number, bold = false) {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    const lines = doc.splitTextToSize(text, width - 28) as string[];
    doc.text(lines, 14, y);
    y += lines.length * size * 0.41 + 2;
  }
  paragraph('FENASOJA 2028   /   GASTRONOMIA', 10, true);
  paragraph(title, 18, true);
  paragraph(period, 11);
  paragraph('Emissão em ' + stamp + ' · Responsável: ' + operator, 9);
  for (const section of sections) {
    if (y > height - 51) {
      doc.addPage();
      y = 16;
    }
    y += 4;
    paragraph(section.title, 12, true);
    paragraph('Fonte: ' + section.source, 9);
    autoTable(doc, {
      startY: y,
      margin: { left: 14, right: 14, top: 14, bottom: 15 },
      head: [section.columns],
      body: section.rows.length
        ? section.rows
        : [[{ content: 'Sem lançamentos no período', colSpan: Math.max(1, section.columns.length) }]],
      rowPageBreak: 'avoid',
      showHead: 'everyPage',
      styles: { fontSize: 8, cellPadding: 2.3, overflow: 'linebreak', textColor: [16, 34, 56] },
      headStyles: { fillColor: [14, 36, 65], textColor: [255, 255, 255] },
      alternateRowStyles: { fillColor: [245, 247, 250] },
    });
    y = (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;
  }
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setFontSize(8);
    doc.text('Gastronomia · Fenasoja 2028', 14, height - 6);
    doc.text(p + ' / ' + pages, width - 14, height - 6, { align: 'right' });
  }
  return doc;
}
