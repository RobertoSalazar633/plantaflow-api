const express = require('express');
const router = express.Router();
const pool = require('./db');

router.get('/', async (req, res) => {
  try {
    const { tipo_pauta, estado, turno, fecha_produccion, limit = 50 } = req.query;
    const cond = [], val = [];
    if (tipo_pauta && tipo_pauta !== 'TODOS') { val.push(tipo_pauta); cond.push(`tipo_pauta = $${val.length}`); }
    if (estado && estado !== 'TODOS') { val.push(estado); cond.push(`estado = $${val.length}`); }
    if (turno && turno !== 'TODOS') { val.push(turno); cond.push(`turno = $${val.length}`); }
    if (fecha_produccion) { val.push(fecha_produccion); cond.push(`fecha_produccion = $${val.length}`); }
    const where = cond.length ? `WHERE ${cond.join(' AND ')}` : '';
    val.push(Number(limit));
    const r = await pool.query(`SELECT * FROM pautas_programadas ${where} ORDER BY fecha_produccion DESC, id DESC LIMIT $${val.length}`, val);
    res.json({ total: r.rows.length, data: r.rows });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/', async (req, res) => {
  try {
    const { tipo_pauta, fecha_produccion = null, fecha_etiquetado = null, fecha_despacho = null, orden_compra = null, estado = 'PENDIENTE', seccion = 'ELABORACION', codigo = null, producto, corte_mp = null, tipo_bandeja = null, turno = 'DIA', bandejas_plan = 0, pedido_normal = 0, adicional = 0, total_plan = 0 } = req.body;
    if (!tipo_pauta || !producto) return res.status(400).json({ error: 'Faltan: tipo_pauta o producto' });
    const r = await pool.query(
      `INSERT INTO pautas_programadas (tipo_pauta, fecha_produccion, fecha_etiquetado, fecha_despacho, orden_compra, estado, seccion, codigo, producto, corte_mp, tipo_bandeja, turno, bandejas_plan, pedido_normal, adicional, total_plan, producido, kilos_pt) VALUES ($1,COALESCE($2::date,CURRENT_DATE),$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,0,0) RETURNING *`,
      [tipo_pauta, fecha_produccion, fecha_etiquetado, fecha_despacho, orden_compra, estado, seccion, codigo, producto, corte_mp, tipo_bandeja, turno, bandejas_plan, pedido_normal, adicional, total_plan]
    );
    res.status(201).json({ mensaje: 'Pauta creada', data: r.rows[0] });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.patch('/:id', async (req, res) => {
  try {
    const permitidos = ['estado', 'producido', 'kilos_pt', 'adicional', 'total_plan'];
    const campos = [], val = [];
    for (const k of permitidos) {
      if (req.body[k] !== undefined) { val.push(req.body[k]); campos.push(`${k} = $${val.length}`); }
    }
    if (!campos.length) return res.status(400).json({ error: 'Sin campos para actualizar' });
    val.push(req.params.id);
    const r = await pool.query(`UPDATE pautas_programadas SET ${campos.join(', ')} WHERE id = $${val.length} RETURNING *`, val);
    if (!r.rows.length) return res.status(404).json({ error: `Pauta ${req.params.id} no encontrada` });
    res.json({ mensaje: 'Pauta actualizada', data: r.rows[0] });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
