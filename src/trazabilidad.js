const express = require('express');
const router = express.Router();
const pool = require('./db');

// GET /api/trazabilidad?q=FOLIO_O_PRODUCTO&estado_calidad=APROBADO&limit=50
router.get('/', async (req, res) => {
  try {
    const { q, estado_calidad } = req.query;
    const limit = Math.min(parseInt(req.query.limit, 10) || 50, 200);

    const conditions = [];
    const params = [];

    if (q) {
      params.push(`%${q}%`);
      const idx = params.length;
      conditions.push(
        `(nro_folio ILIKE $${idx} OR lote_qr ILIKE $${idx} OR producto ILIKE $${idx} OR proveedor ILIKE $${idx} OR nro_oc ILIKE $${idx})`
      );
    }
    if (estado_calidad) {
      params.push(estado_calidad.toUpperCase());
      conditions.push(`UPPER(estado_calidad) = $${params.length}`);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    params.push(limit);

    const sql = `
      SELECT *
      FROM v_trazabilidad_calidad
      ${whereClause}
      ORDER BY fecha_recepcion DESC NULLS LAST, lote_id DESC
      LIMIT $${params.length}
    `;

    const result = await pool.query(sql, params);
    res.json({ total: result.rowCount, data: result.rows });
  } catch (err) {
    console.error('Error en GET /api/trazabilidad:', err);
    res.status(500).json({ error: 'Error consultando trazabilidad y calidad' });
  }
});

// GET /api/trazabilidad/:codigo (busca por nro_folio o lote_qr y agrupa mediciones)
router.get('/:codigo', async (req, res) => {
  try {
    const codigo = String(req.params.codigo || '').trim();
    const sql = `
      SELECT *
      FROM v_trazabilidad_calidad
      WHERE UPPER(nro_folio) = UPPER($1) OR UPPER(lote_qr) = UPPER($1)
      ORDER BY inspeccion_id ASC NULLS LAST
    `;

    const result = await pool.query(sql, [codigo]);
    if (result.rowCount === 0) {
      return res.status(404).json({ error: `No se encontró trazabilidad para "${codigo}"` });
    }

    const first = result.rows[0];
    const lote = {
      lote_id: first.lote_id,
      nro_folio: first.nro_folio,
      lote_qr: first.lote_qr,
      fecha_recepcion: first.fecha_recepcion,
      nro_oc: first.nro_oc,
      nro_factura_guia: first.nro_factura_guia,
      proveedor: first.proveedor,
      proveedor_rut: first.proveedor_rut,
      producto_codigo: first.producto_codigo,
      producto: first.producto,
      fecha_faena: first.fecha_faena,
      nro_bultos: first.nro_bultos,
      peso_neto: first.peso_neto,
      saldo_actual: first.saldo_actual,
      camara: first.camara,
      posicion: first.posicion,
      estado_lote: first.estado_lote,
      responsable: first.responsable
    };

    const controles_calidad = result.rows
      .filter((r) => r.inspeccion_id !== null || r.parametro !== null)
      .map((r) => ({
        inspeccion_id: r.inspeccion_id,
        etapa: r.etapa,
        inspector: r.inspector,
        estado_calidad: r.estado_calidad,
        parametro: r.parametro,
        medicion: r.medicion,
        conforme: r.conforme
      }));

    res.json({ lote, total_controles: controles_calidad.length, controles_calidad });
  } catch (err) {
    console.error('Error en GET /api/trazabilidad/:codigo:', err);
    res.status(500).json({ error: 'Error consultando detalle de trazabilidad' });
  }
});

module.exports = router;