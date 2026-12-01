jest.mock('../../src/middlewares/authenticate', () => (req, res, next) => {
  req.user = { id: 'admin-id', role: 'admin' };
  next();
});

jest.mock('../../src/modules/audit/audit.service', () => ({
  list: jest.fn(),
  record: jest.fn(),
}));

jest.mock('../../src/modules/holidays/holidays.service', () => ({
  list: jest.fn(),
  create: jest.fn(),
  remove: jest.fn(),
}));

jest.mock('../../src/modules/leaves/leaves.service', () => ({
  list: jest.fn(),
  create: jest.fn(),
  remove: jest.fn(),
}));

const request = require('supertest');
const app = require('../../src/app');
const auditService = require('../../src/modules/audit/audit.service');
const holidaysService = require('../../src/modules/holidays/holidays.service');
const leavesService = require('../../src/modules/leaves/leaves.service');

describe('admin management APIs', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('lists holidays for an authenticated user', async () => {
    const holidays = [{ id: 'holiday-id', holiday_date: '2026-12-14', name: 'Holiday' }];
    holidaysService.list.mockResolvedValue(holidays);

    const response = await request(app).get('/api/holidays').expect(200);

    expect(response.body.data).toEqual(holidays);
  });

  test('creates and removes holidays as an admin', async () => {
    const holiday = {
      id: '8a53073c-3a85-4fc6-9e40-7f6f7a10d881',
      holiday_date: '2026-12-14',
      name: 'Holiday',
    };
    holidaysService.create.mockResolvedValue(holiday);
    holidaysService.remove.mockResolvedValue({ id: holiday.id });

    const created = await request(app)
      .post('/api/holidays')
      .send({ holiday_date: holiday.holiday_date, name: holiday.name })
      .expect(201);
    await request(app).delete(`/api/holidays/${holiday.id}`).expect(200);

    expect(created.body.data).toEqual(holiday);
    expect(holidaysService.create).toHaveBeenCalledWith(
      { holiday_date: holiday.holiday_date, name: holiday.name },
      'admin-id'
    );
    expect(holidaysService.remove).toHaveBeenCalledWith(holiday.id, 'admin-id');
  });

  test('lists audit entries with the validated default limit', async () => {
    auditService.list.mockResolvedValue([]);

    await request(app).get('/api/audit').expect(200);

    expect(auditService.list).toHaveBeenCalledWith(100);
  });

  test('lists, creates, and removes leave records as an admin', async () => {
    const leave = {
      id: 'b99d5a5a-839b-4367-b7e8-c0665617c242',
      user_id: '0593de3b-26ae-4a80-a95a-c4d7944910c8',
      alternate_id: 'cddc6a2a-a089-48a8-827c-02f7842df75f',
      start_date: '2026-12-01',
      end_date: '2026-12-03',
    };
    leavesService.list.mockResolvedValue([leave]);
    leavesService.create.mockResolvedValue(leave);
    leavesService.remove.mockResolvedValue({ id: leave.id });

    const list = await request(app).get('/api/leaves').expect(200);
    const { id, ...input } = leave;
    const created = await request(app).post('/api/leaves').send(input).expect(201);
    await request(app).delete(`/api/leaves/${leave.id}`).expect(200);

    expect(list.body.data).toEqual([leave]);
    expect(created.body.data).toEqual(leave);
    expect(leavesService.create).toHaveBeenCalledWith(
      input,
      'admin-id'
    );
    expect(leavesService.remove).toHaveBeenCalledWith(leave.id, 'admin-id');
  });

  test('rejects invalid leave dates before calling the service', async () => {
    await request(app)
      .post('/api/leaves')
      .send({
        user_id: '0593de3b-26ae-4a80-a95a-c4d7944910c8',
        alternate_id: 'cddc6a2a-a089-48a8-827c-02f7842df75f',
        start_date: '2026-12-04',
        end_date: '2026-12-03',
      })
      .expect(400);

    expect(leavesService.create).not.toHaveBeenCalled();
  });
});
