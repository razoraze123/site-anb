import { env } from "cloudflare:workers";
import { requireRole, unauthorized } from "../../../lib/auth.js";
import { logActivity } from "../../../lib/journal.js";
import { parseExpiresAt, slugifySujet, todayParisIso } from "../../../lib/contactSujets.js";

export const prerender = false;

const MAX_LENGTHS = { titre: 120, description: 400 };

async function generateUniqueSlug(db, titre) {
  const base = slugifySujet(titre);
  let candidate = base;
  let suffix = 2;
  while (true) {
    const existing = await db.prepare("SELECT id FROM contact_sujets WHERE slug = ?").bind(candidate).first();
    if (!existing) return candidate;
    candidate = `${base}-${suffix++}`;
  }
}

export async function GET(context) {
  try {
    const user = await requireRole(context, ['admin', 'super_admin']);
    if (!user) return unauthorized();

    const db = env.DB;
    if (!db) {
      return new Response(JSON.stringify({ error: "La base de données D1 (DB) n'est pas configurée dans env." }), {
        status: 500,
        headers: { "Content-Type": "application/json" }
      });
    }

    const { results } = await db.prepare(
      `SELECT s.id, s.titre, s.slug, s.description, s.expires_at, s.actif, s.ordre, s.created_at,
         (SELECT COUNT(*) FROM contact_questions q WHERE q.sujet_id = s.id) AS questions_count,
         (SELECT COUNT(*) FROM contact_questions q WHERE q.sujet_id = s.id AND q.statut = 'Nouvelle') AS nouvelles_count
       FROM contact_sujets s
       ORDER BY s.ordre ASC, s.id ASC`
    ).all();

    return new Response(JSON.stringify({ sujets: results, today: todayParisIso() }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
}

export async function POST(context) {
  try {
    const user = await requireRole(context, ['admin', 'super_admin']);
    if (!user) return unauthorized();

    const db = env.DB;
    if (!db) {
      return new Response(JSON.stringify({ error: "La base de données D1 (DB) n'est pas configurée dans env." }), {
        status: 500,
        headers: { "Content-Type": "application/json" }
      });
    }

    const body = await context.request.json();
    const titre = String(body.titre ?? '').trim();
    const description = String(body.description ?? '').trim();
    const expires = parseExpiresAt(body.expires_at);
    const actif = body.actif === false || body.actif === 0 ? 0 : 1;

    if (!titre) {
      return new Response(JSON.stringify({ error: "L'intitulé du sujet est obligatoire." }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }
    if (titre.length > MAX_LENGTHS.titre || description.length > MAX_LENGTHS.description) {
      return new Response(JSON.stringify({ error: "Un ou plusieurs champs dépassent la longueur autorisée." }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }
    if (!expires.valid) {
      return new Response(JSON.stringify({ error: "Format de date d'expiration invalide (AAAA-MM-JJ attendu)." }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }

    const slug = await generateUniqueSlug(db, titre);
    const maxOrdre = await db.prepare("SELECT COALESCE(MAX(ordre), -1) AS m FROM contact_sujets").first();
    const ordre = (maxOrdre?.m ?? -1) + 1;

    const result = await db.prepare(
      `INSERT INTO contact_sujets (titre, slug, description, expires_at, actif, ordre)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).bind(titre, slug, description, expires.value, actif, ordre).run();

    await logActivity(db, context, user, "Création d'un sujet Contact", `${titre}${expires.value ? ` (expire le ${expires.value})` : ''}`);

    return new Response(JSON.stringify({ success: true, id: result.meta.last_row_id, slug }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
}

export async function PUT(context) {
  try {
    const user = await requireRole(context, ['admin', 'super_admin']);
    if (!user) return unauthorized();

    const db = env.DB;
    if (!db) {
      return new Response(JSON.stringify({ error: "La base de données D1 (DB) n'est pas configurée dans env." }), {
        status: 500,
        headers: { "Content-Type": "application/json" }
      });
    }

    const body = await context.request.json();
    const id = Number(body.id);
    if (!Number.isInteger(id) || id <= 0) {
      return new Response(JSON.stringify({ error: "Le paramètre id est requis." }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }

    const existing = await db.prepare("SELECT * FROM contact_sujets WHERE id = ?").bind(id).first();
    if (!existing) {
      return new Response(JSON.stringify({ error: "Sujet introuvable." }), {
        status: 404,
        headers: { "Content-Type": "application/json" }
      });
    }

    const titre = body.titre !== undefined ? String(body.titre).trim() : existing.titre;
    const description = body.description !== undefined ? String(body.description).trim() : existing.description;
    const expires = body.expires_at !== undefined ? parseExpiresAt(body.expires_at) : { valid: true, value: existing.expires_at };
    const actif = body.actif !== undefined ? (body.actif ? 1 : 0) : existing.actif;

    if (!titre) {
      return new Response(JSON.stringify({ error: "L'intitulé du sujet est obligatoire." }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }
    if (titre.length > MAX_LENGTHS.titre || description.length > MAX_LENGTHS.description) {
      return new Response(JSON.stringify({ error: "Un ou plusieurs champs dépassent la longueur autorisée." }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }
    if (!expires.valid) {
      return new Response(JSON.stringify({ error: "Format de date d'expiration invalide (AAAA-MM-JJ attendu)." }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }

    await db.prepare(
      `UPDATE contact_sujets
       SET titre = ?, description = ?, expires_at = ?, actif = ?
       WHERE id = ?`
    ).bind(titre, description, expires.value, actif, id).run();

    await logActivity(db, context, user, "Modification d'un sujet Contact", `${titre} (${actif ? 'actif' : 'suspendu'}${expires.value ? `, expire le ${expires.value}` : ''})`);

    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
}

export async function DELETE(context) {
  try {
    const user = await requireRole(context, ['admin', 'super_admin']);
    if (!user) return unauthorized();

    const db = env.DB;
    if (!db) {
      return new Response(JSON.stringify({ error: "La base de données D1 (DB) n'est pas configurée dans env." }), {
        status: 500,
        headers: { "Content-Type": "application/json" }
      });
    }

    const { searchParams } = new URL(context.request.url);
    const id = Number(searchParams.get('id'));
    const confirm = searchParams.get('confirm') === '1';

    if (!Number.isInteger(id) || id <= 0) {
      return new Response(JSON.stringify({ error: "Le paramètre id est requis." }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }

    const sujet = await db.prepare("SELECT id, titre FROM contact_sujets WHERE id = ?").bind(id).first();
    if (!sujet) {
      return new Response(JSON.stringify({ error: "Sujet introuvable." }), {
        status: 404,
        headers: { "Content-Type": "application/json" }
      });
    }

    const countRow = await db.prepare(
      "SELECT COUNT(*) AS cnt FROM contact_questions WHERE sujet_id = ?"
    ).bind(id).first();
    const questionsCount = countRow?.cnt ?? 0;

    if (questionsCount > 0 && !confirm) {
      return new Response(JSON.stringify({
        error: `Ce sujet contient ${questionsCount} question(s) enregistrée(s). Confirmez pour tout supprimer.`,
        needsConfirmation: true,
        questionsCount,
      }), {
        status: 409,
        headers: { "Content-Type": "application/json" }
      });
    }

    await db.prepare("DELETE FROM contact_sujets WHERE id = ?").bind(id).run();
    await logActivity(db, context, user, "Suppression d'un sujet Contact", `${sujet.titre}${questionsCount ? ` (${questionsCount} question(s) supprimée(s))` : ''}`);

    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
}
