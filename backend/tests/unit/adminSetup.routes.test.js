jest.mock('../../src/middlewares/authenticate', () => (req, res, next) => {
  req.user = { id: 'admin-id', role: 'admin' };
  next();
});

jest.mock('../../src/modules/users/users.service', () => ({
  list: jest.fn(),
  create: jest.fn(),
  updateActive: jest.fn(),
  listCompanies: jest.fn(),
}));

jest.mock('../../src/modules/routing/routing.service', () => ({
  list: jest.fn(),
  save: jest.fn(),
}));

const request = require('supertest');
const app = require('../../src/app');
const usersService = require('../../src/modules/users/users.service');
const routingService = require('../../src/modules/routing/routing.service');

describe('admin setup APIs', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('creates an officer through the admin users endpoint', async () => {
    const officer = { id: 'officer-id', name: 'Package Engineer', role: 'officer', level: 1 };
    usersService.create.mockResolvedValue(officer);

    const response = await request(app)
      .post('/api/users')
      .send({
        name: 'Package Engineer',
        email: 'engineer@example.com',
        password: 'strong-pass',
        role: 'officer',
        level: 1,
        company_id: null,
      });

    expect(response.status).toBe(201);
    expect(response.body.data).toEqual(officer);
    expect(usersService.create).toHaveBeenCalledWith(expect.objectContaining({
      email: 'engineer@example.com',
      role: 'officer',
      level: 1,
    }), 'admin-id');
  });

  test('saves a package/category officer route', async () => {
    const rule = { package_id: '297cb14f-c325-4f2e-90e9-f880bf123456', category: 'payment_delay', level: 1 };
    routingService.save.mockResolvedValue(rule);

    const response = await request(app)
      .put('/api/routing')
      .send({
        ...rule,
        officer_id: '2a5b138a-0d09-4faf-909b-7ca665880001',
      });

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual(rule);
    expect(routingService.save).toHaveBeenCalledWith(
      expect.objectContaining({ category: 'payment_delay', level: 1 }),
      'admin-id'
    );
  });
});
