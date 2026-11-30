// The downloadable PDF, designed to match the on-screen document (app/document-sheet.tsx). PDFKit's built-in fonts
// cover English only and it cannot shape Indian scripts, so patient-language text is left to the printed copy
// (Print / Save as PDF), which the browser renders correctly.
import type { Draft, Kind } from './clinical';
import { allergyAlerts, frequencyCode } from './medicines';

export type PdfDocument = {
  kind: Kind; title: string; clinic: string; approved: boolean; languageName?: string; patientLanguageNote?: string;
  details: { patient: string; age: string; date: string; doctor: string; reg?: string; allergies?: string };
  draft: Draft; labels: readonly string[];
};

const TEAL = '#0D9488', INK = '#0F172A', MUTED = '#64748B', LINE = '#E2E8F0', RED = '#B91C1C', AMBER = '#92400E';

export async function downloadDocument(doc: PdfDocument) {
  const { default: PDFDocument } = await import('pdfkit/js/pdfkit.standalone.js');
  const pdf = new PDFDocument({ size: 'A4', margin: 48, bufferPages: true, info: { Title: doc.title, Author: doc.details.doctor || doc.clinic } });
  const parts: Uint8Array<ArrayBuffer>[] = [];
  const finished = new Promise<Blob>((resolve, reject) => {
    pdf.on('data', (chunk: Uint8Array) => parts.push(new Uint8Array(chunk)));
    pdf.on('end', () => resolve(new Blob(parts, { type: 'application/pdf' })));
    pdf.on('error', reject);
  });
  const left = 48, width = pdf.page.width - 96, bottom = pdf.page.height - 120;
  const room = (needed: number) => { if (pdf.y + needed > bottom) pdf.addPage(); };

  // Letterhead
  pdf.rect(0, 0, pdf.page.width, 6).fill(TEAL);
  pdf.font('Helvetica-Bold').fontSize(16).fillColor(INK).text(doc.clinic, left, 30, { width: width * 0.6 });
  pdf.font('Helvetica').fontSize(8.5).fillColor(MUTED).text('Voice-first care · Synthetic demonstration', left, pdf.y + 1, { width: width * 0.6 });
  pdf.font('Helvetica-Bold').fontSize(11).fillColor(INK).text(doc.details.doctor || 'Doctor', left, 31, { width, align: 'right' });
  pdf.font('Helvetica').fontSize(8.5).fillColor(MUTED).text('Reg. No. ' + (doc.details.reg || '-'), left, pdf.y + 1, { width, align: 'right' });
  pdf.moveTo(left, 72).lineTo(left + width, 72).lineWidth(1).strokeColor(LINE).stroke();

  // Title and status
  pdf.font('Helvetica-Bold').fontSize(20).fillColor(INK).text(doc.title, left, 86);
  pdf.font('Helvetica-Bold').fontSize(8.5).fillColor(doc.approved ? TEAL : AMBER)
    .text(doc.approved ? 'REVIEWED BY DOCTOR' : 'DRAFT · NOT YET REVIEWED', left, 93, { width, align: 'right', characterSpacing: 0.6 });

  // Patient strip
  const day = doc.details.date ? new Date(doc.details.date + 'T00:00:00') : new Date();
  const date = Number.isNaN(day.getTime()) ? doc.details.date : day.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  const info: [string, string][] = [['PATIENT', doc.details.patient || '-'], ['AGE', doc.details.age ? doc.details.age + ' y' : '-'], ['DATE', date]];
  if (doc.languageName) info.push(['LANGUAGE', doc.languageName]);
  if (doc.kind === 'prescription') info.push(['ALLERGIES', doc.details.allergies?.trim() || 'None reported']);
  const top = 122, cell = width / info.length;
  pdf.roundedRect(left, top, width, 42, 6).fill('#F8FAFC');
  info.forEach(([label, value], i) => {
    pdf.font('Helvetica-Bold').fontSize(7).fillColor(MUTED).text(label, left + 10 + i * cell, top + 9, { width: cell - 14, characterSpacing: 0.6 });
    pdf.font('Helvetica').fontSize(10).fillColor(INK).text(value, left + 10 + i * cell, top + 21, { width: cell - 14, height: 14, ellipsis: true });
  });
  pdf.y = top + 56;

  // Alerts and points to confirm
  const medicines = doc.draft.medicines.filter((m) => m.name.trim());
  for (const alert of doc.kind === 'prescription' ? allergyAlerts(medicines.map((m) => m.name), doc.details.allergies ?? '') : []) {
    pdf.font('Helvetica-Bold').fontSize(9.5).fillColor(alert.severity === 'error' ? RED : AMBER).text('! ' + alert.message, left, pdf.y, { width });
    pdf.moveDown(0.3);
  }
  if (doc.draft.flags.length) {
    pdf.font('Helvetica-Bold').fontSize(9).fillColor(AMBER).text('To confirm before use', left, pdf.y + 4);
    pdf.font('Helvetica').fontSize(9).fillColor(AMBER).list(doc.draft.flags, { width, bulletRadius: 1.6, textIndent: 10 });
    pdf.moveDown(0.6);
  }

  if (doc.kind === 'prescription') {
    pdf.font('Helvetica-Bold').fontSize(26).fillColor(TEAL).text('Rx', left, pdf.y + 4);
    const cols = [{ h: '#', w: 0.05 }, { h: 'Medicine', w: 0.27 }, { h: 'Dose', w: 0.14 }, { h: 'Frequency', w: 0.2 }, { h: 'Duration', w: 0.14 }, { h: 'Instructions', w: 0.2 }];
    const x = (i: number) => left + cols.slice(0, i).reduce((sum, c) => sum + c.w * width, 0);
    let y = pdf.y + 6;
    pdf.rect(left, y, width, 20).fill('#F1F5F9');
    cols.forEach((c, i) => pdf.font('Helvetica-Bold').fontSize(8).fillColor(MUTED).text(c.h.toUpperCase(), x(i) + 5, y + 6, { width: c.w * width - 8 }));
    y += 20;
    medicines.forEach((m, row) => {
      const code = frequencyCode(m.frequency);
      const cells = [String(row + 1), m.name + (m.strength ? '\n' + m.strength : ''), m.dose || 'confirm', (m.frequency || 'confirm') + (code ? '  [' + code + ']' : ''), m.duration || 'confirm', m.instructions || '-'];
      const h = Math.max(...cells.map((text, i) => pdf.font('Helvetica').fontSize(9.5).heightOfString(text, { width: cols[i]!.w * width - 10 }))) + 14;
      if (y + h > bottom) { pdf.addPage(); y = 60; }
      cells.forEach((text, i) => pdf.font(i === 1 ? 'Helvetica-Bold' : 'Helvetica').fontSize(9.5).fillColor(text === 'confirm' ? AMBER : INK).text(text, x(i) + 5, y + 7, { width: cols[i]!.w * width - 10 }));
      pdf.moveTo(left, y + h).lineTo(left + width, y + h).lineWidth(0.6).strokeColor(LINE).stroke();
      y += h;
    });
    if (!medicines.length) pdf.font('Helvetica-Oblique').fontSize(10).fillColor(MUTED).text('No medicines.', left, y + 8);
    pdf.y = y + 16;
  } else {
    doc.labels.forEach((label, i) => {
      const value = doc.draft.values[i]?.trim();
      room(48);
      pdf.font('Helvetica-Bold').fontSize(10.5).fillColor(TEAL).text(String(i + 1).padStart(2, '0') + '  ' + label, left, pdf.y + 6, { width });
      pdf.font(value ? 'Helvetica' : 'Helvetica-Oblique').fontSize(10.5).fillColor(value ? INK : MUTED).text(value || 'Not documented', left + 22, pdf.y + 3, { width: width - 22, lineGap: 2 });
      const quotes = doc.draft.evidence?.[i] ?? [];
      if (value && quotes.length) pdf.font('Helvetica-Oblique').fontSize(8).fillColor(MUTED).text('Source: ' + quotes.map((q) => '"' + q + '"').join('  ·  '), left + 22, pdf.y + 2, { width: width - 22 });
      pdf.moveDown(0.4);
    });
  }

  if (doc.patientLanguageNote) {
    room(30);
    pdf.font('Helvetica-Oblique').fontSize(9).fillColor(MUTED).text(doc.patientLanguageNote, left, pdf.y + 8, { width });
  }

  // Signature on the last page; footer and page numbers on every page.
  const last = pdf.bufferedPageRange().count - 1;
  pdf.switchToPage(last);
  const signY = pdf.page.height - 108;
  pdf.moveTo(left + width - 180, signY).lineTo(left + width, signY).lineWidth(0.8).strokeColor(INK).stroke();
  pdf.font('Helvetica-Bold').fontSize(9.5).fillColor(INK).text(doc.details.doctor || 'Doctor', left + width - 180, signY + 5, { width: 180, align: 'center' });
  pdf.font('Helvetica').fontSize(8).fillColor(MUTED).text('Signature', left + width - 180, signY + 18, { width: 180, align: 'center' });
  const range = pdf.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    pdf.switchToPage(i);
    // The footer sits below the bottom margin; lift the margin while writing it, or PDFKit starts a new page.
    const margin = pdf.page.margins.bottom;
    pdf.page.margins.bottom = 0;
    pdf.moveTo(left, pdf.page.height - 62).lineTo(left + width, pdf.page.height - 62).lineWidth(0.6).strokeColor(LINE).stroke();
    pdf.font('Helvetica').fontSize(7.5).fillColor(MUTED)
      .text('AI-assisted draft from voice. ' + (doc.approved ? 'Reviewed by the doctor before export.' : 'Must be reviewed by the doctor before use.') + ' Synthetic demonstration: not valid for clinical use.', left, pdf.page.height - 54, { width: width - 60, lineBreak: false });
    pdf.text(`Page ${i - range.start + 1} of ${range.count}`, left, pdf.page.height - 54, { width, align: 'right', lineBreak: false });
    pdf.page.margins.bottom = margin;
  }
  pdf.end();
  const url = URL.createObjectURL(await finished);
  const link = document.createElement('a');
  link.href = url;
  link.download = doc.title.toLowerCase().replace(/[^a-z]+/g, '-') + (doc.details.patient ? '-' + doc.details.patient.toLowerCase().replace(/[^a-z]+/g, '-') : '') + '.pdf';
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
