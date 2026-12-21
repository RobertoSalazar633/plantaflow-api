const express = require('express');
const router = express.Router();
const pool = require('./db');

// GET /api/camaras -> Resumen de cámaras con total de posiciones y lotes activos
router.get('/', async (req, res) => {
  try {
    const sql = `
      SELECT
        c.id,
        c.codigo,
        c.nombre,
        c.temp_objetivo_c,
        c.tipo_uso,
        c.activa,
        COUNT(DISTINCT u.id)::int AS total_posiciones,
        COUNT(DISTINCT v.lote_id)::int AS lotes_activos
      FROM camaras c
      LEFT JOIN ubicaciones_camara u
        ON u.camara_id = c.id AND u.activa = true
      LEFT JOIN v_inventario_camaras v
        ON UPPER(v.camara) = UPPER(c.codigo) OR UPPER(v.nombre_camara) = UPPER(c.nombre)
      WHERE c.activa = true
      GROUP BY c.id, c.codigo, c.nombre, c.temp_objetivo_c, c.tipo_uso, c.activa
      ORDER BY c.id ASC
    `;
    const result = await pool.query(sql);
    res.json({ total: result.rowCount, data: result.rows });
  } catch (err) {
    console.error('Error en GET /api/camaras:', err);
    res.status(500).json({ error: 'Error consultando resumen de cámaras' });
  }
});

// GET /api/camaras/inventario?camara=CAM-1&estado=EN_CAMARA&q=...
router.get('/inventario', async (req, res) => {
  try {
    const { camara, estado, q } = req.query;
    const limit = Math.min(parseInt(req.query.limit, 10) || 100, 300);

    const conditions = [];
    const params = [];

    if (camara) {
      params.push(camara.toUpperCase());
      const idx = params.length;
      conditions.push(`(UPPER(camara) = $${idx} OR UPPER(nombre_camara) = $${idx})`);
    }
    if (estado) {
      params.push(estado.toUpperCase());
      conditions.push(`UPPER(estado_operativo) = $${params.length}`);
    }
    if (q) {
      params.push(`%${q}%`);
      const idx = params.length;
      conditions.push(`(folio_prodea ILIKE $${idx} OR nro_pallet ILIKE $${idx} OR marca ILIKE $${idx} OR posicion_rack ILIKE $${idx})`);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    params.push(limit);

    const sql = `
      SELECT *
      FROM v_inventario_camaras
      ${whereClause}
      ORDER BY camara ASC, posicion_rack ASC NULLS LAST, lote_id DESC
      LIMIT $${params.length}
    `;
    const result = await pool.query(sql, params);
    res.json({ total: result.rowCount, data: result.rows });
  } catch (err) {
    console.error('Error en GET /api/camaras/inventario:', err);
    res.status(500).json({ error: 'Error consultando inventario en cámaras' });
  }
});

// GET /api/camaras/:codigo/posiciones -> Posiciones (racks/túneles) + lotes activos de una cámara
router.get('/:codigo/posiciones', async (req, res) => {
  try {
    const codigo = String(req.params.codigo || '').trim();
    const camRes = await pool.query(
      `SELECT * FROM camaras WHERE UPPER(codigo) = UPPER($1) OR id::text = $1 LIMIT 1`,
      [codigo]
    );
    if (camRes.rowCount === 0) {
      return res.status(404).json({ error: `Cámara "${codigo}" no encontrada` });
    }
    const camara = camRes.rows[0];

    const posRes = await pool.query(
      `SELECT id, codigo_posicion, tipo_espacio, activa
       FROM ubicaciones_camara
       WHERE camara_id = $1 AND activa = true
       ORDER BY codigo_posicion ASC`,
      [camara.id]
    );

    const invRes = await pool.query(
      `SELECT *
       FROM v_inventario_camaras
       WHERE UPPER(camara) = UPPER($1) OR UPPER(nombre_camara) = UPPER($2)
       ORDER BY posicion_rack ASC NULLS LAST, lote_id DESC`,
      [camara.codigo, camara.nombre]
    );

    res.json({
      camara,
      total_posiciones: posRes.rowCount,
      total_lotes: invRes.rowCount,
      posiciones: posRes.rows,
      lotes: invRes.rows
    });
  } catch (err) {
    console.error('Error en GET /api/camaras/:codigo/posiciones:', err);
    res.status(500).json({ error: 'Error consultando posiciones de cámara' });
  }
});


// POST /api/camaras/mover -> Mover pallet entre posiciones, cámaras, túneles, producción o frigo externo
router.post('/mover', async (req, res) => {
  try {
    const { lote_id, destino_camara, destino_posicion } = req.body;
    if (!lote_id || !destino_camara) {
      return res.status(400).json({ error: 'Faltan lote_id o destino_camara' });
    }
    const camDestino = String(destino_camara).trim().toUpperCase();

    if (camDestino === 'PRODUCCION') {
      const r = await pool.query(
        `UPDATE lotes SET estado_operativo = 'CONSUMIDO', ubicacion_id = NULL WHERE id = $1 RETURNING *`,
        [lote_id]
      );
      return res.json({ mensaje: 'Pallet enviado a Sala de Producción', lote: r.rows[0] });
    }

    if (camDestino === 'EXT-FRIGO') {
      const r = await pool.query(
        `UPDATE lotes SET estado_operativo = 'EN_FRIGO_EXTERNO', ubicacion_id = NULL WHERE id = $1 RETURNING *`,
        [lote_id]
      );
      return res.json({ mensaje: 'Pallet enviado a Frigorífico Externo', lote: r.rows[0] });
    }

    const camRes = await pool.query(
      `SELECT id, codigo FROM cameras WHERE UPPER(codigo) = $1 LIMIT 1`.replace('cameras', 'camaras'),
      [camDestino]
    );
    if (camRes.rowCount === 0) {
      return res.status(404).json({ error: `Cámara destino "${camDestino}" no encontrada` });
    }
    const camId = camRes.rows[0].id;
    const posTexto = String(destino_posicion || 'A PISO').trim().toUpperCase();

    let uRes = await pool.query(
      `SELECT id FROM ubicaciones_camara WHERE camara_id = $1 AND UPPER(codigo_posicion) = $2 LIMIT 1`,
      [camId, posTexto]
    );
    let ubicacionId = uRes.rows[0]?.id;
    if (ubicacionId == null) {
      const tipo = posTexto.includes('PISO') ? 'PISO' : 'RACK';
      const ins = await pool.query(
        `INSERT INTO ubicaciones_camara (camara_id, codigo_posicion, tipo_espacio, activa) VALUES ($1, $2, $3, true) RETURNING id`,
        [camId, posTexto, tipo]
      );
      ubicacionId = ins.rows[0].id;
    }

    const esTemplado = camDestino.startsWith('TEM');
    const nuevoEstado = esTemplado ? 'EN_TEMPLADO'
      : camDestino.startsWith('SALA') ? 'EN_SALA'
      : camDestino.startsWith('TUNEL') ? 'EN_TUNEL'
      : camDestino.startsWith('DESP') ? 'EN_ANDEN'
      : 'EN_CAMARA';
    const r = await pool.query(
      `UPDATE lotes
       SET ubicacion_id = $1,
           estado_operativo = $2,
           fecha_inicio_templado = CASE WHEN $3 THEN COALESCE(fecha_inicio_templado, NOW()) ELSE fecha_inicio_templado END
       WHERE id = $4
       RETURNING *`,
      [ubicacionId, nuevoEstado, esTemplado, lote_id]
    );

    if (r.rowCount === 0) {
      return res.status(404).json({ error: 'Lote no encontrado' });
    }
    res.json({ mensaje: `Pallet movido a ${camDestino} (${posTexto})`, lote: r.rows[0] });
  } catch (err) {
    console.error('Error en POST /api/camaras/mover:', err);
    res.status(500).json({ error: err.message });
  }
});


// GET /api/camaras/pendientes -> Pallets recepcionados pendientes de ubicar en cámara
router.get('/pendientes', async (req, res) => {
  try {
    const r = await pool.query(`
      SELECT
        id AS lote_id,
        lote_qr,
        folio_prodea,
        nro_pallet,
        marca,
        procedencia,
        fecha_faena,
        COALESCE(estado_operativo, 'PENDIENTE_UBICACION') AS estado_operativo
      FROM lotes
      WHERE ubicacion_id IS NULL
        AND COALESCE(estado_operativo, '') NOT IN ('CONSUMIDO', 'DESPACHADO', 'EN_FRIGO_EXTERNO')
      ORDER BY id DESC
    `);
    res.json({ total: r.rowCount, data: r.rows });
  } catch (err) {
    console.error('Error en GET /api/camaras/pendientes:', err);
    res.status(500).json({ error: err.message });
  }
});


// PATCH /api/camaras/folio -> Actualizar folio_prodea de un pallet por lote_qr
router.patch('/folio', async (req, res) => {
  try {
    const { lote_qr, folio_prodea } = req.body;
    if (!lote_qr) return res.status(400).json({ error: 'Falta lote_qr' });
    const r = await pool.query(
      `UPDATE lotes SET folio_prodea = $1 WHERE lote_qr = $2 RETURNING *`,
      [String(folio_prodea || '').trim(), String(lote_qr).trim()]
    );
    res.json({ ok: true, actualizados: r.rowCount, lote: r.rows[0] || null });
  } catch (err) {
    console.error('Error en PATCH /api/camaras/folio:', err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;