import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { strToU8, zipSync } from 'fflate';

export type ExportCell = string | number | boolean | null | undefined;
export type ExportRow = Record<string, ExportCell>;

const XLSX_MIME_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function safeFileName(fileName: string, extension: string) {
  const base = fileName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return `${base || 'gestescola'}-${Date.now()}.${extension}`;
}

function xmlSafe(value: ExportCell) {
  const text = String(value ?? '');
  const validCharacters = Array.from(text).filter((character) => {
    const codePoint = character.codePointAt(0) ?? 0;
    return codePoint === 0x9 || codePoint === 0xa || codePoint === 0xd
      || (codePoint >= 0x20 && codePoint <= 0xd7ff)
      || (codePoint >= 0xe000 && codePoint <= 0xfffd)
      || (codePoint >= 0x10000 && codePoint <= 0x10ffff);
  }).join('');
  return validCharacters
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function columnName(index: number) {
  let name = '';
  for (let value = index; value > 0; value = Math.floor((value - 1) / 26)) {
    name = String.fromCharCode(65 + ((value - 1) % 26)) + name;
  }
  return name;
}

function createXlsxBytes(rows: readonly ExportRow[], sheetName: string) {
  if (rows.length >= 1_048_576) throw new Error('A folha excede o limite de linhas do Excel.');
  const columns = Object.keys(rows[0]);
  if (columns.length > 16_384) throw new Error('A folha excede o limite de colunas do Excel.');

  const cell = (reference: string, value: ExportCell) => {
    if (typeof value === 'number' && Number.isFinite(value)) {
      return `<c r="${reference}"><v>${value}</v></c>`;
    }
    if (typeof value === 'boolean') {
      return `<c r="${reference}" t="b"><v>${value ? 1 : 0}</v></c>`;
    }
    return `<c r="${reference}" t="inlineStr"><is><t xml:space="preserve">${xmlSafe(value)}</t></is></c>`;
  };
  const header = `<row r="1">${columns.map((name, index) => cell(`${columnName(index + 1)}1`, name)).join('')}</row>`;
  const dataRows = rows.map((row, rowIndex) => {
    const rowNumber = rowIndex + 2;
    return `<row r="${rowNumber}">${columns.map((name, columnIndex) =>
      cell(`${columnName(columnIndex + 1)}${rowNumber}`, row[name])
    ).join('')}</row>`;
  }).join('');
  const safeSheetName = sheetName.replace(/[\[\]:*?/\\]/g, ' ').trim()
    .replace(/^'+|'+$/g, '').slice(0, 31) || 'Dados';
  const files = {
    '[Content_Types].xml': strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
      + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
      + '<Default Extension="xml" ContentType="application/xml"/>'
      + '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
      + '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
      + '</Types>',
    ),
    '_rels/.rels': strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
      + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
      + '</Relationships>',
    ),
    'xl/workbook.xml': strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
      + `<sheets><sheet name="${xmlSafe(safeSheetName)}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    ),
    'xl/_rels/workbook.xml.rels': strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
      + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>'
      + '</Relationships>',
    ),
    'xl/worksheets/sheet1.xml': strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      + '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
      + `<sheetData>${header}${dataRows}</sheetData></worksheet>`,
    ),
  };
  return zipSync(files, { level: 6 });
}

export async function exportExcelFile(
  rows: readonly ExportRow[],
  fileName: string,
  sheetName: string,
) {
  if (rows.length === 0) throw new Error('Não há dados para exportar.');

  const bytes = createXlsxBytes(rows, sheetName);
  const name = safeFileName(fileName, 'xlsx');

  if (Platform.OS === 'web') {
    if (typeof document === 'undefined' || typeof URL === 'undefined') {
      throw new Error('O download não está disponível neste navegador.');
    }
    const blob = new Blob([Uint8Array.from(bytes).buffer], { type: XLSX_MIME_TYPE });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }

  const file = new File(Paths.cache, name);
  file.create();
  await file.write(bytes);
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('O compartilhamento de ficheiros não está disponível neste dispositivo.');
  }
  await Sharing.shareAsync(file.uri, {
    dialogTitle: 'Exportar folha de cálculo',
    mimeType: XLSX_MIME_TYPE,
    UTI: 'org.openxmlformats.spreadsheetml.sheet',
  });
}

export async function exportPdfFile(html: string, fileName: string) {
  if (Platform.OS === 'web') {
    if (typeof window === 'undefined') throw new Error('A impressão não está disponível neste navegador.');
    const printWindow = window.open('', '_blank');
    if (!printWindow) throw new Error('Permita a abertura da janela de impressão para guardar o PDF.');
    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
    return;
  }

  const { uri } = await Print.printToFileAsync({ html });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, {
      dialogTitle: fileName,
      mimeType: 'application/pdf',
      UTI: 'com.adobe.pdf',
    });
    return;
  }

  const file = new File(uri);
  if (!(await file.canPreview({ mimeType: 'application/pdf' }))) {
    throw new Error('O dispositivo não consegue abrir o PDF gerado.');
  }
  await file.preview({ title: fileName, mimeType: 'application/pdf' });
}

export function escapeHtml(value: ExportCell) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildTableDocument(
  title: string,
  subtitle: string,
  columns: readonly string[],
  rows: readonly (readonly ExportCell[])[],
) {
  const tableHead = columns.map((column) => `<th>${escapeHtml(column)}</th>`).join('');
  const tableRows = rows.map((row) =>
    `<tr>${columns.map((_, index) => `<td>${escapeHtml(row[index])}</td>`).join('')}</tr>`
  ).join('');

  return `<!doctype html>
<html lang="pt">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <style>
    body{font-family:Arial,sans-serif;color:#0f172a;margin:32px}
    h1{font-size:22px;margin:0 0 8px}
    p{color:#475569;margin:0 0 24px}
    table{width:100%;border-collapse:collapse}
    th,td{padding:10px 8px;border-bottom:1px solid #e2e8f0;text-align:left;vertical-align:top}
    th{background:#eff6ff;color:#1d4ed8}
    @media print{body{margin:16mm}tr{break-inside:avoid}}
  </style>
</head>
<body>
  <h1>${escapeHtml(title)}</h1>
  <p>${escapeHtml(subtitle)}</p>
  <table><thead><tr>${tableHead}</tr></thead><tbody>${tableRows}</tbody></table>
</body>
</html>`;
}
