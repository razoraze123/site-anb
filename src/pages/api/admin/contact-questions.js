import { env } from "cloudflare:workers";
import { requireRole, unauthorized } from "../../../lib/auth.js";
import { logActivity } from "../../../lib/journal.js";
import { QUESTION_STATUTS, todayParisIso } from "../../../lib/contactSujets.js";

export const prerender = false;

const MAX_NOTE_LENGTH = 2000;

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

    const [questionsRes, sujetsRes] = await Promise.all([
      db.prepare(
        `SELECT q.id, q.sujet_id, q.nom, q.email, q.contenu, q.statut, q.note_admin, q.created_at,
                s.titre AS sujet_titre, s.slug AS sujet_slug, s.expires_at AS sujet_expires_at, s.actif AS sujet_actif
         FROM contact_questions q
         JOIN contact_sujets s ON s.id = q.sujet_id
         ORDER BY q.created_at DESC, q.id DESC`
      ).all(),
      db.prepare(
        `SELECT s.id, s.titre, s.slug, s.description, s.expires_at, s.actif, s.ordre, s.created_at,
           (SELECT COUNT(*) FROM contact_questions q WHERE q.sujet_id = s.id) AS questions_count,
           (SELECT COUNT(*) FROM contact_questions q WHERE q.sujet_id = s.id AND q.statut = 'Nouvelle') AS nouvelles_count
         FROM contact_sujets s
         ORDER BY s.ordre ASC, s.id ASC`
      ).all(),
    ]);

    return new Response(JSON.stringify({
      questions: questionsRes.results,
      sujets: sujetsRes.results,
      today: todayParisIso(),
    }), {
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

    const existing = await db.prepare(
      `SELECT q.id, q.statut, q.note_admin, s.titre AS sujet_titre
       FROM contact_questions q
       JOIN contact_sujets s ON s.id = q.sujet_id
       WHERE q.id = ?`
    ).bind(id).first();

    if (!existing) {
      return new Response(JSON.stringify({ error: "Question introuvable." }), {
        status: 404,
        headers: { "Content-Type": "application/json" }
      });
    }

    const statut = body.statut !== undefined ? String(body.statut).trim() : existing.statut;
    const noteAdmin = body.note_admin !== undefined ? String(body.note_admin).trim() : existing.note_admin;

    if (!QUESTION_STATUTS.includes(statut)) {
      return new Response(JSON.stringify({ error: "Statut invalide." }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }
    if (noteAdmin.length > MAX_NOTE_LENGTH) {
      return new Response(JSON.stringify({ error: "La note interne dépasse la longueur autorisée." }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }

    await db.prepare(
      "UPDATE contact_questions SET statut = ?, note_admin = ? WHERE id = ?"
    ).bind(statut, noteAdmin, id).run();

    if (statut !== existing.statut) {
      await logActivity(db, context, user, "Mise à jour d'une question thématique", `#${id} (${existing.sujet_titre}) → ${statut}`);
    }

    return new Response(JSON.stringify({ success: true, statut, note_admin: noteAdmin }), {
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
    if (!Number.isInteger(id) || id <= 0) {
      return new Response(JSON.stringify({ error: "Le paramètre id est requis." }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }

    const question = await db.prepare(
      `SELECT q.id, q.statut, q.email, s.titre AS sujet_titre
       FROM contact_questions q
       JOIN contact_sujets s ON s.id = q.sujet_id
       WHERE q.id = ?`
    ).bind(id).first();

    if (!question) {
      return new Response(JSON.stringify({ error: "Question introuvable." }), {
        status: 404,
        headers: { "Content-Type": "application/json" }
      });
    }
    if (question.statut !== 'Archivée') {
      return new Response(JSON.stringify({ error: "Seule une question déjà archivée peut être supprimée." }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }

    await db.prepare("DELETE FROM contact_questions WHERE id = ?").bind(id).run();
    await logActivity(db, context, user, "Suppression d'une question thématique", `#${id} (${question.sujet_titre})`);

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
