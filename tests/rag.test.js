const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../src/index');
const { getJwtSecret } = require('../src/middleware/auth');
const { chunkText } = require('../src/rag/chunker');

describe('Motor RAG (Chunking, Seguridad y Validaciones)', () => {
  const tokenOperador = jwt.sign(
    { sub: 10, email: 'op@plantaflow.cl', rol: 'OPERADOR', nombre: 'Operador Test' },
    getJwtSecret(),
    { expiresIn: '1h' }
  );

  test('chunkText divide texto largo en múltiples fragmentos con contenido', () => {
    const textoLargo = Array(15).fill('Receta de marinado estándar con control de temperatura a 4 grados Celsius y trazabilidad completa.').join('\n\n');
    const chunks = chunkText(textoLargo, { maxChars: 250, overlap: 40 });
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks[0].length).toBeLessThanOrEqual(250);
  });

  test('POST /api/conocimiento/ingestar sin token responde 401', async () => {
    const res = await request(app)
      .post('/api/conocimiento/ingestar')
      .send({ titulo: 'Ficha', contenido: 'Prueba' });
    expect(res.statusCode).toBe(401);
  });

  test('POST /api/conocimiento/ingestar con rol OPERADOR responde 403', async () => {
    const res = await request(app)
      .post('/api/conocimiento/ingestar')
      .set('Authorization', `Bearer ${tokenOperador}`)
      .send({ titulo: 'Ficha', contenido: 'Prueba' });
    expect(res.statusCode).toBe(403);
  });

  test('POST /api/conocimiento/buscar sin consulta responde 400', async () => {
    const res = await request(app).post('/api/conocimiento/buscar').send({});
    expect(res.statusCode).toBe(400);
  });
  test('POST /api/conocimiento/preguntar sin pregunta responde 400', async () => {
    const res = await request(app).post('/api/conocimiento/preguntar').send({});
    expect(res.statusCode).toBe(400);
  });
});

const _pool = require('../src/db');
afterAll(async () => { await _pool.end(); });
