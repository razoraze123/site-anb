-- Migration 2026-12-23 : vitrine des entrepreneurs & indépendants de la communauté.
-- Volontairement AUCUN seed fictif : les fiches sont ajoutées et gérées par le
-- bureau (Admin / Super Admin) depuis l'espace d'administration.

CREATE TABLE IF NOT EXISTS entrepreneurs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nom_activite TEXT NOT NULL,
  porteur TEXT NOT NULL DEFAULT '',
  categorie TEXT NOT NULL,
  description TEXT NOT NULL,
  zone TEXT NOT NULL DEFAULT '',
  photo TEXT,
  site_web TEXT NOT NULL DEFAULT '',
  instagram TEXT NOT NULL DEFAULT '',
  linkedin TEXT NOT NULL DEFAULT '',
  telephone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  mis_en_avant INTEGER NOT NULL DEFAULT 0,
  actif INTEGER NOT NULL DEFAULT 1,
  ordre INTEGER NOT NULL DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_entrepreneurs_actif ON entrepreneurs(actif);
