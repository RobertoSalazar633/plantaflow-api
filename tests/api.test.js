const request = require('supertest');

// Simulamos la conexión a PostgreSQL para que los tests corran rápido y seguros en CI
jest.mock('../src/db', () => ({
  query: jest.fn().mockResolvedValue({
    rows: [{ hora_servidor: '2026-12-21T12:00:00.000Z' }],
  }),
}));

const app = require('../src/index');

describe('PlantaFlow API - Tests de Integración Base', () => {
  test('GET /health debe responder 200 y database connected', async () => {
    const res = await request(app).get('/health');
    expect(res.statusCode).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.service).toBe('plantaflow-api');
    expect(res.body.database).toBe('connected');
  });

  test('GET /docs.json debe exponer la especificación OpenAPI 3.0', async () => {
    const res = await request(app).get('/docs.json');
    expect(res.statusCode).toBe(200);
    expect(res.body.openapi).toBe('3.0.0');
    expect(res.body.info.title).toBe('PlantaFlow API');
    expect(res.body.paths['/health']).toBeDefined();
    expect(res.body.paths['/api/recepciones']).toBeDefined();
  });
});

const _pool = require('../src/db');
afterAll(async () => { if (typeof _pool.end === "function") await _pool.end(); });
