jest.mock('../../src/middlewares/authenticate', () => (req, res, next) => {
  req.user = { id: 'officer-id', role: 'officer', level: 1 };
  next();
});

jest.mock('../../src/modules/grievances/grievances.service', () => ({
  startReview: jest.fn(),
}));

const request = require('supertest');
const app = require('../../src/app');
const grievancesService = require('../../src/modules/grievances/grievances.service');

describe('POST /api/grievances/:id/start-review', () => {
  test('starts review for an acknowledged grievance', async () => {
    const result = { id: '297cb14f-c325-4f2e-90e9-f880bf123456', status: 'Under review' };
    grievancesService.startReview.mockResolvedValue(result);

    const response = await request(app)
      .post(`/api/grievances/${result.id}/start-review`)
      .expect(200);

    expect(response.body.data).toEqual(result);
    expect(grievancesService.startReview).toHaveBeenCalledWith(
      result.id,
      expect.objectContaining({ id: 'officer-id', role: 'officer' })
    );
  });
});
