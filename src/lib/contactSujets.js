// Règles partagées pour les sujets thématiques de la page Contact et les
// questions collectées en amont des permanences/rencontres.
// Utilisé à la fois côté serveur (routes API + contact.astro) et côté client
// (espace Admin / Super Admin) pour éviter toute divergence de règles.

export const QUESTION_STATUTS = ['Nouvelle', 'Retenue', 'Traitée', 'Archivée'];

const DATE_ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Date du jour au format ISO YYYY-MM-DD en heure de Paris. */
export function todayParisIso(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Paris',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** Valide et normalise une date d'expiration ('' / null -> null, sinon YYYY-MM-DD valide). */
export function parseExpiresAt(raw) {
  if (raw === null || raw === undefined) return { valid: true, value: null };
  const s = String(raw).trim();
  if (!s) return { valid: true, value: null };
  if (!DATE_ISO_RE.test(s)) return { valid: false, value: null };
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
    return { valid: false, value: null };
  }
  return { valid: true, value: s };
}

/** Un sujet est expiré dès le lendemain de sa date `expires_at` (heure de Paris). */
export function isSujetExpired(sujet, today = todayParisIso()) {
  if (!sujet || !sujet.expires_at) return false;
  return String(sujet.expires_at) < today;
}

/** État calculé d'un sujet côté admin : 'Actif' | 'Expiré' | 'Suspendu'. */
export function sujetEtat(sujet, today = todayParisIso()) {
  if (!sujet?.actif) return 'Suspendu';
  if (isSujetExpired(sujet, today)) return 'Expiré';
  return 'Actif';
}

/** "2026-12-31" -> "31/12/2026" */
export function formatIsoDateFr(isoDate) {
  if (!isoDate || !DATE_ISO_RE.test(String(isoDate))) return '';
  const [y, m, d] = String(isoDate).split('-');
  return `${d}/${m}/${y}`;
}

/** Génère un slug URL propre pour les liens directs `/contact?sujet=<slug>`. */
export function slugifySujet(titre) {
  const base = String(titre ?? '')
    .toLowerCase()
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return base || 'sujet';
}
