import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";

export interface ExportRecord {
  date: string;
  shift: string;
  time: string;
  equipment: string;
  responsibleCleaning: string;
  conformity: "C" | "NC";
  responsibleMonitoring: string;
  note?: string;
}

function fmtDate(iso: string) {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

function todayStamp() {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}`;
}

export interface ExportKpis {
  total: number;
  conforming: number;
  nonConforming: number;
  conformityRate: number;
  adherence: number;
  scope: string;
}

export function exportRecordsToExcel(records: ExportRecord[], kpis: ExportKpis) {
  const wb = XLSX.utils.book_new();

  const summary = [
    ["Nutrimilho — Controle de Limpeza"],
    ["Gaveta de Resíduos do Imã — FOR-RQ-001.03 • Rev. 00"],
    [],
    ["Escopo", kpis.scope],
    ["Gerado em", new Date().toLocaleString("pt-BR")],
    [],
    ["Indicador", "Valor"],
    ["Total de registros", kpis.total],
    ["Conformes", kpis.conforming],
    ["Não conformes", kpis.nonConforming],
    ["Conformidade (%)", Number(kpis.conformityRate.toFixed(1))],
    ["Aderência (%)", Number(kpis.adherence.toFixed(0))],
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summary);
  wsSummary["!cols"] = [{ wch: 28 }, { wch: 40 }];
  wsSummary["!merges"] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 1 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 1 } },
  ];
  XLSX.utils.book_append_sheet(wb, wsSummary, "Resumo");

  const rows = records.map((r) => ({
    Data: fmtDate(r.date),
    Turno: r.shift,
    Hora: r.time,
    Equipamento: r.equipment,
    "Resp. Limpeza": r.responsibleCleaning,
    Conformidade: r.conformity === "C" ? "Conforme" : "Não conforme",
    "Resp. Monitoramento": r.responsibleMonitoring,
    Observações: r.note ?? "",
  }));
  const wsData = XLSX.utils.json_to_sheet(rows);
  wsData["!cols"] = [
    { wch: 12 },
    { wch: 7 },
    { wch: 8 },
    { wch: 16 },
    { wch: 22 },
    { wch: 14 },
    { wch: 22 },
    { wch: 30 },
  ];
  XLSX.utils.book_append_sheet(wb, wsData, "Registros");

  XLSX.writeFile(wb, `nutrimilho_limpeza_${todayStamp()}.xlsx`);
}

const BRAND_RED: [number, number, number] = [196, 30, 39];
const BRAND_GREEN: [number, number, number] = [34, 139, 67];
const BRAND_GOLD: [number, number, number] = [217, 164, 65];
const TEXT_DARK: [number, number, number] = [33, 37, 41];
const MUTED: [number, number, number] = [120, 120, 120];

export async function exportRecordsToPdf(
  records: ExportRecord[],
  kpis: ExportKpis,
  logoUrl?: string,
) {
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 32;

  // Header band
  doc.setFillColor(...BRAND_RED);
  doc.rect(0, 0, pageW, 70, "F");
  doc.setFillColor(...BRAND_GOLD);
  doc.rect(0, 70, pageW, 4, "F");

  if (logoUrl) {
    try {
      const dataUrl = await fetchAsDataUrl(logoUrl);
      doc.addImage(dataUrl, "PNG", margin, 14, 44, 44);
    } catch {
      /* ignore */
    }
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("Nutrimilho — Controle de Limpeza", margin + 56, 32);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text("Gaveta de Resíduos do Imã  •  FOR-RQ-001.03  •  Rev. 00", margin + 56, 50);

  doc.setFontSize(9);
  const stamp = `Gerado em ${new Date().toLocaleString("pt-BR")}`;
  doc.text(stamp, pageW - margin, 32, { align: "right" });
  doc.text(`Escopo: ${kpis.scope}`, pageW - margin, 50, { align: "right" });

  // KPI cards
  doc.setTextColor(...TEXT_DARK);
  const cardY = 96;
  const cardH = 64;
  const gap = 12;
  const cardW = (pageW - margin * 2 - gap * 3) / 4;

  const kpiCards: Array<{ label: string; value: string; color: [number, number, number] }> = [
    { label: "REGISTROS", value: String(kpis.total), color: BRAND_RED },
    { label: "CONFORMIDADE", value: `${kpis.conformityRate.toFixed(1)}%`, color: BRAND_GREEN },
    { label: "NÃO CONFORMES", value: String(kpis.nonConforming), color: BRAND_RED },
    { label: "ADERÊNCIA", value: `${kpis.adherence.toFixed(0)}%`, color: BRAND_GOLD },
  ];

  kpiCards.forEach((k, i) => {
    const x = margin + i * (cardW + gap);
    doc.setFillColor(250, 250, 250);
    doc.setDrawColor(230, 230, 230);
    doc.roundedRect(x, cardY, cardW, cardH, 6, 6, "FD");
    doc.setFillColor(...k.color);
    doc.roundedRect(x, cardY, 4, cardH, 2, 2, "F");
    doc.setTextColor(...MUTED);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.text(k.label, x + 14, cardY + 18);
    doc.setTextColor(...TEXT_DARK);
    doc.setFontSize(20);
    doc.text(k.value, x + 14, cardY + 46);
  });

  // Table
  const body = records.map((r) => [
    fmtDate(r.date),
    r.shift,
    r.time,
    r.equipment,
    r.responsibleCleaning,
    r.conformity === "C" ? "Conforme" : "Não conforme",
    r.responsibleMonitoring,
    r.note ?? "",
  ]);

  autoTable(doc, {
    startY: cardY + cardH + 18,
    head: [
      [
        "Data",
        "Turno",
        "Hora",
        "Equipamento",
        "Resp. limpeza",
        "C/NC",
        "Resp. monitoramento",
        "Observações",
      ],
    ],
    body,
    theme: "grid",
    styles: { fontSize: 9, cellPadding: 5, textColor: TEXT_DARK, lineColor: [225, 225, 225] },
    headStyles: { fillColor: BRAND_RED, textColor: [255, 255, 255], fontStyle: "bold" },
    alternateRowStyles: { fillColor: [250, 248, 244] },
    columnStyles: {
      0: { cellWidth: 60 },
      1: { cellWidth: 40, halign: "center" },
      2: { cellWidth: 50, halign: "center" },
      5: { cellWidth: 70, halign: "center" },
    },
    didParseCell: (data) => {
      if (data.section === "body" && data.column.index === 5) {
        const v = String(data.cell.raw ?? "");
        if (v === "Conforme") {
          data.cell.styles.textColor = BRAND_GREEN;
          data.cell.styles.fontStyle = "bold";
        } else if (v === "Não conforme") {
          data.cell.styles.textColor = BRAND_RED;
          data.cell.styles.fontStyle = "bold";
        }
      }
    },
    margin: { left: margin, right: margin },
    didDrawPage: () => {
      const page = doc.getNumberOfPages();
      doc.setFontSize(8);
      doc.setTextColor(...MUTED);
      doc.text(`Nutrimilho • Sistema interno de gestão da qualidade`, margin, pageH - 14);
      doc.text(`Página ${page}`, pageW - margin, pageH - 14, { align: "right" });
    },
  });

  doc.save(`nutrimilho_limpeza_${todayStamp()}.pdf`);
}

async function fetchAsDataUrl(url: string): Promise<string> {
  const res = await fetch(url);
  const blob = await res.blob();
  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}
