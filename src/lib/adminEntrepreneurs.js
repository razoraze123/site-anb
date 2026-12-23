// Logique partagée de la vue « Entrepreneurs » (ViewEntrepreneurs.astro),
// utilisée à l'identique dans /admin et /superadmin.

import { escapeHtml, wireUploadZone, setUploadPreview, resetUploadZone } from './adminContent.js';

/**
 * @param {object} deps
 * @param {(pageKey: string) => void} deps.goPage
 * @param {(label: string, tone: string) => string} deps.getBadgeHtml
 */
export function createAdminEntrepreneurs({ goPage, getBadgeHtml }) {
  let items = [];
  let editingId = null;
  let wired = false;

  async function load() {
    const container = document.getElementById('entrepreneurs-list-container');
    if (container && items.length === 0) {
      container.innerHTML = '<div style="padding:24px; text-align:center; color:#5a655f; font-size:13.5px;">Chargement…</div>';
    }
    try {
      const res = await fetch('/api/admin/entrepreneurs');
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error || 'Erreur de chargement.');
      items = payload.entrepreneurs || [];
      render();
    } catch (err) {
      if (container) {
        container.innerHTML = `<div style="padding:24px; text-align:center; color:#B14524; font-size:13.5px;">${escapeHtml(err.message)}</div>`;
      }
    }
  }

  function resetForm() {
    editingId = null;
    const heading = document.getElementById('entrepreneur-form-heading');
    const submitBtn = document.getElementById('publish-entrepreneur-submit-btn');
    if (heading) heading.textContent = 'Ajouter un entrepreneur';
    if (submitBtn) submitBtn.textContent = 'Enregistrer la fiche';
    const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    setVal('entrepreneur-form-nom-activite', '');
    setVal('entrepreneur-form-porteur', '');
    setVal('entrepreneur-form-zone', '');
    setVal('entrepreneur-form-description', '');
    setVal('entrepreneur-form-site', '');
    setVal('entrepreneur-form-instagram', '');
    setVal('entrepreneur-form-linkedin', '');
    setVal('entrepreneur-form-telephone', '');
    setVal('entrepreneur-form-email', '');
    const catEl = document.getElementById('entrepreneur-form-categorie');
    if (catEl && catEl.options.length > 0) catEl.selectedIndex = 0;
    const featEl = document.getElementById('entrepreneur-form-featured');
    if (featEl) featEl.checked = false;
    resetUploadZone('entrepreneur');
    document.getElementById('entrepreneur-clear-photo-btn')?.classList.add('hidden');
    document.getElementById('entrepreneur-publish-success-alert')?.classList.add('hidden');
  }

  function openEdit(item) {
    resetForm();
    editingId = item.id;
    const heading = document.getElementById('entrepreneur-form-heading');
    const submitBtn = document.getElementById('publish-entrepreneur-submit-btn');
    if (heading) heading.textContent = `Modifier « ${item.nom_activite} »`;
    if (submitBtn) submitBtn.textContent = 'Mettre à jour';

    const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v || ''; };
    setVal('entrepreneur-form-nom-activite', item.nom_activite);
    setVal('entrepreneur-form-porteur', item.porteur);
    setVal('entrepreneur-form-categorie', item.categorie);
    setVal('entrepreneur-form-zone', item.zone);
    setVal('entrepreneur-form-description', item.description);
    setVal('entrepreneur-form-site', item.site_web);
    setVal('entrepreneur-form-instagram', item.instagram);
    setVal('entrepreneur-form-linkedin', item.linkedin);
    setVal('entrepreneur-form-telephone', item.telephone);
    setVal('entrepreneur-form-email', item.email);
    const featEl = document.getElementById('entrepreneur-form-featured');
    if (featEl) featEl.checked = Boolean(item.mis_en_avant);

    if (item.photo_url) {
      setUploadPreview('entrepreneur', item.photo_url);
      document.getElementById('entrepreneur-clear-photo-btn')?.classList.remove('hidden');
    }
    goPage('entrepreneurs-new');
  }

  function render() {
    const container = document.getElementById('entrepreneurs-list-container');
    if (!container) return;
    container.innerHTML = '';

    if (items.length === 0) {
      container.innerHTML = '<div style="background:#FFFFFF; border-radius:20px; padding:34px; text-align:center; color:#5a655f; font-size:14px;">Aucun entrepreneur référencé pour l\'instant. Cliquez sur « + Ajouter un entrepreneur » pour créer la première fiche.</div>';
      return;
    }

    items.forEach((e) => {
      const thumbStyle = e.photo_url
        ? `background:#FFFFFF url('${escapeHtml(e.photo_url)}') center/contain no-repeat; border:1px solid rgba(31,41,37,0.08);`
        : 'background:linear-gradient(150deg,#176B4D,#1F2925);';
      const initials = escapeHtml((e.nom_activite || '?').trim().slice(0, 2).toUpperCase());

      const linksSummary = [
        e.site_web ? 'Site web' : '',
        e.instagram ? 'Instagram' : '',
        e.linkedin ? 'LinkedIn' : '',
        e.telephone ? 'Tél.' : '',
        e.email ? 'E-mail' : '',
      ].filter(Boolean).join(' · ');

      const card = document.createElement('div');
      card.style.cssText = 'background:#FFFFFF; border-radius:20px; padding:18px 20px; box-shadow:0 8px 24px rgba(31,41,37,0.05); display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:16px;';
      card.innerHTML = `
        <div style="display:flex; align-items:center; gap:16px; flex:1 1 280px; min-width:0;">
          <div style="width:62px; height:62px; border-radius:14px; flex-shrink:0; display:flex; align-items:center; justify-content:center; ${thumbStyle}">
            ${e.photo_url ? '' : `<span style="color:rgba(255,255,255,0.6); font-weight:800; font-size:15px;">${initials}</span>`}
          </div>
          <div style="min-width:0; flex:1;">
            <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
              <span style="font-size:15.5px; font-weight:800; color:#1F2925;">${escapeHtml(e.nom_activite)}</span>
              ${getBadgeHtml(e.categorie, 'g')}
              ${e.mis_en_avant ? getBadgeHtml('★ À la une', 'o') : ''}
              ${!e.actif ? getBadgeHtml('Masqué', 'n') : ''}
            </div>
            <div style="font-size:13px; color:#5a655f; margin-top:3px;">
              ${e.porteur ? `Par <strong>${escapeHtml(e.porteur)}</strong>` : 'Porteur non renseigné'}${e.zone ? ` · ${escapeHtml(e.zone)}` : ''}
            </div>
            <div style="font-size:12px; color:#9aa39c; margin-top:3px;">
              ${linksSummary ? `Liens : ${escapeHtml(linksSummary)}` : 'Aucun lien externe renseigné'}
            </div>
          </div>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
          <button type="button" class="ent-edit-btn" style="background:#176B4D; color:#FFFFFF; border:none; padding:8px 15px; border-radius:999px; font-size:12.5px; font-weight:700; cursor:pointer;">Modifier</button>
          <button type="button" class="ent-feature-btn" style="background:${e.mis_en_avant ? 'rgba(233,120,36,0.16)' : '#F8F4EC'}; color:${e.mis_en_avant ? '#B75E12' : '#1F2925'}; border:none; padding:8px 14px; border-radius:999px; font-size:12.5px; font-weight:700; cursor:pointer;">${e.mis_en_avant ? 'Retirer À la une' : '★ À la une'}</button>
          <button type="button" class="ent-toggle-btn" style="background:transparent; color:#5a655f; border:1px solid rgba(31,41,37,0.18); padding:7px 14px; border-radius:999px; font-size:12.5px; font-weight:700; cursor:pointer;">${e.actif ? 'Masquer' : 'Afficher'}</button>
          <button type="button" class="ent-delete-btn" style="background:rgba(177,69,36,0.08); color:#B14524; border:none; padding:8px 14px; border-radius:999px; font-size:12.5px; font-weight:700; cursor:pointer;">Suppr.</button>
        </div>
      `;

      card.querySelector('.ent-edit-btn').addEventListener('click', () => openEdit(e));

      card.querySelector('.ent-feature-btn').addEventListener('click', async () => {
        try {
          const res = await fetch('/api/admin/entrepreneurs', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: e.id, mis_en_avant: e.mis_en_avant ? 0 : 1 }),
          });
          const payload = await res.json();
          if (!res.ok) throw new Error(payload.error || 'Erreur serveur.');
          await load();
        } catch (err) {
          alert(err.message);
        }
      });

      card.querySelector('.ent-toggle-btn').addEventListener('click', async () => {
        try {
          const res = await fetch('/api/admin/entrepreneurs', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: e.id, actif: e.actif ? 0 : 1 }),
          });
          const payload = await res.json();
          if (!res.ok) throw new Error(payload.error || 'Erreur serveur.');
          await load();
        } catch (err) {
          alert(err.message);
        }
      });

      card.querySelector('.ent-delete-btn').addEventListener('click', async () => {
        if (!confirm(`Supprimer définitivement la fiche « ${e.nom_activite} » ?`)) return;
        try {
          const res = await fetch(`/api/admin/entrepreneurs?id=${e.id}`, { method: 'DELETE' });
          const payload = await res.json();
          if (!res.ok) throw new Error(payload.error || 'Erreur lors de la suppression.');
          await load();
        } catch (err) {
          alert(err.message);
        }
      });

      container.appendChild(card);
    });
  }

  function wire() {
    if (wired) return;
    wired = true;

    wireUploadZone('entrepreneur');

    // Affiche le bouton « Retirer l'image » dès qu'un upload réussit.
    const fileInput = document.getElementById('entrepreneur-image-input');
    fileInput?.addEventListener('change', () => {
      setTimeout(() => {
        const val = document.getElementById('entrepreneur-form-image-url')?.value;
        document.getElementById('entrepreneur-clear-photo-btn')?.classList.toggle('hidden', !val);
      }, 600);
    });

    document.getElementById('entrepreneur-clear-photo-btn')?.addEventListener('click', () => {
      resetUploadZone('entrepreneur');
      document.getElementById('entrepreneur-clear-photo-btn')?.classList.add('hidden');
    });

    document.getElementById('publish-entrepreneur-submit-btn')?.addEventListener('click', async () => {
      const getVal = (id) => (document.getElementById(id)?.value || '').trim();
      const nom_activite = getVal('entrepreneur-form-nom-activite');
      const porteur = getVal('entrepreneur-form-porteur');
      const categorie = getVal('entrepreneur-form-categorie');
      const zone = getVal('entrepreneur-form-zone');
      const description = getVal('entrepreneur-form-description');
      const photo = getVal('entrepreneur-form-image-url');
      const site_web = getVal('entrepreneur-form-site');
      const instagram = getVal('entrepreneur-form-instagram');
      const linkedin = getVal('entrepreneur-form-linkedin');
      const telephone = getVal('entrepreneur-form-telephone');
      const email = getVal('entrepreneur-form-email');
      const mis_en_avant = Boolean(document.getElementById('entrepreneur-form-featured')?.checked);

      if (!nom_activite || !description) {
        alert("Veuillez remplir le nom de l'activité et sa présentation.");
        return;
      }

      const isEdit = editingId !== null;
      try {
        const res = await fetch('/api/admin/entrepreneurs', {
          method: isEdit ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...(isEdit ? { id: editingId } : {}),
            nom_activite,
            porteur,
            categorie,
            zone,
            description,
            photo: photo || null,
            site_web,
            instagram,
            linkedin,
            telephone,
            email,
            mis_en_avant,
          }),
        });
        const payload = await res.json();
        if (!res.ok) throw new Error(payload.error || 'Erreur serveur.');

        const alertBox = document.getElementById('entrepreneur-publish-success-alert');
        alertBox?.classList.remove('hidden');
        await load();
        setTimeout(() => {
          alertBox?.classList.add('hidden');
          resetForm();
          goPage('entrepreneurs');
        }, 900);
      } catch (err) {
        alert(err.message);
      }
    });
  }

  return { wire, load, resetForm };
}
