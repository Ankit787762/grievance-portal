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
    const items = await grievancesService.list(req.user, req.query.status);
    res.json({ data: { items } });
  } catch (err) {
    next(err);
  }
}

async function exportRegister(req, res, next) {
  try {
    const items = await grievancesService.list(req.user);
    const columns = [
      ['Grievance number', 'grievance_no'],
      ['Subject', 'subject'],
      ['Category', 'category'],
      ['Status', 'status'],
      ['Level', 'current_level'],
      ['Company', 'company_name'],
      ['Assigned officer', 'current_officer_name'],
      ['Submitted', 'submitted_at'],
      ['Current deadline', 'current_deadline'],
    ];
    const escape = (value) => {
      const text = String(value ?? '');
      const safe = /^[\s]*[=+\-@]/.test(text) ? `'${text}` : text;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const csv = [
      columns.map(([label]) => escape(label)).join(','),
      ...items.map((item) => columns.map(([, key]) => escape(item[key])).join(',')),
    ].join('\r\n');
    res.status(200);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="grievance-register.csv"');
    res.send(`\uFEFF${csv}`);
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
    const items = await grievancesService.duplicates(req.query, req.user);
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
  requestInfo, resolve, addNote, reply, accept, reopen,
};
