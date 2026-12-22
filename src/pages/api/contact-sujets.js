import { env } from "cloudflare:workers";
import { todayParisIso } from "../../lib/contactSujets.js";

export const prerender = false;

// Liste publique des sujets thématiques actuellement ouverts sur /contact :
// uniquement les sujets actifs dont la date d'expiration n'est pas dépassée
// (heure de Paris). Le choix "Libre" est ajouté côté formulaire.
export async function GET() {
  try {
    const db = env.DB;
    if (!db) {
      return new Response(JSON.stringify({ sujets: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }

    const today = todayParisIso();
    const { results } = await db.prepare(
      `SELECT id, titre, slug, description, expires_at
       FROM contact_sujets
       WHERE actif = 1 AND (expires_at IS NULL OR expires_at >= ?)
       ORDER BY ordre ASC, id ASC`
    ).bind(today).all();

    return new Response(JSON.stringify({ sujets: results }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: "Impossible de charger les sujets." }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
}
