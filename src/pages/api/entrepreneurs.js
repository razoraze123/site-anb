import { env } from "cloudflare:workers";

export const prerender = false;

// Liste publique des entrepreneurs/indépendants actifs (vitrine /entrepreneurs).
export async function GET() {
  try {
    const db = env.DB;
    if (!db) {
      return new Response(JSON.stringify({ entrepreneurs: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }

    const { results } = await db.prepare(
      `SELECT id, nom_activite, porteur, categorie, description, zone, photo,
              site_web, instagram, linkedin, telephone, email, mis_en_avant, ordre
       FROM entrepreneurs
       WHERE actif = 1
       ORDER BY mis_en_avant DESC, ordre ASC, id DESC`
    ).all();

    const entrepreneurs = results.map((e) => ({
      ...e,
      photo_url: e.photo ? `/api/media/${e.photo}` : null,
    }));

    return new Response(JSON.stringify({ entrepreneurs }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: "Impossible de charger les entrepreneurs." }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
}
