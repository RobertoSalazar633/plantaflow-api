const CHAT_MODEL = process.env.GEMINI_CHAT_MODEL || 'gemini-4-neon';

async function generateRagAnswer(pregunta, fragmentos) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('GEMINI_API_KEY no configurada');

  if (!fragmentos || fragmentos.length === 0) {
    return {
      respuesta: 'No encontré información relevante en la base de conocimiento de PlantaFlow para responder esa pregunta.',
      modelo: CHAT_MODEL,
    };
  }

  const contexto = fragmentos
    .map((f, i) => `[Fuente ${i + 1}: ${f.titulo} | ${f.fuente || 'Sin fuente'} | Categoría: ${f.categoria}]\n${f.contenido}`)
    .join('\n\n---\n\n');

  const prompt = `Eres el asistente técnico oficial de PlantaFlow para operaciones de planta industrial (producción, recetas de marinado, calidad HACCP, cámaras de frío y despachos).

REGLAS ESTRICTAS:
1. Responde ÚNICAMENTE usando la información del CONTEXTO proporcionado abajo.
2. Si el contexto no contiene el dato exacto para responder, dilo claramente y NO inventes cifras, temperaturas ni porcentajes.
3. Sé claro, directo y práctico para operadores y jefes de planta.
4. Al final de los datos clave, cita la fuente entre paréntesis (por ejemplo: Fuente: Manual Producción v2).

CONTEXTO:
${contexto}

PREGUNTA DEL USUARIO:
${pregunta}`;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${CHAT_MODEL}:generateContent?key=${apiKey}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        maxOutputTokens: 4096,
      },
    }),
  });

  if (!res.ok) {
    throw new Error(`Error Gemini Generate (${res.status}): ${await res.text()}`);
  }

  const data = await res.json();
  const texto = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
  if (!texto) {
    throw new Error('Gemini no devolvió texto en la respuesta');
  }

  const u = data.usageMetadata || {};
  const usage = {
    prompt_tokens: u.promptTokenCount || 0,
    output_tokens: u.candidatesTokenCount || 0,
    thinking_tokens: u.thoughtsTokenCount || 0,
    total_tokens: u.totalTokenCount || 0,
  };
  return { respuesta: texto, modelo: CHAT_MODEL, usage };
}

module.exports = { generateRagAnswer, CHAT_MODEL };
