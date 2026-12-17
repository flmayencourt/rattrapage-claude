import * as DB from './db.js';
import { ORDRE, LABEL, ACTION, nouveau, changer, noter, avancer, reculer, reporter, sections } from './model.js';
import { esc, fmt, fmtJ, fmtDT, jours } from './utils.js';
import { mailFor, DEFAULT_MAIL } from './mail.js';
import { exporter, importer } from './backup.js';

const $ = s => document.querySelector(s);
const view = $('#view');
let S, importMode = 'fusionner', cache = [];

const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2600); };
const applyTheme = () => S.theme === 'auto' ? document.documentElement.removeAttribute('data-theme') : document.documentElement.dataset.theme = S.theme;

/* ---------- Composants ---------- */
const quand = r => r.dateRattrapage ? fmtJ(r.dateRattrapage) + (r.heure ? ' à ' + r.heure : '') : 'Pas de date';

const card = r => `<article class="card" data-id="${r.id}">
  <a class="main" href="#/r/${r.id}">
    <b>${esc(r.eleve)}</b>
    <span>${esc(r.classe)}, ${esc(r.branche)}</span>
    <span class="date">${quand(r)}</span>
  </a>
  <div class="row">
    <span class="badge s-${r.statut}">${LABEL[r.statut]}</span>
    ${r.statut !== 'a_planifier' && r.statut !== 'termine' ? '<button class="ghost" data-act="back">Reculer</button>' : ''}
    ${r.statut !== 'termine' ? `<button data-act="next">${ACTION[r.statut]}</button>` : ''}
  </div></article>`;

const vide = t => `<p class="empty">${t}</p>`;

/* ---------- Vues ---------- */
const V = {};

V[''] = async () => {
  const all = (await DB.all()).filter(r => !r.archive);
  const secs = sections(all, S);
  const urgents = secs.filter(s => s.urgent).reduce((n, s) => n + s.items.length, 0);
  navigator.setAppBadge?.(urgents).catch?.(() => {});
  const aArchiver = all.filter(r => r.statut === 'termine' && r.dateTermine && jours(r.dateTermine.slice(0, 10)) <= -S.archiveJours);
  const dep = secs.find(s => s.titre === 'À déposer au casier')?.items.length || 0;
  const prep = secs.find(s => s.titre === 'À préparer')?.items.length || 0;
  let h = '';
  if (dep || prep) h += `<p class="banner">${[dep && `${dep} à déposer au casier`, prep && `${prep} à préparer`].filter(Boolean).join(', ')}</p>`;
  if (aArchiver.length) h += `<p class="banner calm">${aArchiver.length} rattrapage(s) terminé(s) depuis plus de ${S.archiveJours} jours. <button class="ghost" data-act="archive-old">Archiver</button></p>`;
  if (!secs.length) h += vide('Aucun rattrapage en cours. Ajoute-en un avec le bouton +.');
  return h + secs.map(s => `<section><h2>${s.titre}</h2><p class="hint">${s.aide}</p>${s.items.map(card).join('')}</section>`).join('');
};

V.list = async () => {
  cache = (await DB.all()).filter(r => !r.archive);
  const opt = k => [...new Set(cache.map(r => r[k]).filter(Boolean))].sort().map(v => `<option>${esc(v)}</option>`).join('');
  return `<div class="filters">
    <input type="search" id="q" placeholder="Rechercher un élève" data-filter>
    <select id="fc" data-filter><option value="">Toutes les classes</option>${opt('classe')}</select>
    <select id="fb" data-filter><option value="">Toutes les branches</option>${opt('branche')}</select>
    <select id="fs" data-filter><option value="">Tous les statuts</option>${ORDRE.map(s => `<option value="${s}">${LABEL[s]}</option>`).join('')}</select>
    <select id="ft" data-filter><option value="date">Tri par date de rattrapage</option><option value="nom">Tri par nom</option></select>
  </div><div id="res">${listHtml()}</div>`;
};
const listHtml = () => {
  const q = ($('#q')?.value || '').toLowerCase(), c = $('#fc')?.value, b = $('#fb')?.value, s = $('#fs')?.value, t = $('#ft')?.value || 'date';
  const l = cache.filter(r => (!q || r.eleve.toLowerCase().includes(q)) && (!c || r.classe === c) && (!b || r.branche === b) && (!s || r.statut === s))
    .sort((a, b) => t === 'nom' ? a.eleve.localeCompare(b.eleve) : (a.dateRattrapage || '9999').localeCompare(b.dateRattrapage || '9999'));
  return l.length ? l.map(card).join('') : vide('Aucun résultat.');
};

const field = (n, l, v = '', extra = '') => `<label>${l}<input name="${n}" value="${esc(v)}" ${extra}></label>`;
V.new = () => form(nouveau(), true);
V.edit = async id => form(await DB.get(id), false);
const form = (r, isNew) => `<form data-form data-id="${isNew ? '' : r.id}">
  <h2>${isNew ? 'Nouveau rattrapage' : 'Modifier'}</h2>
  ${field('eleve', 'Élève', r.eleve, 'required autocomplete="off"')}
  ${field('email', 'E-mail (facultatif)', r.email, 'type="email"')}
  <div class="two">${field('classe', 'Classe', r.classe, 'required')}${field('branche', 'Branche', r.branche, 'required')}</div>
  ${field('dateOrigine', 'Date de l’examen manqué', r.dateOrigine, 'type="date" required')}
  ${field('dateRattrapage', 'Date du rattrapage', r.dateRattrapage || '', 'type="date"')}
  <div class="two">${field('heure', 'Heure', r.heure || '', 'type="time"')}${field('duree', 'Durée (minutes)', r.duree || '', 'type="number" min="5" step="5"')}</div>
  ${field('materiel', 'Matériel autorisé', r.materiel)}
  <label>Remarques<textarea name="remarques" rows="3">${esc(r.remarques)}</textarea></label>
  <div class="row"><button type="submit">Enregistrer</button><a class="btn ghost" href="${isNew ? '#/' : '#/r/' + r.id}">Annuler</a></div>
</form>`;

async function saveForm(f) {
  const d = Object.fromEntries(new FormData(f)), id = f.dataset.id;
  const r = id ? await DB.get(id) : nouveau();
  Object.assign(r, { eleve: d.eleve.trim(), email: d.email.trim(), classe: d.classe.trim(), branche: d.branche.trim(), dateOrigine: d.dateOrigine,
    materiel: d.materiel.trim(), remarques: d.remarques.trim(), heure: d.heure || null, duree: d.duree ? +d.duree : null });
  const ancienne = r.dateRattrapage, nd = d.dateRattrapage || null;
  r.dateRattrapage = nd;
  if (nd && r.statut === 'a_planifier') changer(r, 'planifie', 'date', `Date fixée : ${fmt(nd)}`);
  else if (!nd && r.statut !== 'a_planifier' && r.statut !== 'termine') { r.dateRattrapage = null; changer(r, 'a_planifier', 'report', 'Date supprimée'); }
  else if (ancienne && nd && ancienne !== nd) noter(r, 'date', `Date déplacée : ${fmt(ancienne)} → ${fmt(nd)}`);
  await DB.put(r);
  location.hash = '#/r/' + r.id;
  toast('Enregistré');
}

const histTxt = h => h.type === 'creation' ? 'Créé' : [h.de && `${LABEL[h.de]} → ${LABEL[h.vers]}`, h.note].filter(Boolean).join(' : ');
V.r = async id => {
  const r = await DB.get(id);
  if (!r) return vide('Rattrapage introuvable.');
  const row = (l, v) => v ? `<dt>${l}</dt><dd>${esc(v)}</dd>` : '';
  return `<div data-id="${r.id}">
    <h2>${esc(r.eleve)}</h2>
    <p><span class="badge s-${r.statut}">${LABEL[r.statut]}</span></p>
    <dl>${row('Classe', r.classe)}${row('Branche', r.branche)}${row('Examen manqué', fmtJ(r.dateOrigine))}${row('Rattrapage', r.dateRattrapage ? quand(r) : 'Pas de date')}
    ${row('Durée', r.duree && r.duree + ' min')}${row('Matériel', r.materiel)}${row('E-mail', r.email)}${row('Remarques', r.remarques)}</dl>
    <div class="actions">
      ${r.statut !== 'termine' ? `<button data-act="next">${ACTION[r.statut]}</button>` : ''}
      ${r.statut !== 'a_planifier' && r.statut !== 'termine' ? '<button class="ghost" data-act="back">Revenir en arrière</button>' : ''}
      ${['planifie', 'prepare', 'depose'].includes(r.statut) ? '<button class="ghost" data-act="report">Élève indisponible, reporter</button>' : ''}
      ${r.dateRattrapage ? '<button class="ghost" data-act="mail">Générer le mail</button>' : ''}
      <a class="btn ghost" href="#/edit/${r.id}">Modifier</a>
      ${r.statut === 'termine' ? '<button class="ghost" data-act="archive">Archiver</button>' : ''}
      <button class="danger" data-act="delete">Supprimer</button>
    </div>
    <section id="mail" hidden></section>
    <h3>Historique</h3>
    <ul class="hist">${[...r.historique].reverse().map(h => `<li><time>${fmtDT(h.date)}</time> ${esc(histTxt(h))}</li>`).join('')}</ul>
  </div>`;
};

V.archives = async () => {
  const l = (await DB.all()).filter(r => r.archive).sort((a, b) => (b.dateRattrapage || '').localeCompare(a.dateRattrapage || ''));
  if (!l.length) return '<h2>Archives</h2>' + vide('Aucune archive.');
  return `<h2>Archives</h2>${l.map(r => `<article class="card" data-id="${r.id}"><a class="main" href="#/r/${r.id}"><b>${esc(r.eleve)}</b><span>${esc(r.classe)}, ${esc(r.branche)}</span><span class="date">${quand(r)}</span></a>
    <div class="row"><button class="ghost" data-act="unarchive">Restaurer</button><button class="danger" data-act="delete">Supprimer</button></div></article>`).join('')}
    <div class="actions"><button class="danger" data-act="del-archives">Supprimer toutes les archives</button></div>`;
};

V.settings = async () => {
  const exp = S.dernierExport ? fmtDT(S.dernierExport) : 'jamais';
  const sel = v => S.theme === v ? 'selected' : '';
  return `<h2>Réglages</h2>
  <form data-settings>
    <label>Thème<select name="theme"><option value="auto" ${sel('auto')}>Automatique (système)</option><option value="light" ${sel('light')}>Clair</option><option value="dark" ${sel('dark')}>Sombre</option></select></label>
    <div class="two"><label>Préparer dès (jours avant)<input type="number" name="seuilPrep" min="1" value="${S.seuilPrep}"></label>
    <label>Déposer dès (jours avant)<input type="number" name="seuilDepot" min="0" value="${S.seuilDepot}"></label></div>
    <label>Proposer l’archivage après (jours)<input type="number" name="archiveJours" min="1" value="${S.archiveJours}"></label>
    <h3>Mail type</h3>
    <p class="hint">Variables : {eleve} {classe} {branche} {dateOrigine} {dateRattrapage} {heure} {duree} {materiel}. Une ligne dont la variable est vide est omise.</p>
    <label>Objet<input name="objet" value="${esc(S.mail.objet)}"></label>
    <label>Corps<textarea name="corps" rows="10">${esc(S.mail.corps)}</textarea></label>
    <div class="row"><button type="submit">Enregistrer</button><button type="button" class="ghost" data-act="reset-mail">Modèle par défaut</button></div>
  </form>
  <h3>Sauvegarde</h3>
  <p class="hint">Les données restent sur cet appareil. Vider les données du navigateur les efface : exporte régulièrement. Dernier export : ${exp}.</p>
  <div class="actions"><button data-act="export">Exporter (JSON)</button>
    <button class="ghost" data-act="import" data-mode="fusionner">Importer et fusionner</button>
    <button class="ghost" data-act="import" data-mode="remplacer">Importer et remplacer</button></div>
  <h3>Suppression</h3>
  <div class="actions"><button class="danger" data-act="del-all">Supprimer toute la base</button></div>`;
};

/* ---------- Actions ---------- */
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const act = b.dataset.act, id = b.closest('[data-id]')?.dataset.id;
  try {
    if (act === 'copy') { await navigator.clipboard.writeText($(b.dataset.target).value); return toast('Copié'); }
    if (act === 'export') { await exporter(); S = await DB.getSettings(); toast('Sauvegarde exportée'); return route(); }
    if (act === 'import') { importMode = b.dataset.mode; if (importMode === 'remplacer' && !confirm('Remplacer toutes les données actuelles par le fichier ?')) return; return $('#file').click(); }
    if (act === 'reset-mail') { S.mail = DEFAULT_MAIL; await DB.saveSettings(S); toast('Modèle rétabli'); return route(); }
    if (act === 'del-all') {
      if (prompt('Cette action efface tous les rattrapages et réglages. As-tu exporté une sauvegarde ?\nTape SUPPRIMER pour confirmer.') !== 'SUPPRIMER') return;
      await DB.wipe(); S = await DB.getSettings(); applyTheme(); toast('Base supprimée'); return route();
    }
    if (act === 'del-archives') {
      if (!confirm('Supprimer définitivement toutes les archives ?')) return;
      await DB.delMany((await DB.all()).filter(r => r.archive).map(r => r.id)); toast('Archives supprimées'); return route();
    }
    if (act === 'archive-old') {
      const l = (await DB.all()).filter(r => !r.archive && r.statut === 'termine' && r.dateTermine && jours(r.dateTermine.slice(0, 10)) <= -S.archiveJours);
      l.forEach(r => { r.archive = true; noter(r, 'archive', 'Archivé'); }); await DB.putMany(l); toast(`${l.length} archivé(s)`); return route();
    }
    const r = id && await DB.get(id); if (!r) return;
    if (act === 'next') { if (r.statut === 'a_planifier') { location.hash = '#/edit/' + id; return; } avancer(r); }
    else if (act === 'back') reculer(r);
    else if (act === 'report') reporter(r);
    else if (act === 'archive') { r.archive = true; noter(r, 'archive', 'Archivé'); toast('Archivé'); }
    else if (act === 'unarchive') { r.archive = false; noter(r, 'archive', 'Restauré'); }
    else if (act === 'delete') { if (!confirm(`Supprimer définitivement le rattrapage de ${r.eleve} ?`)) return; await DB.del(id); toast('Supprimé'); if (location.hash.startsWith('#/r/')) location.hash = '#/'; else route(); return; }
    else if (act === 'mail') {
      const m = mailFor(r, S.mail), box = $('#mail');
      box.hidden = false;
      box.innerHTML = `<h3>Mail type</h3><label>Objet<textarea id="m-o" rows="2">${esc(m.objet)}</textarea></label>
        <button class="ghost" data-act="copy" data-target="#m-o">Copier l’objet</button>
        <label>Corps<textarea id="m-c" rows="12">${esc(m.corps)}</textarea></label>
        <button data-act="copy" data-target="#m-c">Copier le corps</button>`;
      return box.scrollIntoView({ behavior: 'smooth' });
    }
    await DB.put(r); route();
  } catch (err) { toast(err.message); }
});

document.addEventListener('submit', async e => {
  e.preventDefault();
  try {
    if (e.target.matches('[data-form]')) return await saveForm(e.target);
    if (e.target.matches('[data-settings]')) {
      const d = Object.fromEntries(new FormData(e.target));
      S = { ...S, theme: d.theme, seuilPrep: +d.seuilPrep, seuilDepot: +d.seuilDepot, archiveJours: +d.archiveJours, mail: { objet: d.objet, corps: d.corps } };
      await DB.saveSettings(S); applyTheme(); toast('Réglages enregistrés');
    }
  } catch (err) { toast(err.message); }
});

document.addEventListener('input', e => { if (e.target.matches('[data-filter]')) $('#res').innerHTML = listHtml(); });
document.addEventListener('change', e => { if (e.target.matches('[data-filter]')) $('#res').innerHTML = listHtml(); });

$('#file').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try { const n = await importer(f, importMode); S = await DB.getSettings(); applyTheme(); toast(`${n} rattrapage(s) importé(s)`); route(); }
  catch (err) { toast(err.message); }
});

/* ---------- Routage ---------- */
async function route() {
  const [, p = '', arg] = (location.hash || '#/').split('/');
  const cur = ['list', 'archives', 'settings'].includes(p) ? p : (p === '' ? '' : null);
  document.querySelectorAll('nav a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#/' + (cur ?? '')));
  $('#fab').hidden = !(p === '' || p === 'list');
  view.innerHTML = await (V[p] || V[''])(arg);
}

(async function init() {
  S = await DB.getSettings(); applyTheme();
  navigator.storage?.persist?.();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  addEventListener('hashchange', route);
  route();
})();
