const jwt = require('jsonwebtoken');
const request = require('supertest');
const ExcelJS = require('exceljs');
const database = require('./helpers');

const { enabled, pool } = database;
const databaseTest = enabled ? test : test.skip;
const jwtSecret = 'integration-test-secret-only';

function parseBinary(response, callback) {
  const chunks = [];
  response.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
  response.on('end', () => callback(null, Buffer.concat(chunks)));
}

let app;
let contractorId;
let otherCompanyGrievanceId;
let ownCompanyGrievanceId;
let internalAttachmentId;
const privateNoteText = 'PRIVATE_INTERNAL_NOTE_MUST_NEVER_LEAK';
const privateFileName = 'private_internal_attachment.pdf';

function tokenFor(userId) {
  return jwt.sign({ sub: userId }, jwtSecret);
}

beforeAll(async () => {
  if (!enabled) return;
  process.env.JWT_SECRET = jwtSecret;
  await database.resetDatabase();

  const contractorCompanyId = await database.createCompany('Privacy Test Contractor');
  const otherCompanyId = await database.createCompany('Other Privacy Test Contractor');
  contractorId = await database.createUser({
    name: 'Contractor A',
    email: 'privacy-a@example.test',
    role: 'contractor',
    companyId: contractorCompanyId,
  });
  const otherContractorId = await database.createUser({
    name: 'Contractor B',
    email: 'privacy-b@example.test',
    role: 'contractor',
    companyId: otherCompanyId,
  });
  const officerId = await database.createUser({
    name: 'Assigned Officer',
    email: 'privacy-officer@example.test',
    role: 'officer',
    level: 1,
  });
  const packageId = await database.createPackage('PRIVACY-01');
  const now = new Date('2026-12-10T12:30:00.000Z');
  const deadline = new Date('2026-12-17T12:30:00.000Z');
  const otherOfficers = [officerId, null, null];
  const otherGrievance = await database.createTestGrievance({
    companyId: otherCompanyId,
    raisedBy: otherContractorId,
    packageId,
    officers: otherOfficers,
    submittedAt: now,
    ackDueAt: new Date('2026-12-12T12:30:00.000Z'),
    deadline,
  });
  otherCompanyGrievanceId = otherGrievance.id;
  const ownGrievance = await database.createTestGrievance({
    companyId: contractorCompanyId,
    raisedBy: contractorId,
    packageId,
    officers: otherOfficers,
    submittedAt: now,
    ackDueAt: new Date('2026-12-12T12:30:00.000Z'),
    deadline,
  });
  ownCompanyGrievanceId = ownGrievance.id;

  const note = await pool.query(
    `INSERT INTO internal_notes (grievance_id, author_id, body)
     VALUES ($1, $2, $3) RETURNING id`,
    [ownCompanyGrievanceId, officerId, privateNoteText]
  );
  const attachment = await pool.query(
    `INSERT INTO attachments
       (grievance_id, note_id, is_internal, uploaded_by, file_name, mime_type, size_bytes, url, public_id)
     VALUES ($1, $2, TRUE, $3, $4, 'application/pdf', 32, 'local://internal/private.pdf', 'internal/private.pdf')
     RETURNING id`,
    [ownCompanyGrievanceId, note.rows[0].id, officerId, privateFileName]
  );
  internalAttachmentId = attachment.rows[0].id;
  app = require('../../src/app');
});

afterAll(async () => {
  if (enabled) await database.closeDatabase();
});

describe('contractor privacy boundaries', () => {
  databaseTest('cannot retrieve another company grievance by direct API request', async () => {
    await request(app)
      .get(`/api/grievances/${otherCompanyGrievanceId}`)
      .set('Authorization', `Bearer ${tokenFor(contractorId)}`)
      .expect(404);
  });

  databaseTest('does not receive internal notes or attachments for its own grievance', async () => {
    const response = await request(app)
      .get(`/api/grievances/${ownCompanyGrievanceId}`)
      .set('Authorization', `Bearer ${tokenFor(contractorId)}`)
      .expect(200);

    expect(response.body.data.notes).toEqual([]);
    expect(response.body.data.attachments).not.toContainEqual(
      expect.objectContaining({ is_internal: true })
    );
    expect(JSON.stringify(response.body)).not.toContain(privateNoteText);
    expect(JSON.stringify(response.body)).not.toContain(privateFileName);
  });

  databaseTest('cannot download an internal attachment or create an internal note', async () => {
    const download = await request(app)
      .get(`/api/grievances/${ownCompanyGrievanceId}/attachments/${internalAttachmentId}/download`)
      .set('Authorization', `Bearer ${tokenFor(contractorId)}`)
      .expect(404);
    expect(download.text).not.toContain(privateFileName);

    await request(app)
      .post(`/api/grievances/${ownCompanyGrievanceId}/notes`)
      .set('Authorization', `Bearer ${tokenFor(contractorId)}`)
      .send({ body: 'Attempt to add a private note' })
      .expect(403);
  });

  databaseTest('cannot read internal note audit details', async () => {
    await request(app)
      .get('/api/audit')
      .set('Authorization', `Bearer ${tokenFor(contractorId)}`)
      .expect(403);
  });

  databaseTest('does not include private note content in the contractor Excel register export', async () => {
    const response = await request(app)
      .get('/api/grievances/export')
      .buffer(true)
      .parse(parseBinary)
      .set('Authorization', `Bearer ${tokenFor(contractorId)}`)
      .expect(200);

    expect(response.headers['content-type']).toContain(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(response.body);
    const exportedValues = workbook.worksheets
      .flatMap((sheet) => sheet.getSheetValues())
      .flat()
      .join(' ');
    expect(exportedValues).not.toContain(privateNoteText);
    expect(exportedValues).not.toContain(privateFileName);
  });
});
