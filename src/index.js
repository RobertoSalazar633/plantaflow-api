const express = require('express');
const cors = require('cors');
require('dotenv').config();
const pool = require('./db');

const app = express();
app.use(cors());
app.use(express.json());
const swaggerUi = require('swagger-ui-express');
const swaggerSpec = require('./swagger');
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

app.use('/api/recepciones', require('./recepciones'));
app.use('/api/pautas', require('./pautas'));
app.use('/api/produccion', require('./produccion'));
app.use('/api/trazabilidad', require('./trazabilidad'));
app.use('/api/camaras', require('./camaras'));
app.use('/api/despachos', require('./despachos'));

const PORT = process.env.PORT || 8080;
if (require.main === module) {
  app.listen(PORT, () => console.log(`PlantaFlow API escuchando en http://localhost:${PORT}`));
}

module.exports = app;
