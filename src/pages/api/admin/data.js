import { env } from "cloudflare:workers";
import { requireRole, unauthorized } from "../../../lib/auth.js";

export const prerender = false;

export async function GET(context) {
  try {
    const user = await requireRole(context, ['admin', 'super_admin']);
    if (!user) return unauthorized();

    const db = env.DB;
    if (!db) {
      return new Response(JSON.stringify({ error: "La base de données D1 (DB) n'est pas configurée dans env. Veuillez vérifier wrangler.jsonc." }), {
        status: 500,
        headers: { "Content-Type": "application/json" }
      });
    }

    // Retrieve all datasets
    const actualitesRes = await db.prepare("SELECT * FROM actualites ORDER BY created_at DESC").all();
    const evenementsRes = await db.prepare(
      `SELECT id, title, date, event_date, place, category, max_places, status, inscriptions_ouvertes, bg_gradient, created_at,
        (SELECT COUNT(*) FROM inscriptions i WHERE i.event_id = evenements.id) AS registered_count
       FROM evenements ORDER BY event_date IS NULL, event_date ASC`
    ).all();
    const inscriptionsRes = await db.prepare("SELECT * FROM inscriptions ORDER BY created_at DESC").all();
    const messagesRes = await db.prepare("SELECT * FROM messages ORDER BY created_at DESC").all();
    const recensementRes = await db.prepare("SELECT * FROM recensement ORDER BY created_at DESC").all();

    // Historique des réponses, regroupé par message — évite une route
    // dédiée : /admin charge déjà tout via ce seul endpoint (renderMessages
    // lit data.messages tel quel, voir adminContent.js).
    const reponsesRes = await db.prepare("SELECT * FROM message_reponses ORDER BY created_at ASC").all();
    const reponsesByMessageId = {};
    for (const r of reponsesRes.results) {
      (reponsesByMessageId[r.message_id] ||= []).push(r);
    }
    const messagesWithReponses = messagesRes.results.map((m) => ({
      ...m,
      reponses: reponsesByMessageId[m.id] || [],
    }));

    // Nouvelles questions thématiques pour l'encart « À traiter en priorité »
    // du dashboard (puisqu'aucun e-mail d'alerte n'est envoyé à l'association).
    let contactQuestionsNouvelles = [];
    try {
      const qRes = await db.prepare(
        `SELECT q.id, q.sujet_id, q.nom, q.email, q.statut, q.created_at, s.titre AS sujet_titre
         FROM contact_questions q
         JOIN contact_sujets s ON s.id = q.sujet_id
         WHERE q.statut = 'Nouvelle'
         ORDER BY q.created_at DESC`
      ).all();
      contactQuestionsNouvelles = qRes.results;
    } catch { /* table absente sur un environnement non encore migré */ }

    return new Response(JSON.stringify({
      actualites: actualitesRes.results,
      evenements: evenementsRes.results,
      inscriptions: inscriptionsRes.results,
      messages: messagesWithReponses,
      recensement: recensementRes.results,
      contact_questions_nouvelles: contactQuestionsNouvelles,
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
