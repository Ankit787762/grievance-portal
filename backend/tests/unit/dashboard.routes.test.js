jest.mock('../../src/middlewares/authenticate', () => (req, res, next) => {
  req.user = { id: 'officer-id', role: 'officer', level: 1 };
  next();
});

jest.mock('pdfkit', () => jest.fn());
jest.mock('../../src/modules/dashboard/dashboard.service', () => ({
  get: jest.fn(),
}));

const request = require('supertest');
const app = require('../../src/app');
const dashboardService = require('../../src/modules/dashboard/dashboard.service');

describe('GET /api/dashboard', () => {
  test('returns dashboard metrics for an authenticated officer', async () => {
    const dashboard = {
      open_by_level: [{ level: 1, count: 2 }],
      open_by_category: [],
      avg_resolution_days: 4.5,
      breached_count: 0,
      breach_rate: [],
      ageing: [],
    };
    dashboardService.get.mockResolvedValue(dashboard);

    const response = await request(app).get('/api/dashboard').expect(200);

    expect(response.body.data).toEqual(dashboard);
    expect(dashboardService.get).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'officer-id', role: 'officer' })
    );
  });
});
