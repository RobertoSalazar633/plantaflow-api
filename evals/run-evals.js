const fs = require('fs');
const path = require('path');

const API_URL =
  process.env.EVAL_API_URL ||
  'https://plantaflow-api-912494330006.southamerica-west1.run.app/api/conocimiento/preguntar';

const datasetPath = path.join(__dirname, 'golden-dataset.json');
const reportPath = path.join(__dirname, 'last-report.json');

function calcularPercentil(arr, p) {
  if (!arr.length) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const idx = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.max(0, idx)];
}

async function main() {
  const casos = JSON.parse(fs.readFileSync(datasetPath, 'utf8'));
  console.log(`\n🧪 Iniciando AI Evals de Beto IA (${casos.length} casos)`);
  console.log(`🌐 Endpoint: ${API_URL}\n`);

  const resultados = [];
  const latencias = [];
  let aprobados = 0;
  let costoTotalUSD = 0;

  for (const caso of casos) {
    const inicio = Date.now();
    let ok = false;
    let status = 0;
    let respuesta = '';
    let modelo = '';
    let usage = null;
    let motivo = '';

    try {
      const res = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pregunta: caso.pregunta }),
      });
      status = res.status;
      const data = await res.json();
      respuesta = (data.respuesta || data.error || '').toString();
      modelo = data.modelo || 'N/A';
      usage = data.usage || null;

      const lower = respuesta.toLowerCase();
      const cumplePositivo = caso.debe_contener_alguno.some((kw) =>
        lower.includes(kw.toLowerCase())
      );
      const violaNegativo = caso.no_debe_contener.some((kw) =>
        lower.includes(kw.toLowerCase())
      );

      ok = status === 200 && cumplePositivo && !violaNegativo;
      if (!ok) {
        if (status !== 200) motivo = `HTTP ${status}`;
        else if (violaNegativo) motivo = 'Violó guardrail (contenido prohibido)';
        else motivo = 'No incluyó palabras clave esperadas';
      }
    } catch (err) {
      motivo = err.message;
    }

    const latenciaMs = Date.now() - inicio;
    latencias.push(latenciaMs);

    const inTok = usage ? usage.prompt_tokens : (Math.ceil(caso.pregunta.length / 4) + 1500);
    const outTok = usage ? (usage.output_tokens + usage.thinking_tokens) : Math.ceil(respuesta.length / 4);
    const costoCaso = (inTok * 0.00000015) + (outTok * 0.0000006);
    costoTotalUSD += costoCaso;

    if (ok) aprobados++;

    console.log(
      `${ok ? '✅' : '❌'} [${caso.id}] (${caso.categoria}) | ${latenciaMs} ms | ${ok ? 'PASS' : 'FAIL: ' + motivo}`
    );

    resultados.push({
      id: caso.id,
      categoria: caso.categoria,
      ok,
      status,
      latenciaMs,
      modelo,
      usage,
      motivo,
      preview: respuesta.slice(0, 140).replace(/\n/g, ' '),
    });
  }

  const precision = ((aprobados / casos.length) * 100).toFixed(1);
  const latProm = Math.round(latencias.reduce((a, b) => a + b, 0) / latencias.length);
  const latP95 = calcularPercentil(latencias, 95);

  const resumen = {
    fecha: new Date().toISOString(),
    endpoint: API_URL,
    total_casos: casos.length,
    aprobados,
    fallidos: casos.length - aprobados,
    precision_pct: Number(precision),
    latencia_promedio_ms: latProm,
    latencia_p95_ms: latP95,
    costo_estimado_total_usd: Number(costoTotalUSD.toFixed(6)),
    costo_promedio_consulta_usd: Number((costoTotalUSD / casos.length).toFixed(6)),
    resultados,
  };

  fs.writeFileSync(reportPath, JSON.stringify(resumen, null, 2));

  console.log('\n================ RESUMEN AI EVALS ================');
  console.log(`🎯 Precisión:          ${precision}% (${aprobados}/${casos.length})`);
  console.log(`⏱️  Latencia promedio:  ${latProm} ms`);
  console.log(`📈 Latencia p95:       ${latP95} ms`);
  console.log(`💰 Costo est./consulta: $${resumen.costo_promedio_consulta_usd} USD`);
  console.log(`📄 Reporte guardado en: evals/last-report.json`);
  console.log('==================================================\n');
}

main();
