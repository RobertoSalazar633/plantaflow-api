const { requireAuth, requireRole } = require('./middleware/auth');
const express = require('express');
const router = express.Router();
const pool = require('./db');

// Asegurar columnas de productividad en ordenes_produccion
pool.query(`
  ALTER TABLE ordenes_produccion
    ADD COLUMN IF NOT EXISTS cliente VARCHAR(120),
    ADD COLUMN IF NOT EXISTS sala VARCHAR(80),
    ADD COLUMN IF NOT EXISTS linea VARCHAR(80),
    ADD COLUMN IF NOT EXISTS personas INT DEFAULT 0,
    ADD COLUMN IF NOT EXISTS horas_linea NUMERIC(6,2) DEFAULT 0
`).catch(e => console.error('Aviso migración ordenes_produccion:', e.message));

// GET /api/produccion?fecha=YYYY-MM-DD&pauta=...&producto=...&limit=50
router.get('/', async (req, res) => {
  try {
    const { fecha, pauta, producto } = req.query;
    const limit = Math.min(parseInt(req.query.limit, 10) || 50, 200);

    const conditions = [];
    const params = [];

    if (fecha) {
      params.push(fecha);
      conditions.push(`fecha = $${params.length}`);
    }
    if (pauta) {
      params.push(pauta.toUpperCase());
      conditions.push(`UPPER(pauta) = $${params.length}`);
    }
    if (producto) {
      params.push(`%${producto}%`);
      conditions.push(`producto ILIKE $${params.length}`);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    params.push(limit);

    const sql = `
      SELECT *
      FROM ordenes_produccion
      ${whereClause}
      ORDER BY fecha DESC, id DESC
      LIMIT $${params.length}
    `;

    const result = await pool.query(sql, params);
    res.json({ total: result.rowCount, data: result.rows });
  } catch (err) {
    console.error('Error en GET /api/produccion:', err);
    res.status(500).json({ error: 'Error consultando órdenes de producción' });
  }
});

// POST /api/produccion
router.post('/', async (req, res) => {
  try {
    const {
      codigo_op,
      fecha,
      turno = 'DIA',
      pauta,
      producto,
      rentapacks_plan = 0,
      rentapacks_real = 0,
      kilos_mp = 0,
      kilos_pt = 0,
      kilos_pp = 0,
      kilos_despunte = 0,
      kilos_merma = 0,
      kilos_decomiso = 0,
      motivo_decomiso = null,
      responsable = null,
      estado = 'CERRADA'
    } = req.body;

    if (!pauta || !producto) {
      return res.status(400).json({ error: 'Los campos "pauta" y "producto" son obligatorios.' });
    }

    const mp = Number(kilos_mp) || 0;
    const pt = Number(kilos_pt) || 0;
    const pp = Number(kilos_pp) || 0;
    const desp = Number(kilos_despunte) || 0;
    const merma = Number(kilos_merma) || 0;
    const decom = Number(kilos_decomiso) || 0;

    if (mp <= 0) {
      return res.status(400).json({ error: '"kilos_mp" debe ser mayor a 0.' });
    }

    const fechaFinal = fecha || new Date().toISOString().slice(0, 10);
    const sufijo = Math.floor(1000 + Math.random() * 9000);
    const opFinal = codigo_op || `OP-${fechaFinal.replace(/-/g, '')}-${sufijo}`;

    const rendimientoPct = Number(((pt / mp) * 100).toFixed(2));
    const totalSalidas = Number((pt + pp + desp + merma + decom).toFixed(2));
    const diferenciaKg = Number((mp - totalSalidas).toFixed(2));

    const sql = `
      INSERT INTO ordenes_produccion (
        codigo_op, fecha, turno, pauta, producto,
        rentapacks_plan, rentapacks_real,
        kilos_mp, kilos_pt, kilos_pp, kilos_despunte, kilos_merma, kilos_decomiso,
        motivo_decomiso, responsable, estado
      ) VALUES (
        $1, $2, $3, $4, $5,
        $6, $7,
        $8, $9, $10, $11, $12, $13,
        $14, $15, $16
      )
      RETURNING *
    `;

    const values = [
      opFinal,
      fechaFinal,
      String(turno).toUpperCase(),
      String(pauta).toUpperCase(),
      String(producto).trim(),
      Number(rentapacks_plan) || 0,
      Number(rentapacks_real) || 0,
      mp, pt, pp, desp, merma, decom,
      motivo_decomiso,
      rendimientoPct,
      responsable,
      String(estado).toUpperCase()
    ];
    values.splice(14, 1); // Omitir rendimiento_pct (columna generada en PostgreSQL)

    const result = await pool.query(sql, values);
    res.status(201).json({
      message: 'Orden de producción registrada',
      balance: { total_salidas: totalSalidas, diferencia_kg: diferenciaKg },
      data: (await pool.query(
        `UPDATE ordenes_produccion
         SET cliente = $1, sala = $2, linea = $3, personas = $4, horas_linea = $5
         WHERE id = $6 RETURNING *`,
        [
          req.body.cliente || null,
          req.body.sala || null,
          req.body.linea || null,
          Number(req.body.personas) || 0,
          Number(req.body.horas_linea) || 0,
          result.rows[0].id
        ]
      )).rows[0]
    });
  } catch (err) {
    console.error('Error en POST /api/produccion:', err);
    res.status(500).json({ error: 'Error guardando orden de producción' });
  }
});


// Anular orden de producción (estándar auditoría: no se borra físicamente)
router.patch('/:id/anular', requireAuth, requireRole('ADMIN'), async (req, res) => {
  try {
    const { id } = req.params;
    const { motivo } = req.body || {};
    if (!motivo || !String(motivo).trim()) {
      return res.status(400).json({ error: 'Debe indicar un motivo de anulación' });
    }
    const result = await pool.query(
      `UPDATE ordenes_produccion
       SET estado = 'ANULADA',
           motivo_decomiso = CONCAT('[ANULADA] ', $2::text)
       WHERE id = $1
       RETURNING *`,
      [id, String(motivo).trim()]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Orden no encontrada' });
    }
    res.json({ message: 'Orden anulada correctamente', data: result.rows[0] });
  } catch (err) {
    console.error('Error anulando orden:', err);
    res.status(500).json({ error: 'Error anulando orden de producción' });
  }
});

module.exports = router;
