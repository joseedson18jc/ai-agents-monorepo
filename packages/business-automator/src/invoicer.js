import PDFDocument from 'pdfkit';
import { createWriteStream, mkdirSync } from 'fs';
import { dirname } from 'path';
import { createLogger } from '@agents/shared/logger';
import { formatDate } from '@agents/shared/utils';

const log = createLogger('invoicer');

export async function generateInvoice(clientName, items, outputPath) {
  mkdirSync(dirname(outputPath), { recursive: true });

  const doc = new PDFDocument({ margin: 50 });
  const stream = createWriteStream(outputPath);
  doc.pipe(stream);

  const invoiceNumber = `INV-${Date.now().toString(36).toUpperCase()}`;
  const date = formatDate();

  // Header
  doc.fontSize(24).text('INVOICE', { align: 'right' });
  doc.fontSize(10).text(`Invoice #: ${invoiceNumber}`, { align: 'right' });
  doc.text(`Date: ${date}`, { align: 'right' });
  doc.moveDown(2);

  // Bill To
  doc.fontSize(12).text('Bill To:', { underline: true });
  doc.fontSize(10).text(clientName);
  doc.moveDown(2);

  // Items table header
  const tableTop = doc.y;
  doc.fontSize(10).font('Helvetica-Bold');
  doc.text('Description', 50, tableTop, { width: 250 });
  doc.text('Qty', 310, tableTop, { width: 60, align: 'right' });
  doc.text('Rate', 380, tableTop, { width: 80, align: 'right' });
  doc.text('Amount', 470, tableTop, { width: 80, align: 'right' });

  doc.moveTo(50, tableTop + 15).lineTo(550, tableTop + 15).stroke();

  // Items
  doc.font('Helvetica');
  let y = tableTop + 25;
  let subtotal = 0;

  for (const item of items) {
    const amount = item.qty * item.rate;
    subtotal += amount;

    doc.text(item.description, 50, y, { width: 250 });
    doc.text(String(item.qty), 310, y, { width: 60, align: 'right' });
    doc.text(`$${item.rate.toFixed(2)}`, 380, y, { width: 80, align: 'right' });
    doc.text(`$${amount.toFixed(2)}`, 470, y, { width: 80, align: 'right' });
    y += 20;
  }

  // Totals
  doc.moveTo(50, y + 5).lineTo(550, y + 5).stroke();
  y += 15;

  doc.font('Helvetica-Bold');
  doc.text('Subtotal:', 380, y, { width: 80, align: 'right' });
  doc.text(`$${subtotal.toFixed(2)}`, 470, y, { width: 80, align: 'right' });

  // Footer
  doc.fontSize(8).font('Helvetica').text(
    'Thank you for your business!',
    50,
    doc.page.height - 80,
    { align: 'center' }
  );

  doc.end();

  return new Promise((resolve) => {
    stream.on('finish', () => {
      log.info(`Invoice ${invoiceNumber} for ${clientName}: $${subtotal.toFixed(2)}`);
      resolve(outputPath);
    });
  });
}
