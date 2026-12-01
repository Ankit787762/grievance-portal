jest.mock('../../src/middlewares/authenticate', () => (req, res, next) => {
  req.user = { id: 'admin-id', role: 'admin' };
  next();
});

jest.mock('../../src/modules/testclock/testclock.service', () => ({
  get: jest.fn(),
  update: jest.fn(),
}));

const request = require('supertest');
const app = require('../../src/app');
const testClockService = require('../../src/modules/testclock/testclock.service');

const originalNodeEnv = process.env.NODE_ENV;

describe('/api/test-clock', () => {
  beforeEach(() => {
    process.env.NODE_ENV = 'development';
    jest.clearAllMocks();
  });

  afterAll(() => {
    if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalNodeEnv;
  });

  test('returns current test time and offset to an admin', async () => {
    const clock = { now: '2026-12-01T10:00:00.000Z', offset_ms: 0 };
    testClockService.get.mockResolvedValue(clock);

    const response = await request(app).get('/api/test-clock').expect(200);

    expect(response.body.data).toEqual(clock);
  });

  test('applies a validated clock change as the authenticated admin', async () => {
    const clock = { now: '2026-12-02T10:00:00.000Z', offset_ms: 86400000 };
    testClockService.update.mockResolvedValue(clock);

    const response = await request(app)
      .post('/api/test-clock')
      .send({ advance_ms: 86400000 })
      .expect(200);

    expect(response.body.data).toEqual(clock);
    expect(testClockService.update).toHaveBeenCalledWith(
      { advance_ms: 86400000 },
      'admin-id'
    );
  });

  test('rejects conflicting clock changes', async () => {
    await request(app)
      .post('/api/test-clock')
      .send({ advance_ms: 1000, offset_ms: 1000 })
      .expect(400);

    expect(testClockService.update).not.toHaveBeenCalled();
  });

  test('does not expose the test clock outside development mode', async () => {
    process.env.NODE_ENV = 'production';

    await request(app).get('/api/test-clock').expect(404);
  });
});
