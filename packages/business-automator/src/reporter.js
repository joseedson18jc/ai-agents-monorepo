import PDFDocument from 'pdfkit';
import ExcelJS from 'exceljs';
import { createWriteStream, mkdirSync } from 'fs';
import { dirname, resolve } from 'path';
import { query } from '@agents/shared/db';
import { formatDate } from '@agents/shared/utils';
import { createLogger } from '@agents/shared/logger';

const log = createLogger('reporter');

export async function generateReport(db, type, format = 'pdf', outputPath) {
  const date = formatDate();
  const defaultPath = resolve('data', `report-${type}-${date}.${format}`);
  const outPath = outputPath || defaultPath;
  mkdirSync(dirname(outPath), { recursive: true });

  const data = getReportData(db, type);

  if (format === 'excel') {
    return generateExcel(data, type, outPath);
  }
  return generatePdf(data, type, outPath);
}

function getReportData(db, type) {
  switch (type) {
    case 'clients':
      return query(db, 'SELECT * FROM clients ORDER BY name');
    case 'interactions':
      return query(db, `SELECT i.*, c.name as client_name
        FROM interactions i JOIN clients c ON i.client_id = c.id
        ORDER BY i.date DESC LIMIT 50`);
    case 'summary':
      return {
        totalClients: query(db, 'SELECT COUNT(*) as count FROM clients')[0]?.count || 0,
        recentInteractions: query(db, `SELECT COUNT(*) as count FROM interactions
          WHERE date > datetime('now', '-30 days')`)[0]?.count || 0,
        clients: query(db, 'SELECT * FROM clients ORDER BY last_contact DESC LIMIT 10'),
      };
    default:
      return [];
  }
}

async function generatePdf(data, type, outputPath) {
  const doc = new PDFDocument({ margin: 50 });
  const stream = createWriteStream(outputPath);
  doc.pipe(stream);

  doc.fontSize(20).text(`${type.charAt(0).toUpperCase() + type.slice(1)} Report`, { align: 'center' });
  doc.fontSize(10).text(`Generated: ${formatDate()}`, { align: 'center' });
  doc.moveDown(2);

  if (type === 'summary') {
    doc.fontSize(14).text(`Total Clients: ${data.totalClients}`);
    doc.text(`Recent Interactions (30d): ${data.recentInteractions}`);
    doc.moveDown();
    doc.fontSize(12).text('Recent Clients:', { underline: true });
    data.clients.forEach((c) => {
      doc.fontSize(10).text(`  ${c.name} — last: ${c.last_contact || 'N/A'}`);
    });
  } else if (Array.isArray(data)) {
    data.forEach((row) => {
      doc.fontSize(10).text(JSON.stringify(row));
      doc.moveDown(0.5);
    });
  }

  doc.end();

  return new Promise((resolve) => {
    stream.on('finish', () => {
      log.info(`PDF report saved: ${outputPath}`);
      resolve(outputPath);
    });
  });
}

async function generateExcel(data, type, outputPath) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(type);

  const rows = Array.isArray(data) ? data : data.clients || [];
  if (rows.length > 0) {
    sheet.columns = Object.keys(rows[0]).map((key) => ({
      header: key,
      key,
      width: 20,
    }));
    rows.forEach((row) => sheet.addRow(row));
  }

  await workbook.xlsx.writeFile(outputPath);
  log.info(`Excel report saved: ${outputPath}`);
  return outputPath;
}
