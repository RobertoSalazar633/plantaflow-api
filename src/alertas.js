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

// GET /api/alertas/quiebre-stock?umbral_pallets=2&umbral_dias=15
router.get('/quiebre-stock', validarWebhookSecret, async (req, res) => {
  try {
    const umbralPallets = Number(req.query.umbral_pallets) || 2;
    const umbralDias = Number(req.query.umbral_dias) || 15;

    const { rows } = await pool.query('SELECT * FROM v_inventario_camaras');
    const porCamara = new Map();
    const lotesAntiguos = [];

    for (const r of rows) {
      const estado = String(r.estado_operativo || '').toUpperCase();
      if (estado === 'DESPACHADO' || estado === 'ANULADO') continue;

      const camara = r.camara || 'SIN_CAMARA';
      const nombreCamara = r.nombre_camara || camara;
      const dias = Number(r.alerta_dias ?? 0);

      if (!porCamara.has(camara)) {
        porCamara.set(camara, { camara, nombre_camara: nombreCamara, pallets: 0 });
      }
      porCamara.get(camara).pallets += 1;

      if (dias >= umbralDias) {
        lotesAntiguos.push({
          folio_prodea: r.folio_prodea,
          nro_pallet: r.nro_pallet,
          camara,
          posicion_rack: r.posicion_rack,
          alerta_dias: dias,
        });
      }
    }

    const camarasCriticas = Array.from(porCamara.values())
      .filter((c) => c.pallets < umbralPallets)
      .sort((a, b) => a.pallets - b.pallets);

    lotesAntiguos.sort((a, b) => b.alerta_dias - a.alerta_dias);

    const hayAlerta = camarasCriticas.length > 0 || lotesAntiguos.length > 0;
    const bloques = [];

    if (camarasCriticas.length > 0) {
      const lineas = camarasCriticas
        .map((c) => `• ${c.camara} (${c.nombre_camara}): ${c.pallets} pallet(s)`)
        .join('\n');
      bloques.push(`📉 Cámaras bajo stock (< ${umbralPallets} pallets):\n${lineas}`);
    }

    if (lotesAntiguos.length > 0) {
      const lineas = lotesAntiguos
        .slice(0, 10)
        .map((l) => `• Folio ${l.folio_prodea} / Pallet ${l.nro_pallet} (${l.camara} ${l.posicion_rack}): ${l.alerta_dias} días`)
        .join('\n');
      bloques.push(`⏱️ Lotes con alta antigüedad (>= ${umbralDias} días):\n${lineas}`);
    }

    const mensajeAlerta = hayAlerta
      ? `⚠️ ALERTAS OPERATIVAS - PlantaFlow\n\n${bloques.join('\n\n')}`
      : `✅ Cámaras saludables en PlantaFlow (sin quiebres ni lotes >= ${umbralDias} días).`;

    res.json({
      hay_alerta: hayAlerta,
      umbral_pallets: umbralPallets,
      umbral_dias: umbralDias,
      total_camaras_evaluadas: porCamara.size,
      camaras_criticas: camarasCriticas,
      lotes_antiguos: lotesAntiguos,
      mensaje_alerta: mensajeAlerta,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.error('Error en GET /api/alertas/quiebre-stock:', err);
    res.status(500).json({ error: 'Error evaluando alertas operativas' });
  }
});

module.exports = router;
