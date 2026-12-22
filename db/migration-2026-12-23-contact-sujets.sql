-- Migration 2026-12-23 : sujets thématiques expirables sur la page Contact
-- et base dédiée de questions collectées en amont des permanences/rencontres.
--
-- Séparé volontairement de la table `messages` :
-- - Sujet "Libre" -> flux classique (`messages` + notification mail Resend).
-- - Sujet thématique actif (ex. Expert-comptable, Avocat droit des étrangers)
--   -> enregistré dans `contact_questions`, AUCUN e-mail envoyé à l'association,
--   nom facultatif, e-mail obligatoire, consulté uniquement par le bureau
--   (Admin / Super Admin).

CREATE TABLE IF NOT EXISTS contact_sujets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  titre TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  -- Date ISO YYYY-MM-DD (inclus jusqu'à 23h59 heure de Paris). NULL = sans date de fin.
  expires_at TEXT,
  actif INTEGER NOT NULL DEFAULT 1,
  ordre INTEGER NOT NULL DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS contact_questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sujet_id INTEGER NOT NULL,
  nom TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL,
  contenu TEXT NOT NULL,
  statut TEXT NOT NULL DEFAULT 'Nouvelle',
  note_admin TEXT NOT NULL DEFAULT '',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (sujet_id) REFERENCES contact_sujets(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_contact_questions_sujet_id ON contact_questions(sujet_id);
CREATE INDEX IF NOT EXISTS idx_contact_questions_statut ON contact_questions(statut);

-- Sujets initiaux demandés pour démarrage (modifiables et expirables depuis l'admin).
-- Idempotent grâce à la contrainte UNIQUE sur `slug`.
INSERT OR IGNORE INTO contact_sujets (titre, slug, description, expires_at, actif, ordre) VALUES
('Expert-comptable', 'expert-comptable', 'Questions collectées en amont de notre prochaine rencontre avec un expert-comptable.', NULL, 1, 0),
('Avocat — Droit des étrangers', 'avocat-droit-etrangers', 'Questions collectées en amont de notre prochaine permanence en droit des étrangers.', NULL, 1, 1);
