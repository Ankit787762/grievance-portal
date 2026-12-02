jest.mock('../../src/middlewares/authenticate', () => (req, res, next) => {
  req.user = { id: 'admin-id', role: 'admin' };
  next();
});

jest.mock('../../src/modules/packages/packages.service', () => ({
  list: jest.fn(),
  create: jest.fn(),
}));

const request = require('supertest');
const app = require('../../src/app');
const packagesService = require('../../src/modules/packages/packages.service');

describe('/api/packages', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('lists packages for the dropdown', async () => {
    const packages = [{ id: 'package-id', code: 'PKG-1', name: 'Road project' }];
    packagesService.list.mockResolvedValue(packages);

    const response = await request(app).get('/api/packages');

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual(packages);
  });

  test('allows an admin to add a package', async () => {
    const packageRecord = { id: 'package-id', code: 'PKG-1', name: 'Road project' };
    packagesService.create.mockResolvedValue(packageRecord);

    const response = await request(app)
      .post('/api/packages')
      .send({ code: 'pkg-1', name: 'Road project' });

    expect(response.status).toBe(201);
    expect(response.body.data).toEqual(packageRecord);
    expect(packagesService.create).toHaveBeenCalledWith(
      { code: 'PKG-1', name: 'Road project' },
      'admin-id'
    );
  });
});
