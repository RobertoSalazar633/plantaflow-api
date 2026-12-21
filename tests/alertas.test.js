const request = require('supertest');
const app = require('../src/index');

describe('Seguridad de Webhooks n8n (/api/alertas)', () => {
  test('GET /api/alertas/quiebre-stock sin x-webhook-secret devuelve 401', async () => {
    const res = await request(app).get('/api/alertas/quiebre-stock');
    expect(res.statusCode).toBe(401);
    expect(res.body).toHaveProperty('error');
  });
});
