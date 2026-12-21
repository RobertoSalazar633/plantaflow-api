const express = require('express');
const router = express.Router();
const { CHAT_MODEL } = require('./rag/generator');

const WEBHOOK_SECRET = process.env.N8N_WEBHOOK_SECRET || 'plantaflow-n8n-dev-secret';
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const MODELOS_FALLBACK = [
  process.env.GEMINI_PRIMARY_MODEL || CHAT_MODEL,
  process.env.GEMINI_FALLBACK_MODEL || 'gemini-3.8-flash',
];

function validarWebhookSecret(req, res, next) {
  const recibido = req.headers['x-webhook-secret'];
  if (!recibido || recibido !== WEBHOOK_SECRET) {
    return res.status(401).json({ error: 'No autorizado: x-webhook-secret inválido o ausente' });
  }
  next();
}

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

async function llamarGeminiConResiliencia(prompt, maxReintentosPorModelo = 2) {
  if (!GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY no configurada en el entorno');
  }

  let intentosTotales = 0;
  let ultimoError = null;

  for (let m = 0; m < MODELOS_FALLBACK.length; m++) {
    const modelo = MODELOS_FALLBACK[m];
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent?key=${GEMINI_API_KEY}`;

    for (let intento = 1; intento <= maxReintentosPorModelo; intento++) {
      intentosTotales++;
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0.1,
              responseMimeType: 'application/json',
            },
          }),
        });

        if (!res.ok) {
          const errText = await res.text();
          throw new Error(`HTTP ${res.status} (${modelo}): ${errText.slice(0, 180)}`);
        }

        const data = await res.json();
        const texto = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (!texto) throw new Error(`Respuesta vacía de ${modelo}`);

        const u = data.usageMetadata || {};
        return {
          json: JSON.parse(texto),
          resiliencia: {
            modelo_usado: modelo,
            fallback_activado: m > 0,
            intentos_totales: intentosTotales,
          },
          usage: {
            prompt_tokens: u.promptTokenCount || 0,
            output_tokens: u.candidatesTokenCount || 0,
            total_tokens: u.totalTokenCount || 0,
          },
        };
      } catch (err) {
        ultimoError = err;
        if (intento < maxReintentosPorModelo) {
          await esperar(400 * intento);
        }
      }
    }
  }

  throw new Error(`Todos los modelos fallaron tras ${intentosTotales} intentos: ${ultimoError?.message}`);
}

// POST /api/documentos/procesar-oc
router.post('/procesar-oc', validarWebhookSecret, async (req, res) => {
  try {
    const { texto_documento, origen } = req.body || {};
    if (!texto_documento || String(texto_documento).trim().length < 10) {
      return res.status(400).json({ error: 'Debe enviar texto_documento con contenido válido (mínimo 10 caracteres)' });
    }

    const prompt = `Eres un extractor estructurado de Órdenes de Compra (OC) para PlantaFlow (planta procesadora de carnes y aves en Chile).
Extrae los datos del siguiente documento y responde SOLO un JSON válido con esta estructura exacta:
{
  "numero_oc": "string o null",
  "cliente": "string o null",
  "fecha_entrega": "YYYY-MM-DD o null",
  "items": [
    { "producto": "string", "kilos": number, "observacion": "string o null" }
  ],
  "total_kilos": number,
  "requiere_revision_humana": boolean
}

Documento:
"""
${texto_documento}
"""`;

    const resultado = await llamarGeminiConResiliencia(prompt);

    res.json({
      ok: true,
      origen: origen || 'n8n-webhook',
      oc_extraida: resultado.json,
      resiliencia: resultado.resiliencia,
      usage: resultado.usage,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.error('Error en POST /api/documentos/procesar-oc:', err);
    res.status(502).json({
      ok: false,
      error: 'Fallo al procesar documento tras reintentos y fallback',
      detalle: err.message,
    });
  }
});

module.exports = router;
