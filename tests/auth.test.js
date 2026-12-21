const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../src/index');
const { getJwtSecret } = require('../src/middleware/auth');

describe('Seguridad JWT, Roles y Errores Globales', () => {
  const tokenOperador = jwt.sign(
    { sub: 10, email: 'op@plantaflow.cl', rol: 'OPERADOR', nombre: 'Operador Test' },
    getJwtSecret(),
    { expiresIn: '1h' }
  );

  const tokenAdmin = jwt.sign(
    { sub: 1, email: 'admin@plantaflow.cl', rol: 'ADMIN', nombre: 'Admin Test' },
    getJwtSecret(),
    { expiresIn: '1h' }
  );

  test('GET /api/auth/me sin token responde 401', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.statusCode).toBe(401);
  });

  test('GET /api/auth/me con token válido responde 200 con datos del usuario', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${tokenAdmin}`);
    expect(res.statusCode).toBe(200);
    expect(res.body.usuario.rol).toBe('ADMIN');
  });

  test('PATCH /api/produccion/999/anular sin token responde 401', async () => {
    const res = await request(app).patch('/api/produccion/999/anular');
    expect(res.statusCode).toBe(401);
  });

  test('PATCH /api/produccion/999/anular con rol OPERADOR responde 403', async () => {
    const res = await request(app)
      .patch('/api/produccion/999/anular')
      .set('Authorization', `Bearer ${tokenOperador}`);
    expect(res.statusCode).toBe(403);
    expect(res.body.rol_actual).toBe('OPERADOR');
  });

  test('Ruta inexistente responde 404 en JSON estructurado', async () => {
    const res = await request(app).get('/api/ruta-que-no-existe');
    expect(res.statusCode).toBe(404);
    expect(res.body.error).toBe('Ruta no encontrada');
  });
});

const _pool = require('../src/db');
afterAll(async () => { await _pool.end(); });
