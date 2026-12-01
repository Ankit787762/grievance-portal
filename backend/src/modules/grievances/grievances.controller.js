const grievancesService = require('./grievances.service');

function formatIST(value) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  }).format(value);
}

async function create(req, res, next) {
  try {
    const grievance = await grievancesService.create(req.body, req.user);
    res.status(201).json({ data: grievance });
  } catch (err) {
    next(err);
  }
}

async function list(req, res, next) {
  try {
    const items = await grievancesService.list(req.user, req.validatedQuery.status);
    res.json({ data: { items } });
  } catch (err) {
    next(err);
  }
}

async function exportRegister(req, res, next) {
  try {
    const items = await grievancesService.list(req.user);
    const workbook = new (require('exceljs').Workbook)();
    const sheet = workbook.addWorksheet('Grievance register', {
      views: [{ state: 'frozen', ySplit: 1 }],
    });
    sheet.columns = [
      { header: 'Grievance number', key: 'grievance_no', width: 20 },
      { header: 'Subject', key: 'subject', width: 40 },
      { header: 'Category', key: 'category', width: 26 },
      { header: 'Status', key: 'status', width: 24 },
      { header: 'Level', key: 'current_level', width: 10 },
      { header: 'Company', key: 'company_name', width: 30 },
      { header: 'Assigned officer', key: 'current_officer_name', width: 28 },
      { header: 'Amount involved', key: 'amount_involved', width: 18 },
      { header: 'Related reference', key: 'related_ref', width: 24 },
      { header: 'Submitted', key: 'submitted_at', width: 22 },
      { header: 'Original deadline', key: 'original_deadline', width: 22 },
      { header: 'Current deadline', key: 'current_deadline', width: 22 },
    ];
    items.forEach((item) => sheet.addRow(item));
    sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
    for (const column of ['submitted_at', 'original_deadline', 'current_deadline']) {
      sheet.getColumn(column).numFmt = 'dd mmm yyyy hh:mm';
    }

    const buffer = await workbook.xlsx.writeBuffer();
    res.status(200);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="grievance-register.xlsx"');
    res.send(buffer);
  } catch (err) {
    next(err);
  }
}

async function get(req, res, next) {
  try {
    const grievance = await grievancesService.get(req.params.id, req.user);
    res.json({ data: grievance });
  } catch (err) {
    next(err);
  }
}

async function acknowledgement(req, res, next) {
  try {
    const data = await grievancesService.get(req.params.id, req.user);
    const g = data.grievance || data;
    const PDFDocument = require('pdfkit');
    const doc = new PDFDocument({ size: 'A4', margin: 54 });
    const chunks = [];
    const pdf = new Promise((resolve, reject) => {
      doc.on('data', (chunk) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);
    });

    doc.fontSize(20).font('Helvetica-Bold').text('Grievance Acknowledgement', { align: 'center' });
    doc.moveDown(0.5);
    doc.fontSize(11).font('Helvetica').text('Contractor Redressal System', { align: 'center' });
    doc.moveDown();
    doc.moveTo(54, doc.y).lineTo(541, doc.y).strokeColor('#cbd5e1').stroke();
    doc.moveDown();

    const field = (label, value) => {
      doc.font('Helvetica-Bold').text(`${label}: `, { continued: true });
      doc.font('Helvetica').text(value == null || value === '' ? '—' : String(value));
    };
    field('Grievance number', g.grievance_no);
    field('Subject', g.subject);
    field('Company', g.company_name);
    field('Category', String(g.category || '').replace(/_/g, ' '));
    field('Status', g.status);
    field('Level', g.current_level ? `L${g.current_level}` : '—');
    field('Assigned officer', g.current_officer_name);
    field('Amount involved', g.amount_involved == null ? '—' : `INR ${Number(g.amount_involved).toLocaleString('en-IN')}`);
    field('Reference', g.related_ref);
    field('Submitted', formatIST(g.submitted_at));
    field('Current deadline', formatIST(g.current_deadline));
    doc.moveDown();
    doc.font('Helvetica-Bold').text('Description');
    doc.moveDown(0.3);
    doc.font('Helvetica').text(g.description || '—');
    doc.moveDown();
    doc.fontSize(9).fillColor('#64748b').text(
      'This document confirms receipt of the grievance. Track its progress in the Grievance Portal.',
      { align: 'left' }
    );
    doc.end();

    const buffer = await pdf;
    const fileName = `${String(g.grievance_no || 'grievance').replace(/[^a-zA-Z0-9.-]/g, '_')}-acknowledgement.pdf`;
    res.status(200);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.send(buffer);
  } catch (err) {
    next(err);
  }
}

async function duplicates(req, res, next) {
  try {
    const items = await grievancesService.duplicates(req.validatedQuery, req.user);
    res.json({ data: { items } });
  } catch (err) {
    next(err);
  }
}

async function acknowledge(req, res, next) {
  try {
    res.json({ data: await grievancesService.acknowledge(req.params.id, req.user) });
  } catch (err) { next(err); }
}

async function startReview(req, res, next) {
  try {
    res.json({ data: await grievancesService.startReview(req.params.id, req.user) });
  } catch (err) { next(err); }
}

async function requestInfo(req, res, next) {
  try {
    res.json({ data: await grievancesService.requestInfo(req.params.id, req.body.message, req.user) });
  } catch (err) { next(err); }
}

async function resolve(req, res, next) {
  try {
    res.json({ data: await grievancesService.resolve(req.params.id, req.body.reply, req.user) });
  } catch (err) { next(err); }
}

async function addNote(req, res, next) {
  try {
    res.json({ data: await grievancesService.addNote(req.params.id, req.body.body, req.user) });
  } catch (err) { next(err); }
}

async function reply(req, res, next) {
  try {
    res.json({ data: await grievancesService.reply(req.params.id, req.body.message, req.user) });
  } catch (err) { next(err); }
}

async function accept(req, res, next) {
  try {
    res.json({ data: await grievancesService.accept(req.params.id, req.body, req.user) });
  } catch (err) { next(err); }
}

async function reopen(req, res, next) {
  try {
    res.json({ data: await grievancesService.reopen(req.params.id, req.body.reason, req.user) });
  } catch (err) { next(err); }
}

module.exports = {
  create, list, exportRegister, get, acknowledgement, duplicates, acknowledge,
  startReview, requestInfo, resolve, addNote, reply, accept, reopen,
};
