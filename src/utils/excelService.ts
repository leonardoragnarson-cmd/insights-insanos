/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as XLSX from "xlsx";
import { InsightRecord } from "../types";

function formatarDataBr(dateStr: string): string {
  if (!dateStr) return "";
  const parts = dateStr.split("-");
  if (parts.length !== 3) return dateStr;
  const [y, m, d] = parts;
  return `${d}/${m}/${y}`;
}

/**
 * Exports past insights of a single division to Excel.
 */
export function exportDivisionToExcel(divisionName: string, records: InsightRecord[], members: string[]) {
  // Sort records by insight number ascending for the spreadsheet representation
  const sortedRecords = [...records].sort((a, b) => {
    const numA = parseInt(a.insight, 10) || 0;
    const numB = parseInt(b.insight, 10) || 0;
    return numA - numB;
  });

  const dataRows = sortedRecords.map((rec) => {
    const row: Record<string, string> = {
      "Insight Nº": rec.insight,
      "Data": formatarDataBr(rec.data)
    };

    members.forEach((m) => {
      const status = rec.respostas?.[m];
      row[m] = status === "SIM" ? "RESPONDEU" : status === "ERROU" ? "ERROU" : "NÃO RESPONDEU";
    });

    row["Observação"] = rec.observacao || "";
    row["Criado Por"] = rec.criadoPor || "";
    return row;
  });

  const worksheet = XLSX.utils.json_to_sheet(dataRows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Histórico Insights");

  // Adjust column widths for professional presentation
  const maxCols = 3 + members.length;
  worksheet["!cols"] = Array(maxCols).fill({ wch: 15 });
  worksheet["!cols"][0] = { wch: 12 }; // Insight column
  worksheet["!cols"][1] = { wch: 12 }; // Data column
  worksheet["!cols"][maxCols - 2] = { wch: 30 }; // Observação
  worksheet["!cols"][maxCols - 1] = { wch: 15 }; // Criado Por

  XLSX.writeFile(workbook, `Insights_${divisionName.replace(/\s+/g, "_")}.xlsx`);
}

/**
 * Exports general summary and detailed sheets for all divisions to Excel (Admin).
 */
export function exportAdminToExcel(
  summaryData: { division: string; memberCount: number; activeCount: number; rate: number }[],
  allDivisionRecords: Record<string, InsightRecord[]>,
  membersMap: Record<string, string[]>,
  dateRangeLabel: string
) {
  const workbook = XLSX.utils.book_new();

  // Sheet 1: Summary Sheet
  const summaryRows = summaryData.map((item) => ({
    "Divisão": item.division,
    "Quantidade de Integrantes": item.memberCount,
    "Participações Confirmadas": item.activeCount,
    "Taxa de Participação (%)": `${item.rate.toFixed(1)}%`
  }));
  const summarySheet = XLSX.utils.json_to_sheet(summaryRows);
  XLSX.utils.book_append_sheet(workbook, summarySheet, "Resumo Geral");

  // Sheet 2 to N: One sheet for each division
  Object.keys(membersMap).forEach((division) => {
    const records = allDivisionRecords[division] || [];
    const members = membersMap[division] || [];

    // Sort records by insight number ascending
    const sortedRecords = [...records].sort((a, b) => {
      const numA = parseInt(a.insight, 10) || 0;
      const numB = parseInt(b.insight, 10) || 0;
      return numA - numB;
    });

    const detailRows = sortedRecords.map((rec) => {
      const row: Record<string, string> = {
        "Insight Nº": rec.insight,
        "Data": formatarDataBr(rec.data)
      };

      members.forEach((m) => {
        const status = rec.respostas?.[m];
        row[m] = status === "SIM" ? "✔ SIM" : status === "ERROU" ? "❌ ERROU" : "-";
      });

      row["Observação"] = rec.observacao || "";
      row["Registrado Por"] = rec.criadoPor || "";
      return row;
    });

    const dataToExport = detailRows.length > 0 ? detailRows : [{ "Insight Nº": "Sem registros no período", "Data": "", "Observação": "" }];
    const worksheet = XLSX.utils.json_to_sheet(dataToExport);

    // Limit worksheet name to 31 chars
    const sheetName = division.substring(0, 31);
    XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);

    // Styling widths
    const maxCols = 3 + members.length;
    worksheet["!cols"] = Array(maxCols).fill({ wch: 14 });
    worksheet["!cols"][0] = { wch: 12 };
    worksheet["!cols"][1] = { wch: 12 };
  });

  XLSX.writeFile(workbook, `Relatorio_Geral_Insanos_${dateRangeLabel.replace(/\s+/g, "_")}.xlsx`);
}
