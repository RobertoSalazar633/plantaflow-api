const express = require('express');
const pool = require('./db');
const { requireAuth, requireRole } = require('./middleware/auth');
const { chunkText } = require('./rag/chunker');
const { embedText, toPgVector } = require('./rag/embeddings');
const { generateRagAnswer } = require('./rag/generator');
const { obtenerContextoOperativo } = require('./rag/tools');

const router = express.Router();

// GET /api/conocimiento - Resumen de documentos ingestados
router.get('/', async (_req, res) => {
  try {
    const { rows } = await pool.query(`
      SELECT titulo, categoria, fuente, COUNT(*)::int AS chunks, MAX(created_at) AS ultima_actualizacion
      FROM documentos_conocimiento
      GROUP BY titulo, categoria, fuente
      ORDER BY ultima_actualizacion DESC
    `);
    return res.json({ documentos: rows, total: rows.length });
  } catch (err) {
    return res.status(500).json({ error: 'Error al listar conocimiento', detalle: err.message });
  }
});

// POST /api/conocimiento/ingestar - Ingesta protegida para ADMIN
router.post('/ingestar', requireAuth, requireRole('ADMIN'), async (req, res) => {
  const { titulo, categoria = 'GENERAL', fuente = 'manual', contenido, metadata = {} } = req.body || {};
  if (!titulo || !contenido) {
    return res.status(400).json({ error: 'Los campos titulo y contenido son obligatorios' });
  }

  const chunks = chunkText(contenido);
  if (chunks.length === 0) {
    return res.status(400).json({ error: 'El contenido está vacío tras la limpieza' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const insertados = [];

    for (let i = 0; i < chunks.length; i++) {
      const vector = await embedText(chunks[i], 'RETRIEVAL_DOCUMENT');
      const { rows } = await client.query(
        `INSERT INTO documentos_conocimiento (titulo, categoria, fuente, chunk_index, contenido, metadata, embedding)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::vector)
         RETURNING id, titulo, categoria, chunk_index`,
        [titulo, categoria.toUpperCase(), fuente, i, chunks[i], JSON.stringify(metadata), toPgVector(vector)]
      );
      insertados.push(rows[0]);
    }

    await client.query('COMMIT');
    return res.status(201).json({
      mensaje: 'Documento ingestado y vectorizado correctamente',
      titulo,
      categoria: categoria.toUpperCase(),
      chunks_creados: insertados.length,
      ids: insertados.map(r => r.id),
    });
  } catch (err) {
    await client.query('ROLLBACK');
    return res.status(500).json({ error: 'Error al ingestar documento', detalle: err.message });
  } finally {
    client.release();
  }
});

// POST /api/conocimiento/buscar - Búsqueda semántica híbrida (Vector + Texto exacto)
router.post('/buscar', async (req, res) => {
  try {
    const { consulta, categoria, limite = 5 } = req.body || {};
    if (!consulta || typeof consulta !== 'string') {
      return res.status(400).json({ error: 'El campo consulta es obligatorio' });
    }

    const topK = Math.min(Math.max(parseInt(limite, 10) || 5, 1), 20);
    const queryVector = await embedText(consulta, 'RETRIEVAL_QUERY');
    const pgVec = toPgVector(queryVector);

    const params = [pgVec, consulta, topK];
    let filtroCat = '';
    if (categoria) {
      params.push(categoria.toUpperCase());
      filtroCat = `WHERE categoria = $4`;
    }

    const sql = `
      SELECT
        id, titulo, categoria, fuente, chunk_index, contenido, metadata,
        ROUND((1 - (embedding <=> $1::vector))::numeric, 4) AS similitud_vectorial,
        ROUND(ts_rank(tsv, plainto_tsquery('spanish', $2))::numeric, 4) AS score_texto,
        ROUND(((1 - (embedding <=> $1::vector)) * 0.8 + LEAST(ts_rank(tsv, plainto_tsquery('spanish', $2)), 1.0) * 0.2)::numeric, 4) AS score_hibrido
      FROM documentos_conocimiento
      ${filtroCat}
      ORDER BY score_hibrido DESC
      LIMIT $3
    `;

    const { rows } = await pool.query(sql, params);
    return res.json({ consulta, total: rows.length, resultados: rows });
  } catch (err) {
    return res.status(500).json({ error: 'Error en búsqueda semántica', detalle: err.message });
  }
});


// POST /api/conocimiento/preguntar - RAG Completo (Búsqueda Híbrida + Respuesta Generativa con citas)
router.post('/preguntar', async (req, res) => {
  try {
    const { pregunta, categoria, limite = 4 } = req.body || {};
    if (!pregunta || typeof pregunta !== 'string' || !pregunta.trim()) {
      return res.status(400).json({ error: 'El campo pregunta es obligatorio' });
    }

    const topK = Math.min(Math.max(parseInt(limite, 10) || 4, 1), 10);
    const queryVector = await embedText(pregunta, 'RETRIEVAL_QUERY');
    const pgVec = toPgVector(queryVector);

    const params = [pgVec, pregunta, topK];
    let filtroCat = '';
    if (categoria) {
      params.push(categoria.toUpperCase());
      filtroCat = 'WHERE categoria = $4';
    }

    const sql = `
      SELECT
        id, titulo, categoria, fuente, chunk_index, contenido,
        ROUND((1 - (embedding <=> $1::vector))::numeric, 4) AS similitud_vectorial,
        ROUND(((1 - (embedding <=> $1::vector)) * 0.8 + LEAST(ts_rank(tsv, plainto_tsquery('spanish', $2)), 1.0) * 0.2)::numeric, 4) AS score_hibrido
      FROM documentos_conocimiento
      ${filtroCat}
      ORDER BY score_hibrido DESC
      LIMIT $3
    `;

    const { rows } = await pool.query(sql, params);
    const datosVivos = await obtenerContextoOperativo(pregunta);
    const contextoTotal = [...datosVivos, ...rows];
    const { respuesta, modelo, usage } = await generateRagAnswer(pregunta, contextoTotal);

    return res.json({
      pregunta,
      respuesta,
      modelo,
      usage,
      fuentes: contextoTotal.map(r => ({
        id: r.id,
        titulo: r.titulo,
        categoria: r.categoria,
        fuente: r.fuente,
        score_hibrido: r.score_hibrido,
      })),
    });
  } catch (err) {
    return res.status(500).json({ error: 'Error al generar respuesta RAG', detalle: err.message });
  }
});

module.exports = router;
