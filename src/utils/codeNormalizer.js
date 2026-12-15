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

export function buildLookupCandidates(rawValue) {
  const cleaned = normalizeRawCode(rawValue);
  if (!cleaned) return [];

  const match = cleaned.match(/^(\d+)([A-Z0-9]*)$/);
  if (!match) {
    return [{ clave: cleaned, soloNumero: '' }];
  }

  const [, digits, suffix] = match;
  const candidates = [];

  if (suffix) {
    candidates.push({ clave: `${digits}${suffix}`, soloNumero: digits });
  }
  candidates.push({ clave: digits, soloNumero: digits });

  return candidates;
}