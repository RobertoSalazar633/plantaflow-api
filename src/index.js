const express = require('express');
const cors = require('cors');
require('dotenv').config();
const pool = require('./db');

const app = express();
app.use(cors());
app.use(express.json());
const { requestLogger, notFoundHandler, errorHandler } = require('./middleware/logger');
app.use(requestLogger);
const swaggerUi = require('swagger-ui-express');
const swaggerSpec = require('./swagger');

swaggerSpec.components = swaggerSpec.components || {};
swaggerSpec.components.securitySchemes = {
  ...(swaggerSpec.components.securitySchemes || {}),
  bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' }
};
swaggerSpec.paths = swaggerSpec.paths || {};
swaggerSpec.paths['/api/auth/register'] = {
  post: {
    tags: ['Autenticación'],
    summary: 'Registra un usuario (ADMIN u OPERADOR)',
    requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', properties: { nombre: { type: 'string' }, email: { type: 'string' }, password: { type: 'string' }, rol: { type: 'string', enum: ['ADMIN', 'OPERADOR'] } } } } } },
    responses: { 201: { description: 'Usuario creado' }, 409: { description: 'Email duplicado' } }
  }
};
swaggerSpec.paths['/api/auth/login'] = {
  post: {
    tags: ['Autenticación'],
    summary: 'Inicia sesión y obtiene token JWT',
    requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', properties: { email: { type: 'string' }, password: { type: 'string' } } } } } },
    responses: { 200: { description: 'Token JWT generado' }, 401: { description: 'Credenciales inválidas' } }
  }
};
swaggerSpec.paths['/api/auth/me'] = {
  get: {
    tags: ['Autenticación'],
    summary: 'Devuelve el usuario autenticado',
    security: [{ bearerAuth: [] }],
    responses: { 200: { description: 'Perfil del token' }, 401: { description: 'No autenticado' } }
  }
};
if (swaggerSpec.paths['/api/produccion/{id}/anular']?.patch) {
  swaggerSpec.paths['/api/produccion/{id}/anular'].patch.security = [{ bearerAuth: [] }];
}

swaggerSpec.paths['/api/conocimiento'] = {
  get: {
    tags: ['Conocimiento IA (RAG)'],
    summary: 'Lista documentos técnicos y recetas vectorizadas',
    responses: { 200: { description: 'Lista de documentos' } }
  }
};
swaggerSpec.paths['/api/conocimiento/ingestar'] = {
  post: {
    tags: ['Conocimiento IA (RAG)'],
    summary: 'Ingesta y vectoriza una ficha técnica, receta o procedimiento (solo ADMIN)',
    security: [{ bearerAuth: [] }],
    requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', properties: { titulo: { type: 'string' }, categoria: { type: 'string' }, fuente: { type: 'string' }, contenido: { type: 'string' } } } } } },
    responses: { 201: { description: 'Documento vectorizado' }, 401: { description: 'No autenticado' }, 403: { description: 'Requiere rol ADMIN' } }
  }
};
swaggerSpec.paths['/api/conocimiento/buscar'] = {
  post: {
    tags: ['Conocimiento IA (RAG)'],
    summary: 'Búsqueda semántica híbrida sobre fichas técnicas y recetas',
    requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', properties: { consulta: { type: 'string' }, categoria: { type: 'string' }, limite: { type: 'integer' } } } } } },
    responses: { 200: { description: 'Fragmentos más relevantes con score híbrido' } }
  }
};

swaggerSpec.paths['/api/conocimiento/preguntar'] = {
  post: {
    tags: ['Conocimiento IA (RAG)'],
    summary: 'Asistente IA: responde preguntas técnicas usando búsqueda híbrida + Gemini 4 Neon con citas',
    requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', properties: { pregunta: { type: 'string' }, categoria: { type: 'string' }, limite: { type: 'integer' } } } } } },
    responses: { 200: { description: 'Respuesta generada con fuentes citadas' }, 400: { description: 'Pregunta faltante' } }
  }
};
app.use('/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
app.get('/docs.json', (req, res) => res.json(swaggerSpec));

app.get('/health', async (req, res) => {
  try {
    const r = await pool.query('SELECT NOW() AS hora_servidor');
    res.json({ status: 'ok', service: 'plantaflow-api', database: 'connected', timestamp: r.rows[0].hora_servidor });
  } catch (err) {
    res.status(500).json({ status: 'error', database: 'disconnected', error: err.message });
  }
});

app.use('/api/auth', require('./auth'));
app.use('/api/recepciones', require('./recepciones'));
app.use('/api/pautas', require('./pautas'));
app.use('/api/produccion', require('./produccion'));
app.use('/api/trazabilidad', require('./trazabilidad'));
app.use('/api/documentos', require('./documentos'));
app.use('/api/alertas', require('./alertas'));
app.use('/api/camaras', require('./camaras'));
app.use('/api/despachos', require('./despachos'));
app.use('/api/conocimiento', require('./conocimiento'));

app.use(notFoundHandler);
app.use(errorHandler);

const PORT = process.env.PORT || 8080;
if (require.main === module) {
  app.listen(PORT, () => console.log(`PlantaFlow API escuchando en http://localhost:${PORT}`));
}

module.exports = app;
