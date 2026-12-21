const express = require('express');
const router = express.Router();
const pool = require('./db');

router.get('/', async (req, res) => {
  try {
    const { cliente, tipo_propiedad, estado, limit = 50 } = req.query;
    const cond = [], val = [];
    if (cliente && cliente !== 'Todos') { val.push(cliente); cond.push(`cliente_propietario = $${val.length}`); }
    if (tipo_propiedad && tipo_propiedad !== 'TODOS') { val.push(tipo_propiedad); cond.push(`tipo_propiedad = $${val.length}`); }
    if (estado && estado !== 'TODOS') { val.push(estado); cond.push(`estado = $${val.length}`); }
    const where = cond.length ? `WHERE ${cond.join(' AND ')}` : '';
    val.push(Number(limit));
    const r = await pool.query(`SELECT id, nro_palet, camara, nro_folio, fecha_recepcion, nombre_producto, proveedor, nro_bultos, peso_neto, peso_actual, estado, tipo_propiedad, cliente_propietario, responsable FROM recepciones_mp ${where} ORDER BY id DESC LIMIT $${val.length}`, val);
    res.json({ total: r.rows.length, data: r.rows });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get('/:folio', async (req, res) => {
  try {
    const r = await pool.query('SELECT * FROM recepciones_mp WHERE nro_folio = $1 LIMIT 1', [req.params.folio]);
    if (!r.rows.length) return res.status(404).json({ error: `Folio ${req.params.folio} no encontrado` });
    res.json(r.rows[0]);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/', async (req, res) => {
  try {
    const { nro_palet = null, camara = 'CAM-1', posicion = null, nro_folio, nombre_producto, proveedor = null, nro_bultos = 0, peso_neto, tipo_propiedad = 'PROPIO', cliente_propietario = 'PRODEA', responsable = 'PLANTA', lote_padre = null } = req.body;
    if (!nro_folio || !nombre_producto || peso_neto === undefined) return res.status(400).json({ error: 'Faltan: nro_folio, nombre_producto o peso_neto' });
    const r = await pool.query(
      `INSERT INTO recepciones_mp (nro_palet, camara, posicion, nro_folio, fecha_recepcion, nombre_producto, proveedor, nro_bultos, peso_neto, peso_actual, estado, tipo_propiedad, cliente_propietario, responsable, lote_padre) VALUES ($1,$2,$3,$4,CURRENT_DATE,$5,$6,$7,$8,$8,'EN_CAMARA',$9,$10,$11,$12) RETURNING *`,
      [nro_palet, camara, posicion, nro_folio, nombre_producto, proveedor, nro_bultos, peso_neto, tipo_propiedad, cliente_propietario, responsable, lote_padre]
    );
    res.status(201).json({ mensaje: 'Recepción creada', data: r.rows[0] });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.patch('/:folio', async (req, res) => {
  try {
    const permitidos = ['peso_actual', 'estado', 'camara', 'posicion', 'cliente_propietario', 'tipo_propiedad'];
    const campos = [], val = [];
    for (const k of permitidos) {
      if (req.body[k] !== undefined) { val.push(req.body[k]); campos.push(`${k} = $${val.length}`); }
    }
    if (!campos.length) return res.status(400).json({ error: 'Sin campos para actualizar' });
    campos.push('actualizado_en = NOW()');
    val.push(req.params.folio);
    const r = await pool.query(`UPDATE recepciones_mp SET ${campos.join(', ')} WHERE nro_folio = $${val.length} RETURNING *`, val);
    if (!r.rows.length) return res.status(404).json({ error: `Folio ${req.params.folio} no encontrado` });
    res.json({ mensaje: 'Folio actualizado', data: r.rows[0] });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
