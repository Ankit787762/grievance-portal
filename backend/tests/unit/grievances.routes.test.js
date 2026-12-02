const https = require('https');
const { EventEmitter } = require('events');
const { PassThrough } = require('stream');
const ExcelJS = require('exceljs');

function parseBinary(response, callback) {
  const chunks = [];
  response.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
  response.on('end', () => callback(null, Buffer.concat(chunks)));
}

jest.mock('../../src/middlewares/authenticate', () => (req, res, next) => {
  req.user = {
    id: 'contractor-id',
    role: 'contractor',
    company_id: 'company-id',
  };
  next();
});

jest.mock('pdfkit', () => {
  const { EventEmitter } = require('events');
  return class MockPDFDocument extends EventEmitter {
    fontSize() { return this; }
    font() { return this; }
    text() { return this; }
    moveDown() { return this; }
    moveTo() { return this; }
    lineTo() { return this; }
    strokeColor() { return this; }
    stroke() { return this; }
    fillColor() { return this; }
    end() {
      this.emit('data', Buffer.from('%PDF-1.4 test'));
      this.emit('end');
    }
  };
});

jest.mock('../../src/modules/grievances/grievances.service', () => ({
  create: jest.fn(),
  list: jest.fn(),
  get: jest.fn(),
  duplicates: jest.fn(),
}));

jest.mock('../../src/modules/notifications/notifications.service', () => ({
  list: jest.fn(),
  markRead: jest.fn(),
}));

jest.mock('../../src/modules/attachments/attachments.service', () => ({
  add: jest.fn(),
  getDownload: jest.fn(),
}));

jest.mock('../../src/config/fileStorage', () => ({
  mode: 'cloudinary',
  streamLocal: jest.fn(),
}));

const request = require('supertest');
const app = require('../../src/app');
const grievancesService = require('../../src/modules/grievances/grievances.service');
const notificationsService = require('../../src/modules/notifications/notifications.service');
const attachmentsService = require('../../src/modules/attachments/attachments.service');

describe('grievance and notification API routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('accepts a contractor grievance submission', async () => {
    const grievance = { id: 'grievance-id', grievance_no: 'GRV-2026-000001' };
    grievancesService.create.mockResolvedValue(grievance);

    const response = await request(app)
      .post('/api/grievances')
      .send({
        package_id: '297cb14f-c325-4f2e-90e9-f880bf123456',
        category: 'payment_delay',
        subject: 'Unpaid running bill',
        description: 'The running bill is overdue.',
      });

    expect(response.status).toBe(201);
    expect(response.body.data).toEqual(grievance);
  });

  test('downloads an acknowledgement PDF for an accessible grievance', async () => {
    grievancesService.get.mockResolvedValue({
      grievance: {
        grievance_no: 'GRV-2026-000001',
        subject: 'Unpaid running bill',
        description: 'The running bill is overdue.',
        category: 'payment_delay',
        status: 'Submitted',
        current_level: 1,
        submitted_at: new Date('2026-12-01T07:58:00.000Z'),
        current_deadline: new Date('2026-12-10T12:30:00.000Z'),
        company_name: 'Example Company',
      },
    });

    const response = await request(app)
      .get('/api/grievances/297cb14f-c325-4f2e-90e9-f880bf123456/acknowledgement')
      .expect(200)
      .expect('Content-Type', 'application/pdf')
      .expect('Content-Disposition', /GRV-2026-000001-acknowledgement\.pdf/);

    expect(response.body).toBeInstanceOf(Buffer);
    expect(response.body.subarray(0, 5).toString()).toBe('%PDF-');
    expect(grievancesService.get).toHaveBeenCalledWith(
      '297cb14f-c325-4f2e-90e9-f880bf123456',
      expect.objectContaining({ id: 'contractor-id' })
    );
  });

  test('rejects malformed grievance IDs before accessing grievance data', async () => {
    const response = await request(app)
      .get('/api/grievances/not-a-uuid')
      .expect(400);

    expect(response.body.error).toBeTruthy();
    expect(grievancesService.get).not.toHaveBeenCalled();
  });

  test('exports the current user grievance register as an Excel workbook', async () => {
    grievancesService.list.mockResolvedValue([{
      grievance_no: 'GRV-2026-000001',
      subject: 'Unpaid, "overdue" bill',
      category: 'payment_delay',
      status: 'Submitted',
      current_level: 1,
      company_name: 'Example Company',
      current_officer_name: 'Officer Name',
      submitted_at: '2026-12-01T07:58:00.000Z',
      current_deadline: '2026-12-10T12:30:00.000Z',
    }]);

    const response = await request(app)
      .get('/api/grievances/export')
      .buffer(true)
      .parse(parseBinary)
      .expect(200)
      .expect('Content-Type', /spreadsheetml\.sheet/)
      .expect('Content-Disposition', /grievance-register\.xlsx/);

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(response.body);
    expect(workbook.getWorksheet('Grievance register').getCell('B2').value)
      .toBe('Unpaid, "overdue" bill');
    expect(grievancesService.list).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'contractor-id' })
    );
  });

  test('accepts attachment uploads through the authenticated grievance route', async () => {
    const attachment = { id: 'attachment-id', file_name: 'evidence.pdf', is_internal: false };
    attachmentsService.add.mockResolvedValue([attachment]);

    const response = await request(app)
      .post('/api/grievances/297cb14f-c325-4f2e-90e9-f880bf123456/attachments')
      .field('internal', 'false')
      .attach('files', Buffer.from('sample PDF'), {
        filename: 'evidence.pdf',
        contentType: 'application/pdf',
      })
      .expect(201);

    expect(response.body.data.items).toEqual([attachment]);
    expect(attachmentsService.add).toHaveBeenCalledWith(
      '297cb14f-c325-4f2e-90e9-f880bf123456',
      expect.arrayContaining([expect.objectContaining({ originalname: 'evidence.pdf' })]),
      expect.objectContaining({ internal: false }),
      expect.objectContaining({ id: 'contractor-id' })
    );
  });

  test('previews an allowed attachment through the authenticated route', async () => {
    attachmentsService.getDownload.mockResolvedValue({
      url: 'https://res.cloudinary.com/example/image/upload/evidence.pdf',
      file_name: 'evidence.pdf',
      mime_type: 'application/pdf',
      is_internal: false,
    });
    const get = jest.spyOn(https, 'get').mockImplementation((url, callback) => {
      const request = new EventEmitter();
      process.nextTick(() => {
        const upstream = new PassThrough();
        upstream.statusCode = 200;
        upstream.headers = {};
        callback(upstream);
        upstream.end(Buffer.from('%PDF-1.4 test'));
      });
      return request;
    });

    try {
      const response = await request(app)
        .get('/api/grievances/297cb14f-c325-4f2e-90e9-f880bf123456/attachments/197cb14f-c325-4f2e-90e9-f880bf123456/preview')
        .expect(200)
        .expect('Content-Type', 'application/pdf')
        .expect('Content-Disposition', /inline/);

      expect(response.body.subarray(0, 5).toString()).toBe('%PDF-');
      expect(attachmentsService.getDownload).toHaveBeenCalledWith(
        '297cb14f-c325-4f2e-90e9-f880bf123456',
        '197cb14f-c325-4f2e-90e9-f880bf123456',
        expect.objectContaining({ id: 'contractor-id' })
      );
    } finally {
      get.mockRestore();
    }
  });

  test('rejects inline preview for office documents', async () => {
    attachmentsService.getDownload.mockResolvedValue({
      url: 'https://res.cloudinary.com/example/raw/upload/evidence.docx',
      file_name: 'evidence.docx',
      mime_type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      is_internal: false,
    });

    const response = await request(app)
      .get('/api/grievances/297cb14f-c325-4f2e-90e9-f880bf123456/attachments/197cb14f-c325-4f2e-90e9-f880bf123456/preview')
      .expect(415);

    expect(response.body.error).toMatch(/Download this attachment instead/);
  });

  test('returns only the current user notification list', async () => {
    notificationsService.list.mockResolvedValue([]);

    const response = await request(app).get('/api/notifications');

    expect(response.status).toBe(200);
    expect(response.body.data.items).toEqual([]);
    expect(notificationsService.list).toHaveBeenCalledWith('contractor-id');
  });

  test('marks a notification read only through its authenticated endpoint', async () => {
    const notification = { id: '297cb14f-c325-4f2e-90e9-f880bf123456', is_read: true };
    notificationsService.markRead.mockResolvedValue(notification);

    const response = await request(app)
      .post('/api/notifications/297cb14f-c325-4f2e-90e9-f880bf123456/read');

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual(notification);
    expect(notificationsService.markRead).toHaveBeenCalledWith(notification.id, 'contractor-id');
  });
});
