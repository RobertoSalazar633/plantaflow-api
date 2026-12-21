function chunkText(texto, { maxChars = 800, overlap = 120 } = {}) {
  if (!texto || typeof texto !== 'string') return [];
  const limpio = texto.replace(/\r\n/g, '\n').trim();
  if (!limpio) return [];

  const parrafos = limpio.split(/\n{2,}/).map(p => p.trim()).filter(Boolean);
  const chunks = [];
  let actual = '';

  for (const parrafo of parrafos) {
    if ((actual + '\n\n' + parrafo).trim().length <= maxChars) {
      actual = actual ? `${actual}\n\n${parrafo}` : parrafo;
    } else {
      if (actual) chunks.push(actual);
      if (parrafo.length <= maxChars) {
        const cola = actual ? actual.slice(-overlap).trim() : '';
        actual = cola ? `${cola}\n\n${parrafo}` : parrafo;
      } else {
        const oraciones = parrafo.split(/(?<=[.!?])\s+/);
        actual = '';
        for (const oracion of oraciones) {
          if ((actual + ' ' + oracion).trim().length <= maxChars) {
            actual = actual ? `${actual} ${oracion}` : oracion;
          } else {
            if (actual) chunks.push(actual);
            actual = oracion;
          }
        }
      }
    }
  }
  if (actual) chunks.push(actual);
  return chunks;
}

module.exports = { chunkText };
