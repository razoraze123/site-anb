import { env } from "cloudflare:workers";
import { requireRole, unauthorized } from "../../../lib/auth.js";
import { logActivity } from "../../../lib/journal.js";
import {
  ENTREPRENEUR_CATEGORIES,
  normalizeExternalUrl,
  normalizeInstagramUrl,
  extractR2Key,
} from "../../../lib/entrepreneursOptions.js";

export const prerender = false;

const MAX_LENGTHS = {
  nom_activite: 120,
  porteur: 120,
  zone: 120,
  description: 2000,
  telephone: 40,
  email: 200,
  url: 300,
};
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validatePayload(body, existing = null) {
  const nom_activite = body.nom_activite !== undefined ? String(body.nom_activite).trim() : (existing?.nom_activite ?? '');
  const porteur = body.porteur !== undefined ? String(body.porteur).trim() : (existing?.porteur ?? '');
  const categorie = body.categorie !== undefined ? String(body.categorie).trim() : (existing?.categorie ?? '');
  const description = body.description !== undefined ? String(body.description).trim() : (existing?.description ?? '');
  const zone = body.zone !== undefined ? String(body.zone).trim() : (existing?.zone ?? '');
  const telephone = body.telephone !== undefined ? String(body.telephone).trim() : (existing?.telephone ?? '');
  const email = body.email !== undefined ? String(body.email).trim() : (existing?.email ?? '');

  const photo = body.photo !== undefined ? extractR2Key(body.photo) : (existing?.photo ?? null);
  const mis_en_avant = body.mis_en_avant !== undefined ? (body.mis_en_avant ? 1 : 0) : (existing?.mis_en_avant ?? 0);
  const actif = body.actif !== undefined ? (body.actif ? 1 : 0) : (existing?.actif ?? 1);

  if (!nom_activite || !description) {
    return { error: "Le nom de l'activité et la présentation sont obligatoires." };
  }
  if (!ENTREPRENEUR_CATEGORIES.includes(categorie)) {
    return { error: "Veuillez choisir une catégorie valide." };
  }
  if (
    nom_activite.length > MAX_LENGTHS.nom_activite ||
    porteur.length > MAX_LENGTHS.porteur ||
    zone.length > MAX_LENGTHS.zone ||
    description.length > MAX_LENGTHS.description ||
    telephone.length > MAX_LENGTHS.telephone ||
    email.length > MAX_LENGTHS.email
  ) {
    return { error: "Un ou plusieurs champs dépassent la longueur autorisée." };
  }
  if (email && !EMAIL_RE.test(email)) {
    return { error: "Format d'adresse e-mail invalide." };
  }

  const rawSite = body.site_web !== undefined ? body.site_web : (existing?.site_web ?? '');
  const rawInsta = body.instagram !== undefined ? body.instagram : (existing?.instagram ?? '');
  const rawLinkedin = body.linkedin !== undefined ? body.linkedin : (existing?.linkedin ?? '');

  const site_web = normalizeExternalUrl(rawSite);
  if (site_web === null || site_web.length > MAX_LENGTHS.url) {
    return { error: "L'URL du site web est invalide (ex : https://exemple.fr)." };
  }
  const instagram = normalizeInstagramUrl(rawInsta);
  if (instagram === null || instagram.length > MAX_LENGTHS.url) {
    return { error: "Le lien ou compte Instagram est invalide (ex : @moncompte ou https://instagram.com/...)." };
  }
  const linkedin = normalizeExternalUrl(rawLinkedin);
  if (linkedin === null || linkedin.length > MAX_LENGTHS.url) {
    return { error: "L'URL LinkedIn est invalide (ex : https://linkedin.com/in/...)." };
  }

  return {
    data: {
      nom_activite,
      porteur,
      categorie,
      description,
      zone,
      photo,
      site_web,
      instagram,
      linkedin,
      telephone,
      email: email.toLowerCase(),
      mis_en_avant,
      actif,
    },
  };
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
      `SELECT id, nom_activite, porteur, categorie, description, zone, photo,
              site_web, instagram, linkedin, telephone, email, mis_en_avant, actif, ordre, created_at
       FROM entrepreneurs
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
    const parsed = validatePayload(body);
    if (parsed.error) {
      return new Response(JSON.stringify({ error: parsed.error }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }
    const d = parsed.data;

    const maxOrdre = await db.prepare("SELECT COALESCE(MAX(ordre), -1) AS m FROM entrepreneurs").first();
    const ordre = (maxOrdre?.m ?? -1) + 1;

    const result = await db.prepare(
      `INSERT INTO entrepreneurs
        (nom_activite, porteur, categorie, description, zone, photo, site_web, instagram, linkedin, telephone, email, mis_en_avant, actif, ordre)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      d.nom_activite, d.porteur, d.categorie, d.description, d.zone, d.photo,
      d.site_web, d.instagram, d.linkedin, d.telephone, d.email, d.mis_en_avant, d.actif, ordre
    ).run();

    await logActivity(db, context, user, "Ajout d'un entrepreneur", `${d.nom_activite}${d.porteur ? ` (${d.porteur})` : ''}`);

    return new Response(JSON.stringify({ success: true, id: result.meta.last_row_id }), {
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

    const existing = await db.prepare("SELECT * FROM entrepreneurs WHERE id = ?").bind(id).first();
    if (!existing) {
      return new Response(JSON.stringify({ error: "Fiche introuvable." }), {
        status: 404,
        headers: { "Content-Type": "application/json" }
      });
    }

    const parsed = validatePayload(body, existing);
    if (parsed.error) {
      return new Response(JSON.stringify({ error: parsed.error }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }
    const d = parsed.data;
    const ordre = Number.isFinite(body.ordre) ? body.ordre : existing.ordre;

    await db.prepare(
      `UPDATE entrepreneurs
       SET nom_activite = ?, porteur = ?, categorie = ?, description = ?, zone = ?, photo = ?,
           site_web = ?, instagram = ?, linkedin = ?, telephone = ?, email = ?, mis_en_avant = ?, actif = ?, ordre = ?
       WHERE id = ?`
    ).bind(
      d.nom_activite, d.porteur, d.categorie, d.description, d.zone, d.photo,
      d.site_web, d.instagram, d.linkedin, d.telephone, d.email, d.mis_en_avant, d.actif, ordre, id
    ).run();

    // Si une nouvelle photo remplace l'ancienne, on nettoie l'ancien objet R2 en best-effort.
    if (existing.photo && existing.photo !== d.photo && env.R2) {
      try { await env.R2.delete(existing.photo); } catch {}
    }

    await logActivity(db, context, user, "Modification d'un entrepreneur", d.nom_activite);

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
    if (!Number.isInteger(id) || id <= 0) {
      return new Response(JSON.stringify({ error: "Le paramètre id est requis." }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }

    const row = await db.prepare("SELECT nom_activite, photo FROM entrepreneurs WHERE id = ?").bind(id).first();
    if (!row) {
      return new Response(JSON.stringify({ error: "Fiche introuvable." }), {
        status: 404,
        headers: { "Content-Type": "application/json" }
      });
    }

    if (row.photo && env.R2) {
      try {
        await env.R2.delete(row.photo);
      } catch (r2Error) {
        return new Response(JSON.stringify({ error: `Échec de la suppression de l'image R2 : ${r2Error.message}` }), {
          status: 500,
          headers: { "Content-Type": "application/json" }
        });
      }
    }

    await db.prepare("DELETE FROM entrepreneurs WHERE id = ?").bind(id).run();
    await logActivity(db, context, user, "Suppression d'un entrepreneur", row.nom_activite);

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
