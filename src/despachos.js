const express = require('express');
const router = express.Router();
const pool = require('./db');

// GET /api/despachos -> Historial reciente de despachos con totales
router.get('/', async (req, res) => {
  try {
    const sql = `
      SELECT
        d.*,
        COUNT(dd.id)::int AS total_pallets,
        COALESCE(SUM(dd.cajas), 0)::int AS total_cajas,
        COALESCE(SUM(dd.kilos_despachados), 0)::numeric(10,2) AS total_kilos
      FROM despachos d
      LEFT JOIN despachos_detalle dd ON dd.despacho_id = d.id
      GROUP BY d.id
      ORDER BY d.fecha_despacho DESC
      LIMIT 50
    `;
    const { rows } = await pool.query(sql);
    res.json({ ok: true, data: rows });
  } catch (err) {
    console.error('Error GET /api/despachos:', err);
    res.status(500).json({ ok: false, error: err.message });
  }
});

// GET /api/despachos/disponibles -> Lotes activos en cámara listos para picking
router.get('/disponibles', async (req, res) => {
  try {
    const sql = `
      SELECT *
      FROM v_inventario_camaras
      WHERE COALESCE(estado_operativo, '') <> 'DESPACHADO'
      ORDER BY fecha_faena ASC NULLS LAST, lote_id DESC
      LIMIT 1000
    `;
    const { rows } = await pool.query(sql);
    res.json({ ok: true, data: rows });
  } catch (err) {
    console.error('Error GET /api/despachos/disponibles:', err);
    res.status(500).json({ ok: false, error: err.message });
  }
});

// GET /api/despachos/:id/detalle -> Pallets pickeados en un despacho
router.get('/:id/detalle', async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, lote_id, nro_folio, folio_prodea, nro_pallet,
              cajas, kilos_despachados, codigo_pallet_cliente,
              fecha_elaboracion, unidad_medida, modo_peso
       FROM despachos_detalle
       WHERE despacho_id = $1
       ORDER BY id ASC`,
      [req.params.id]
    );
    res.json({ ok: true, data: rows });
  } catch (err) {
    console.error('Error GET /api/despachos/:id/detalle:', err);
    res.status(500).json({ ok: false, error: err.message });
  }
});

// POST /api/despachos -> Crea despacho, guarda detalle y libera pallets de Cámaras 3D
router.post('/', async (req, res) => {
  const client = await pool.connect();
  try {
    const {
      nro_guia,
      nro_nv,
      tipo_despacho = 'CONG_PRODEA',
      cliente,
      sucursal,
      oc_cliente,
      patente_camion,
      chofer,
      temp_camion_c,
      sello,
      termografo_1,
      termografo_2,
      nro_factura,
      observaciones,
      usuario = 'Operador Planta',
      items = []
    } = req.body;

    if (!nro_guia || !cliente || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        ok: false,
        error: 'Faltan datos obligatorios: nro_guia, cliente y al menos 1 pallet/item.'
      });
    }

    await client.query('BEGIN');

    const cab = await client.query(
      `INSERT INTO despachos (
        nro_guia, nro_nv, tipo_despacho, cliente, sucursal, oc_cliente,
        patente_camion, chofer, temp_camion_c, sello, termografo_1, termografo_2,
        nro_factura, observaciones, usuario
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
      RETURNING *`,
      [
        nro_guia, nro_nv || null, tipo_despacho, cliente, sucursal || null, oc_cliente || null,
        patente_camion || null, chofer || null, temp_camion_c ?? null, sello || null,
        termografo_1 || null, termografo_2 || null, nro_factura || null,
        observaciones || null, usuario
      ]
    );

    const despacho = cab.rows[0];

    for (const item of items) {
      await client.query(
        `INSERT INTO despachos_detalle (
          despacho_id, lote_id, nro_folio, folio_prodea, nro_pallet,
          kilos_despachados, cajas, codigo_pallet_cliente, fecha_elaboracion,
          unidad_medida, modo_peso
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [
          despacho.id,
          item.lote_id,
          item.nro_folio || item.folio_prodea || null,
          item.folio_prodea || null,
          item.nro_pallet || null,
          Number(item.kilos_despachados) || 0,
          Number(item.cajas) || 0,
          item.codigo_pallet_cliente || null,
          item.fecha_elaboracion || null,
          item.unidad_medida || 'KG',
          item.modo_peso || 'VARIABLE'
        ]
      );

      // Libera el pallet de la Cámara 3D si se despacha completo
      if (item.lote_id && item.parcial !== true) {
        await client.query(
          `UPDATE lotes SET estado_operativo = 'DESPACHADO', ubicacion_id = NULL WHERE id = $1`,
          [item.lote_id]
        );
      }
    }

    await client.query('COMMIT');
    res.status(201).json({ ok: true, data: despacho, pallets_despachados: items.length });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error POST /api/despachos:', err);
    res.status(500).json({ ok: false, error: err.message });
  } finally {
    client.release();
  }
});

module.exports = router;
