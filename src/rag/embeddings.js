const EMBEDDING_MODEL = process.env.GEMINI_EMBEDDING_MODEL || 'gemini-embedding-001';
const VECTOR_DIM = 768;

async function embedText(text, taskType = 'RETRIEVAL_DOCUMENT') {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('GEMINI_API_KEY no configurada');

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${EMBEDDING_MODEL}:embedContent?key=${apiKey}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: `models/${EMBEDDING_MODEL}`,
      content: { parts: [{ text }] },
      taskType,
      outputDimensionality: VECTOR_DIM,
    }),
  });

  if (!res.ok) throw new Error(`Error Gemini (${res.status}): ${await res.text()}`);
  const data = await res.json();
  const values = data?.embedding?.values;
  if (!Array.isArray(values) || values.length !== VECTOR_DIM) {
    throw new Error(`Vector inválido (dimensión: ${values?.length || 0})`);
  }
  return values;
}

function toPgVector(values) {
  return `[${values.join(',')}]`;
}

module.exports = { embedText, toPgVector, VECTOR_DIM };
