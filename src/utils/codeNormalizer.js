export function normalizeRawCode(rawValue) {
  if (!rawValue) return '';
  return String(rawValue)
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '')
    .replace(/^\d{2,4}-/, '');
}

export function buildCatalogKey(inventarioNro, sufijo = '') {
  const num = String(inventarioNro || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '')
    .replace(/^\d{2,4}-/, '');
  const suf = String(sufijo || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
  return `${num}${suf}`;
}

function appendCandidateVariants(candidates, rawCandidate) {
  if (!rawCandidate) return;

  const match = rawCandidate.match(/^(\d+)([A-Z0-9]*)$/);
  if (!match) {
    if (!candidates.some((c) => c.clave === rawCandidate)) {
      candidates.push({ clave: rawCandidate, soloNumero: '' });
    }
    return;
  }

  const [, digits, suffix] = match;

  if (suffix) {
    const withSuffix = `${digits}${suffix}`;
    if (!candidates.some((c) => c.clave === withSuffix)) {
      candidates.push({ clave: withSuffix, soloNumero: digits });
    }
  }

  if (!candidates.some((c) => c.clave === digits)) {
    candidates.push({ clave: digits, soloNumero: digits });
  }
}

export function buildLookupCandidates(rawValue) {
  const cleaned = normalizeRawCode(rawValue);
  if (!cleaned) return [];

  const candidates = [];

  // Si empieza con "314" seguido de uno o más ceros (ej. 3140015645 o 3140015645R),
  // probamos primero quitando "314" y los ceros intermedios de relleno.
  if (/^3140+/.test(cleaned)) {
    const strippedPrefix = cleaned.replace(/^3140+/, '');
    appendCandidateVariants(candidates, strippedPrefix);
  }

  // Luego probamos el valor normalizado tal como viene (ej. 15645, 15645R, 4595, 658).
  appendCandidateVariants(candidates, cleaned);

  return candidates;
}
