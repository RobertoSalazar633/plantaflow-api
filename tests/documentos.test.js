const request = require('supertest');
const app = require('../src/index');

describe('Resiliencia y Seguridad de Documentos OC (/api/documentos)', () => {
  test('POST /api/documentos/procesar-oc sin x-webhook-secret devuelve 401', async () => {
    const res = await request(app)
      .post('/api/documentos/procesar-oc')
      .send({ texto_documento: 'OC 4501 Cliente Agrosuper 500 kg Trutro Entero' });
    expect(res.statusCode).toBe(401);
  });

  test('POST /api/documentos/procesar-oc sin texto_documento devuelve 400', async () => {
    const res = await request(app)
      .post('/api/documentos/procesar-oc')
      .set('x-webhook-secret', process.env.N8N_WEBHOOK_SECRET || 'plantaflow-n8n-dev-secret')
      .send({});
    expect(res.statusCode).toBe(400);
  });
});
