// Logique partagée de la vue « Questions thématiques » (src/components/admin/ViewQuestions.astro),
// utilisée à l'identique dans /admin et /superadmin.
// Module dédié (plutôt que d'alourdir adminContent.js) sur le même modèle que dashboardCore.js.

import { escapeHtml } from './adminContent.js';
import { QUESTION_STATUTS, sujetEtat, formatIsoDateFr } from './contactSujets.js';

const CSV_BOM = String.fromCharCode(0xFEFF);

const parisDateTime = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Europe/Paris',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

function formatSqlDateParis(sqlDate) {
  const date = sqlDate ? new Date(`${sqlDate.replace(' ', 'T')}Z`) : null;
  if (!date || Number.isNaN(date.getTime())) return '—';
  return parisDateTime.format(date);
}

/**
 * @param {object} deps
 * @param {(label: string, tone: string) => string} deps.getBadgeHtml
 */
export function createAdminQuestions({ getBadgeHtml }) {
  const state = {
    mode: 'questions', // 'questions' | 'sujets'
    sujetFilter: 'all',
    statusFilter: 'Toutes',
    selectedQuestionId: null,
    editingSujetId: null,
  };

  let questions = [];
  let sujets = [];
  let today = '';
  let wired = false;

  async function load() {
    const listEl = document.getElementById('questions-list-container');
    if (listEl && questions.length === 0) {
      listEl.innerHTML = '<div style="padding:20px; text-align:center; color:#5a655f; font-size:13.5px;">Chargement…</div>';
    }
    try {
      const res = await fetch('/api/admin/contact-questions');
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error || 'Erreur de chargement.');
      questions = payload.questions || [];
      sujets = payload.sujets || [];
      today = payload.today || '';
      render();
    } catch (err) {
      if (listEl) {
        listEl.innerHTML = `<div style="padding:20px; text-align:center; color:#B14524; font-size:13.5px;">${escapeHtml(err.message)}</div>`;
      }
    }
  }

  function renderModeTabs() {
    const nouvellesCount = questions.filter((q) => q.statut === 'Nouvelle').length;
    const actifsCount = sujets.filter((s) => sujetEtat(s, today) === 'Actif').length;

    document.querySelectorAll('#questions-mode-tabs button[data-qtab]').forEach((btn) => {
      const key = btn.dataset.qtab;
      const active = state.mode === key;
      btn.style.background = active ? '#176B4D' : 'transparent';
      btn.style.color = active ? '#FFFFFF' : '#176B4D';
      if (key === 'questions') {
        btn.textContent = nouvellesCount > 0 ? `Questions reçues (${nouvellesCount})` : 'Questions reçues';
      } else {
        btn.textContent = `Gérer les sujets (${actifsCount} actif${actifsCount > 1 ? 's' : ''})`;
      }
    });

    const listPanel = document.getElementById('questions-panel-list');
    const sujetsPanel = document.getElementById('questions-panel-sujets');
    if (listPanel) listPanel.classList.toggle('hidden', state.mode !== 'questions');
    if (sujetsPanel) sujetsPanel.classList.toggle('hidden', state.mode !== 'sujets');
  }

  function getFilteredQuestions() {
    return questions.filter((q) => {
      if (state.sujetFilter !== 'all' && String(q.sujet_id) !== String(state.sujetFilter)) return false;
      if (state.statusFilter !== 'Toutes' && q.statut !== state.statusFilter) return false;
      return true;
    });
  }

  function renderSujetFilterSelect() {
    const select = document.getElementById('questions-sujet-filter');
    if (!select) return;
    const prev = state.sujetFilter;
    select.innerHTML = `<option value="all">Tous les sujets (${questions.length})</option>`;
    sujets.forEach((s) => {
      const etat = sujetEtat(s, today);
      const suffix = etat === 'Actif' ? '' : ` [${etat}]`;
      const opt = document.createElement('option');
      opt.value = String(s.id);
      opt.textContent = `${s.titre}${suffix} (${s.questions_count || 0})`;
      select.appendChild(opt);
    });
    if (prev !== 'all' && !sujets.some((s) => String(s.id) === String(prev))) {
      state.sujetFilter = 'all';
    }
    select.value = state.sujetFilter;
  }

  function renderStatusPills() {
    const container = document.getElementById('questions-status-tabs');
    if (!container) return;
    const basePool = state.sujetFilter === 'all'
      ? questions
      : questions.filter((q) => String(q.sujet_id) === String(state.sujetFilter));

    const defs = ['Toutes', ...QUESTION_STATUTS];
    container.innerHTML = defs.map((label) => {
      const count = label === 'Toutes' ? basePool.length : basePool.filter((q) => q.statut === label).length;
      const active = state.statusFilter === label;
      return `<button type="button" class="q-status-pill" data-status="${escapeHtml(label)}" style="padding:7px 13px; border-radius:10px; font-size:12.5px; font-weight:700; border:none; cursor:pointer; background:${active ? '#176B4D' : '#F8F4EC'}; color:${active ? '#FFFFFF' : '#1F2925'};">${escapeHtml(label)} <span style="opacity:0.65; font-weight:600;">${count}</span></button>`;
    }).join('');
  }

  function statusTone(statut) {
    if (statut === 'Nouvelle') return 'o';
    if (statut === 'Retenue' || statut === 'Traitée') return 'g';
    return 'n';
  }

  function renderQuestionsListAndDetail() {
    renderSujetFilterSelect();
    renderStatusPills();

    const listEl = document.getElementById('questions-list-container');
    const detailEl = document.getElementById('question-detail-box');
    if (!listEl || !detailEl) return;

    const filtered = getFilteredQuestions();
    listEl.innerHTML = '';

    if (filtered.length === 0) {
      listEl.innerHTML = '<div style="padding:28px 20px; text-align:center; color:#5a655f; font-size:13.5px;">Aucune question pour ces filtres.</div>';
      detailEl.innerHTML = '<div style="padding:20px; text-align:center; color:#9aa39c; font-size:13.5px;">Sélectionnez une question pour voir son détail.</div>';
      return;
    }

    let selected = filtered.find((q) => q.id === state.selectedQuestionId);
    if (!selected) {
      selected = filtered[0];
      state.selectedQuestionId = selected.id;
    }

    filtered.forEach((q) => {
      const isSelected = q.id === selected.id;
      const item = document.createElement('div');
      item.style.cssText = `padding:14px 16px; border-bottom:1px solid rgba(31,41,37,0.06); cursor:pointer; background:${isSelected ? '#F8F4EC' : 'transparent'}; border-left:3px solid ${isSelected ? '#176B4D' : 'transparent'};`;
      const author = q.nom ? escapeHtml(q.nom) : '<span style="color:#9aa39c; font-style:italic;">Nom non renseigné</span>';
      item.innerHTML = `
        <div style="display:flex; justify-content:space-between; gap:8px; align-items:flex-start;">
          <div style="font-size:13.5px; font-weight:700; color:#1F2925;">${author}</div>
          ${getBadgeHtml(q.statut, statusTone(q.statut))}
        </div>
        <div style="font-size:12px; font-weight:700; color:#176B4D; margin-top:3px;">${escapeHtml(q.sujet_titre)}</div>
        <div style="font-size:13px; color:#5a655f; margin-top:4px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(q.contenu)}</div>
        <div style="font-size:11.5px; color:#9aa39c; margin-top:4px;">${formatSqlDateParis(q.created_at)}</div>
      `;
      item.addEventListener('click', () => {
        state.selectedQuestionId = q.id;
        renderQuestionsListAndDetail();
      });
      listEl.appendChild(item);
    });

    // Détail de la question sélectionnée
    const authorDisplay = selected.nom ? escapeHtml(selected.nom) : 'Non renseigné';
    const noteValue = escapeHtml(selected.note_admin || '');
    const sujetState = sujetEtat({ actif: selected.sujet_actif, expires_at: selected.sujet_expires_at }, today);
    const sujetBadgeTone = sujetState === 'Actif' ? 'g' : (sujetState === 'Suspendu' ? 'o' : 'n');

    detailEl.innerHTML = `
      <div style="display:flex; flex-direction:column; gap:16px;">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; flex-wrap:wrap;">
          <div>
            <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:6px;">
              <span style="font-size:12px; font-weight:700; color:#E97824; text-transform:uppercase; letter-spacing:0.05em;">${escapeHtml(selected.sujet_titre)}</span>
              ${sujetState !== 'Actif' ? getBadgeHtml(sujetState, sujetBadgeTone) : ''}
            </div>
            <div style="font-size:17px; font-weight:800; color:#1F2925;">${authorDisplay}</div>
            <div style="font-size:13px; color:#5a655f; margin-top:2px;">${escapeHtml(selected.email)} · ${formatSqlDateParis(selected.created_at)}</div>
          </div>
          ${getBadgeHtml(selected.statut, statusTone(selected.statut))}
        </div>

        <div style="background:#F8F4EC; border-radius:14px; padding:16px 18px; font-size:14.5px; line-height:1.65; color:#1F2925; white-space:pre-wrap;">${escapeHtml(selected.contenu)}</div>

        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          ${selected.statut !== 'Retenue' ? `<button type="button" class="q-set-status-btn" data-next="Retenue" style="background:#176B4D; color:#FFFFFF; border:none; padding:9px 16px; border-radius:999px; font-size:12.5px; font-weight:700; cursor:pointer;">Retenir pour la séance</button>` : ''}
          ${selected.statut !== 'Traitée' ? `<button type="button" class="q-set-status-btn" data-next="Traitée" style="background:rgba(23,107,77,0.12); color:#176B4D; border:none; padding:9px 16px; border-radius:999px; font-size:12.5px; font-weight:700; cursor:pointer;">Marquer comme traitée</button>` : ''}
          ${selected.statut !== 'Archivée' ? `<button type="button" class="q-set-status-btn" data-next="Archivée" style="background:#F8F4EC; color:#5a655f; border:none; padding:9px 16px; border-radius:999px; font-size:12.5px; font-weight:700; cursor:pointer;">Archiver</button>` : ''}
          ${selected.statut !== 'Nouvelle' ? `<button type="button" class="q-set-status-btn" data-next="Nouvelle" style="background:transparent; color:#5a655f; border:1px solid rgba(31,41,37,0.15); padding:8px 14px; border-radius:999px; font-size:12.5px; font-weight:700; cursor:pointer;">Remettre en nouvelle</button>` : ''}
        </div>

        <div style="border-top:1px solid rgba(31,41,37,0.08); padding-top:14px; display:flex; flex-direction:column; gap:8px;">
          <label for="question-note-input" style="font-size:12.5px; font-weight:700; color:#1F2925;">Note interne du bureau (non visible par le visiteur)</label>
          <textarea id="question-note-input" rows="2" maxlength="2000" style="width:100%; padding:10px 12px; border-radius:10px; border:1.5px solid #e3dccb; font-size:13.5px; resize:vertical;" placeholder="Ex : À poser en priorité à l'intervenant, déjà regroupée avec #12…">${noteValue}</textarea>
          <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap;">
            <div style="display:flex; align-items:center; gap:10px;">
              <button type="button" id="question-note-save-btn" style="background:#1F2925; color:#FFFFFF; border:none; padding:8px 16px; border-radius:999px; font-size:12.5px; font-weight:700; cursor:pointer;">Enregistrer la note</button>
              <span id="question-note-saved" class="hidden" style="font-size:12.5px; font-weight:700; color:#176B4D;">✓ Note enregistrée</span>
            </div>
            ${selected.statut === 'Archivée' ? `<button type="button" id="question-delete-btn" style="background:rgba(177,69,36,0.1); color:#B14524; border:none; padding:8px 14px; border-radius:999px; font-size:12.5px; font-weight:700; cursor:pointer;">Supprimer définitivement</button>` : ''}
          </div>
        </div>
      </div>
    `;

    detailEl.querySelectorAll('.q-set-status-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const nextStatus = btn.dataset.next;
        try {
          const res = await fetch('/api/admin/contact-questions', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: selected.id, statut: nextStatus }),
          });
          const payload = await res.json();
          if (!res.ok) throw new Error(payload.error || 'Erreur serveur.');
          await load();
        } catch (err) {
          alert(err.message);
        }
      });
    });

    detailEl.querySelector('#question-note-save-btn')?.addEventListener('click', async () => {
      const note = detailEl.querySelector('#question-note-input')?.value ?? '';
      try {
        const res = await fetch('/api/admin/contact-questions', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: selected.id, note_admin: note }),
        });
        const payload = await res.json();
        if (!res.ok) throw new Error(payload.error || 'Erreur serveur.');
        selected.note_admin = payload.note_admin;
        const badge = detailEl.querySelector('#question-note-saved');
        if (badge) {
          badge.classList.remove('hidden');
          setTimeout(() => badge.classList.add('hidden'), 1800);
        }
      } catch (err) {
        alert(err.message);
      }
    });

    detailEl.querySelector('#question-delete-btn')?.addEventListener('click', async () => {
      if (!confirm('Supprimer définitivement cette question archivée ?')) return;
      try {
        const res = await fetch(`/api/admin/contact-questions?id=${selected.id}`, { method: 'DELETE' });
        const payload = await res.json();
        if (!res.ok) throw new Error(payload.error || 'Erreur lors de la suppression.');
        state.selectedQuestionId = null;
        await load();
      } catch (err) {
        alert(err.message);
      }
    });
  }

  function openSujetForm(sujet = null) {
    const card = document.getElementById('sujet-form-card');
    const titleEl = document.getElementById('sujet-form-title');
    const titreInput = document.getElementById('sujet-form-titre');
    const expiresInput = document.getElementById('sujet-form-expires');
    const descInput = document.getElementById('sujet-form-description');
    if (!card || !titreInput || !expiresInput || !descInput) return;

    state.editingSujetId = sujet ? sujet.id : null;
    if (titleEl) titleEl.textContent = sujet ? `Modifier « ${sujet.titre} »` : 'Nouveau sujet thématique';
    titreInput.value = sujet ? sujet.titre : '';
    expiresInput.value = sujet?.expires_at || '';
    descInput.value = sujet?.description || '';
    card.classList.remove('hidden');
    titreInput.focus();
  }

  function closeSujetForm() {
    state.editingSujetId = null;
    document.getElementById('sujet-form-card')?.classList.add('hidden');
  }

  function renderSujetsList() {
    const container = document.getElementById('sujets-list-container');
    if (!container) return;
    container.innerHTML = '';

    if (sujets.length === 0) {
      container.innerHTML = '<div style="background:#FFFFFF; border-radius:20px; padding:32px; text-align:center; color:#5a655f; font-size:14px;">Aucun sujet thématique créé. Cliquez sur « + Nouveau sujet » pour enrichir le menu déroulant de la page Contact.</div>';
      return;
    }

    sujets.forEach((s) => {
      const etat = sujetEtat(s, today);
      const tone = etat === 'Actif' ? 'g' : (etat === 'Suspendu' ? 'o' : 'n');
      const expLabel = s.expires_at
        ? (etat === 'Expiré' ? `Expiré le ${formatIsoDateFr(s.expires_at)}` : `Expire le ${formatIsoDateFr(s.expires_at)}`)
        : "Sans date d'expiration";
      const totalQ = Number(s.questions_count || 0);
      const newQ = Number(s.nouvelles_count || 0);

      const card = document.createElement('div');
      card.style.cssText = 'background:#FFFFFF; border-radius:20px; padding:20px 22px; box-shadow:0 8px 24px rgba(31,41,37,0.05); display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:16px;';
      card.innerHTML = `
        <div style="flex:1 1 280px; min-width:0;">
          <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
            <span style="font-size:15.5px; font-weight:800; color:#1F2925;">${escapeHtml(s.titre)}</span>
            ${getBadgeHtml(etat, tone)}
            ${newQ > 0 ? getBadgeHtml(`${newQ} nouvelle${newQ > 1 ? 's' : ''}`, 'o') : ''}
          </div>
          ${s.description ? `<div style="font-size:13px; color:#5a655f; margin-top:5px;">${escapeHtml(s.description)}</div>` : ''}
          <div style="font-size:12.5px; color:#5a655f; margin-top:6px;">
            ${escapeHtml(expLabel)} · <strong>${totalQ}</strong> question${totalQ > 1 ? 's' : ''} collectée${totalQ > 1 ? 's' : ''}
          </div>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
          <button type="button" class="sujet-view-q-btn" style="background:#F8F4EC; color:#1F2925; border:none; padding:8px 14px; border-radius:999px; font-size:12.5px; font-weight:700; cursor:pointer;">Voir les questions</button>
          <button type="button" class="sujet-copy-link-btn" style="background:#F8F4EC; color:#176B4D; border:none; padding:8px 14px; border-radius:999px; font-size:12.5px; font-weight:700; cursor:pointer;">Copier le lien</button>
          <button type="button" class="sujet-edit-btn" style="background:#176B4D; color:#FFFFFF; border:none; padding:8px 14px; border-radius:999px; font-size:12.5px; font-weight:700; cursor:pointer;">Modifier</button>
          <button type="button" class="sujet-toggle-btn" style="background:transparent; color:#5a655f; border:1px solid rgba(31,41,37,0.18); padding:7px 14px; border-radius:999px; font-size:12.5px; font-weight:700; cursor:pointer;">${s.actif ? 'Suspendre' : 'Réactiver'}</button>
          <button type="button" class="sujet-delete-btn" style="background:rgba(177,69,36,0.08); color:#B14524; border:none; padding:8px 14px; border-radius:999px; font-size:12.5px; font-weight:700; cursor:pointer;">Suppr.</button>
        </div>
      `;

      card.querySelector('.sujet-view-q-btn').addEventListener('click', () => {
        state.sujetFilter = String(s.id);
        state.statusFilter = 'Toutes';
        state.mode = 'questions';
        render();
      });

      const copyBtn = card.querySelector('.sujet-copy-link-btn');
      copyBtn.addEventListener('click', async () => {
        const link = `${window.location.origin}/contact?sujet=${encodeURIComponent(s.slug)}`;
        try {
          await navigator.clipboard.writeText(link);
          copyBtn.textContent = '✓ Lien copié';
          setTimeout(() => { copyBtn.textContent = 'Copier le lien'; }, 1800);
        } catch {
          prompt('Lien direct vers ce sujet :', link);
        }
      });

      card.querySelector('.sujet-edit-btn').addEventListener('click', () => openSujetForm(s));

      card.querySelector('.sujet-toggle-btn').addEventListener('click', async () => {
        try {
          const res = await fetch('/api/admin/contact-sujets', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: s.id, actif: s.actif ? 0 : 1 }),
          });
          const payload = await res.json();
          if (!res.ok) throw new Error(payload.error || 'Erreur serveur.');
          await load();
        } catch (err) {
          alert(err.message);
        }
      });

      card.querySelector('.sujet-delete-btn').addEventListener('click', async () => {
        if (!confirm(`Supprimer définitivement le sujet « ${s.titre} » ?`)) return;
        try {
          let res = await fetch(`/api/admin/contact-sujets?id=${s.id}`, { method: 'DELETE' });
          let payload = await res.json();
          if (res.status === 409 && payload.needsConfirmation) {
            if (!confirm(`Ce sujet contient ${payload.questionsCount} question(s) enregistrée(s). Elles seront supprimées elles aussi. Confirmer ?`)) return;
            res = await fetch(`/api/admin/contact-sujets?id=${s.id}&confirm=1`, { method: 'DELETE' });
            payload = await res.json();
          }
          if (!res.ok) throw new Error(payload.error || 'Erreur lors de la suppression.');
          if (state.editingSujetId === s.id) closeSujetForm();
          await load();
        } catch (err) {
          alert(err.message);
        }
      });

      container.appendChild(card);
    });
  }

  function render() {
    renderModeTabs();
    if (state.mode === 'questions') {
      renderQuestionsListAndDetail();
    } else {
      renderSujetsList();
    }
  }

  function exportCsv() {
    const rows = getFilteredQuestions();
    if (rows.length === 0) {
      alert('Aucune question à exporter pour ces filtres.');
      return;
    }
    const anonymize = Boolean(document.getElementById('questions-export-anon')?.checked);
    const csvCell = (value) => {
      let s = String(value ?? '');
      if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
      return `"${s.replace(/"/g, '""')}"`;
    };
    const headers = anonymize
      ? ['ID', 'Sujet', 'Statut', 'Question', 'Note interne', 'Date']
      : ['ID', 'Sujet', 'Nom', 'E-mail', 'Statut', 'Question', 'Note interne', 'Date'];

    const lines = [headers.map(csvCell).join(';')];
    rows.forEach((q) => {
      const cells = anonymize
        ? [q.id, q.sujet_titre, q.statut, q.contenu, q.note_admin || '', formatSqlDateParis(q.created_at)]
        : [q.id, q.sujet_titre, q.nom || '', q.email, q.statut, q.contenu, q.note_admin || '', formatSqlDateParis(q.created_at)];
      lines.push(cells.map(csvCell).join(';'));
    });

    const blob = new Blob([CSV_BOM + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const suffix = anonymize ? '_anonymise' : '';
    link.download = `questions_thematiques_anb${suffix}_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  function wire() {
    if (wired) return;
    wired = true;

    document.getElementById('questions-mode-tabs')?.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-qtab]');
      if (!btn) return;
      state.mode = btn.dataset.qtab;
      render();
    });

    document.getElementById('questions-sujet-filter')?.addEventListener('change', (e) => {
      state.sujetFilter = e.target.value;
      state.selectedQuestionId = null;
      renderQuestionsListAndDetail();
    });

    document.getElementById('questions-status-tabs')?.addEventListener('click', (e) => {
      const btn = e.target.closest('.q-status-pill');
      if (!btn) return;
      state.statusFilter = btn.dataset.status;
      state.selectedQuestionId = null;
      renderQuestionsListAndDetail();
    });

    document.getElementById('questions-export-csv-btn')?.addEventListener('click', exportCsv);
    document.getElementById('sujet-new-btn')?.addEventListener('click', () => openSujetForm(null));
    document.getElementById('sujet-form-cancel-btn')?.addEventListener('click', closeSujetForm);

    document.getElementById('sujet-form-save-btn')?.addEventListener('click', async () => {
      const titre = (document.getElementById('sujet-form-titre')?.value || '').trim();
      const expiresAt = (document.getElementById('sujet-form-expires')?.value || '').trim();
      const description = (document.getElementById('sujet-form-description')?.value || '').trim();

      if (!titre) {
        alert("L'intitulé du sujet est obligatoire.");
        return;
      }

      const isEdit = state.editingSujetId !== null;
      try {
        const res = await fetch('/api/admin/contact-sujets', {
          method: isEdit ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...(isEdit ? { id: state.editingSujetId } : {}),
            titre,
            expires_at: expiresAt || null,
            description,
          }),
        });
        const payload = await res.json();
        if (!res.ok) throw new Error(payload.error || 'Erreur serveur.');
        closeSujetForm();
        await load();
      } catch (err) {
        alert(err.message);
      }
    });
  }

  return { wire, load };
}
