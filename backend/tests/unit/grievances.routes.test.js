jest.mock('../../src/middlewares/authenticate', () => (req, res, next) => {
  req.user = {
    id: 'contractor-id',
    role: 'contractor',
    company_id: 'company-id',
  };
  next();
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

const request = require('supertest');
const app = require('../../src/app');
const grievancesService = require('../../src/modules/grievances/grievances.service');
const notificationsService = require('../../src/modules/notifications/notifications.service');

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
