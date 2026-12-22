import { env } from "cloudflare:workers";
import { isRateLimited, tooManyRequests } from "../../lib/rateLimit.js";
import { isSujetExpired } from "../../lib/contactSujets.js";

export const prerender = false;

// Collecte publique des questions thématiques (hors mode "Libre" de /contact).
// Règles métier :
// - Nom facultatif, e-mail obligatoire, question obligatoire.
// - AUCUN e-mail envoyé à l'association (contrairement à POST /api/messages).
// - Stockage dans la table dédiée `contact_questions`, consultée uniquement par
//   les Admin / Super Admin pour préparer la permanence / rencontre.
const MAX_LENGTHS = { nom: 120, email: 200, contenu: 5000 };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(context) {
  try {
    if (await isRateLimited(context.request, { bucket: 'contact-questions', limit: 5, windowSeconds: 600 })) {
      return tooManyRequests();
    }

    const db = env.DB;
    if (!db) {
      return new Response(JSON.stringify({ error: "La base de données D1 (DB) n'est pas configurée." }), {
        status: 500,
        headers: { "Content-Type": "application/json" }
      });
    }

    const body = await context.request.json();
    const sujetId = Number(body.sujet_id);
    const nom = String(body.nom ?? '').trim();
    const email = String(body.email ?? '').trim();
    const contenu = String(body.contenu ?? body.message ?? '').trim();

    if (!Number.isInteger(sujetId) || sujetId <= 0) {
      return new Response(JSON.stringify({ error: "Veuillez sélectionner un sujet valide." }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }

    if (!email || !contenu) {
      return new Response(JSON.stringify({ error: "L'adresse e-mail et votre question sont obligatoires." }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }

    if (!EMAIL_RE.test(email)) {
      return new Response(JSON.stringify({ error: "Format d'adresse email invalide." }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }

    if (nom.length > MAX_LENGTHS.nom || email.length > MAX_LENGTHS.email || contenu.length > MAX_LENGTHS.contenu) {
      return new Response(JSON.stringify({ error: "Un ou plusieurs champs dépassent la longueur autorisée." }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }

    // Revalidation serveur de l'existence, de l'activation et de la date
    // d'expiration : même si un visiteur a gardé l'onglet ouvert après la
    // clôture du sujet, aucune question hors délai ne peut entrer en base.
    const sujet = await db.prepare(
      "SELECT id, titre, actif, expires_at FROM contact_sujets WHERE id = ?"
    ).bind(sujetId).first();

    if (!sujet || !sujet.actif || isSujetExpired(sujet)) {
      return new Response(JSON.stringify({
        error: "La collecte de questions pour ce sujet est désormais clôturée."
      }), {
        status: 410,
        headers: { "Content-Type": "application/json" }
      });
    }

    await db.prepare(
      `INSERT INTO contact_questions (sujet_id, nom, email, contenu, statut)
       VALUES (?, ?, ?, ?, 'Nouvelle')`
    ).bind(
      sujetId,
      nom,
      email.toLowerCase(),
      contenu
    ).run();

    return new Response(JSON.stringify({
      success: true,
      message: "Votre question a bien été enregistrée par le bureau pour préparer la rencontre."
    }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: "Une erreur est survenue lors de l'enregistrement." }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
}
