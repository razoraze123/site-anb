// Catégories et normalisation sécurisée des liens externes pour la vitrine
// « Entrepreneurs » (/entrepreneurs + /admin + /superadmin).

export const ENTREPRENEUR_CATEGORIES = [
  'Restauration & Traiteur',
  'Tech & Digital',
  'Beauté & Mode',
  'Conseil & Services',
  'Artisanat & Création',
  'Commerce',
  'Événementiel',
  'Autre',
];

/**
 * Valide et normalise une URL externe (http/https uniquement — bloque
 * javascript:, data:, etc.). Retourne '' si vide, ou null si invalide.
 */
export function normalizeExternalUrl(raw) {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return '';
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (!['http:', 'https:'].includes(parsed.protocol)) return null;
    if (!parsed.hostname || !parsed.hostname.includes('.')) return null;
    return parsed.href;
  } catch {
    return null;
  }
}

/** Accepte un @handle Instagram ("@mon_compte") ou une URL http(s). */
export function normalizeInstagramUrl(raw) {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('@')) {
    const handle = trimmed.slice(1).trim();
    if (!/^[a-zA-Z0-9._]{1,30}$/.test(handle)) return null;
    return `https://www.instagram.com/${handle}/`;
  }
  return normalizeExternalUrl(trimmed);
}

/** Extrait la clé R2 depuis "/api/media/<key>" ou une clé brute. */
export function extractR2Key(value) {
  const s = String(value ?? '').trim();
  if (!s) return null;
  if (s.startsWith('/api/media/')) return s.slice('/api/media/'.length) || null;
  return s;
}
