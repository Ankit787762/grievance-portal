const request = require('supertest');

describe('configured CORS origin', () => {
  const previousNodeEnv = process.env.NODE_ENV;
  const previousCorsOrigin = process.env.CORS_ORIGIN;

  afterAll(() => {
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;
    if (previousCorsOrigin === undefined) delete process.env.CORS_ORIGIN;
    else process.env.CORS_ORIGIN = previousCorsOrigin;
  });

  test('allows the configured origin and rejects other browser origins', async () => {
    process.env.NODE_ENV = 'production';
    process.env.CORS_ORIGIN = 'https://approved.example';
    let app;
    jest.isolateModules(() => {
      app = require('../../src/app');
    });

    await request(app)
      .get('/health')
      .set('Origin', 'https://approved.example')
      .expect(200)
      .expect('Access-Control-Allow-Origin', 'https://approved.example');

    await request(app)
      .get('/health')
      .set('Origin', 'https://unapproved.example')
      .expect(403);
  });
});
