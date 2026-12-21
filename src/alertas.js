const express = require('express');
const router = express.Router();
const pool = require('./db');

const WEBHOOK_SECRET = process.env.N8N_WEBHOOK_SECRET || 'plantaflow-n8n-dev-secret';

function validarWebhookSecret(req, res, next) {
  const recibido = req.headers['x-webhook-secret'];
  if (!recibido || recibido !== WEBHOOK_SECRET) {
    return res.status(401).json({ error: 'No autorizado: x-webhook-secret inválido o ausente' });
  }
  next();
}

// GET /api/alertas/quiebre-stock?umbral_kg=500
router.get('/quiebre-stock', validarWebhookSecret, async (req, res) => {
  try {
    const umbralKg = Number(req.query.umbral_kg) || 500;
    const { rows } = await pool.query('SELECT * FROM v_inventario_camaras');

    const porProducto = new Map();

    for (const r of rows) {
      const estado = String(r.estado || '').toUpperCase();
      if (estado === 'DESPACHADO' || estado === 'ANULADO') continue;

      const producto =
        r.producto || r.descripcion || r.nombre_producto || r.codigo_producto || r.codigo || 'SIN_NOMBRE';
      const kilos = Number(
        r.kilos_disponibles ?? r.kilos_netos ?? r.peso_neto ?? r.kilos ?? r.saldo_kg ?? r.cantidad ?? 0
      );
      const camara = r.camara || r.nombre_camara || 'N/A';

      if (!porProducto.has(producto)) {
        porProducto.set(producto, { producto, total_kg: 0, pallets: 0, camaras: new Set() });
      }
      const acc = porProducto.get(producto);
      acc.total_kg += Number.isFinite(kilos) ? kilos : 0;
      acc.pallets += 1;
      acc.camaras.add(camara);
    }

    const criticos = Array.from(porProducto.values())
      .map((item) => ({
        producto: item.producto,
        total_kg: Number(item.total_kg.toFixed(2)),
        pallets: item.pallets,
        camaras: Array.from(item.camaras),
      }))
      .filter((item) => item.total_kg < umbralKg)
      .sort((a, b) => a.total_kg - b.total_kg);

    const hayAlerta = criticos.length > 0;
    const detalleLineas = criticos
      .slice(0, 15)
      .map((c) => `• ${c.producto}: ${c.total_kg} kg (${c.pallets} pallets | ${c.camaras.join(', ')})`)
      .join('\n');

    const mensajeAlerta = hayAlerta
      ? `⚠️ ALERTA QUIEBRE DE STOCK - PlantaFlow\nUmbral configurado: < ${umbralKg} kg\nProductos críticos: ${criticos.length}\n\n${detalleLineas}`
      : `✅ Stock saludable en PlantaFlow (ningún producto bajo ${umbralKg} kg).`;

    res.json({
      hay_alerta: hayAlerta,
      umbral_kg: umbralKg,
      total_productos_evaluados: porProducto.size,
      total_productos_criticos: criticos.length,
      criticos,
      mensaje_alerta: mensajeAlerta,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.error('Error en GET /api/alertas/quiebre-stock:', err);
    res.status(500).json({ error: 'Error evaluando quiebre de stock' });
  }
});

module.exports = router;
