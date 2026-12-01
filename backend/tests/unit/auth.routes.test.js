jest.mock('../../src/modules/auth/auth.service', () => ({
  register: jest.fn(),
  login: jest.fn(),
}));

jest.mock('../../src/middlewares/authenticate', () => (req, res, next) => {
  req.user = { id: 'user-id', name: 'Taylor', email: 'taylor@example.com', role: 'contractor' };
  next();
});

const request = require('supertest');
const app = require('../../src/app');
const authService = require('../../src/modules/auth/auth.service');

describe('POST /api/auth/register', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('creates an account and returns the token and user', async () => {
    const result = {
      token: 'signed-token',
      user: { id: 'user-id', name: 'Taylor', email: 'taylor@example.com', role: 'contractor' },
    };
    authService.register.mockResolvedValue(result);

    const response = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Taylor',
        company_name: 'Example Co',
        email: 'TAYLOR@example.com',
        password: 'secure-pass',
      });

    expect(response.status).toBe(201);
    expect(response.body.data).toEqual(result);
    expect(authService.register).toHaveBeenCalledWith({
      name: 'Taylor',
      company_name: 'Example Co',
      email: 'taylor@example.com',
      password: 'secure-pass',
    });
  });

  describe('POST /api/auth/login', () => {
    beforeEach(() => {
      jest.clearAllMocks();
    });

    test('returns a token and user for valid credentials', async () => {
      const result = {
        token: 'signed-token',
        user: { id: 'user-id', name: 'Taylor', email: 'taylor@example.com', role: 'contractor' },
      };
      authService.login.mockResolvedValue(result);

      const response = await request(app)
        .post('/api/auth/login')
        .send({ email: 'TAYLOR@example.com', password: 'secure-pass', role: 'contractor' });

      expect(response.status).toBe(200);
      expect(response.body.data).toEqual(result);
      expect(authService.login).toHaveBeenCalledWith({
        email: 'taylor@example.com',
        password: 'secure-pass',
        role: 'contractor',
      });
    });
  });

  describe('GET /api/auth/me', () => {
    test('returns the authenticated user', async () => {
      const response = await request(app).get('/api/auth/me');

      expect(response.status).toBe(200);
      expect(response.body.data).toEqual({
        id: 'user-id',
        name: 'Taylor',
        email: 'taylor@example.com',
        role: 'contractor',
      });
    });
  });

  test('rejects invalid input without calling the registration service', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({ name: '', company_name: 'Example Co', email: 'not-an-email', password: 'short' });

    expect(response.status).toBe(400);
    expect(authService.register).not.toHaveBeenCalled();
  });

  test('rate-limits repeated login attempts', async () => {
    const responses = [];
    for (let attempt = 0; attempt < 12; attempt += 1) {
      responses.push(await request(app)
        .post('/api/auth/login')
        .send({ email: 'person@example.com', password: 'wrong-password' }));
    }

    expect(responses.some((response) => response.status === 429)).toBe(true);
  });
});
