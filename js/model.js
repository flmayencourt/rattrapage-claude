import { uid, fmt, jours } from './utils.js';

export const ORDRE = ['a_planifier', 'planifie', 'prepare', 'depose', 'termine'];
export const LABEL = { a_planifier: 'À planifier', planifie: 'Planifié', prepare: 'Examen préparé', depose: 'Déposé au casier', termine: 'Terminé' };
export const ACTION = { a_planifier: 'Fixer la date', planifie: 'Marquer préparé', prepare: 'Marquer déposé', depose: 'Marquer terminé' };

export const nouveau = () => {
  const n = new Date().toISOString();
  return { id: uid(), eleve: '', email: '', classe: '', branche: '', dateOrigine: '', dateRattrapage: null, heure: null, duree: null,
    materiel: '', remarques: '', statut: 'a_planifier', archive: false, dateTermine: null,
    historique: [{ date: n, type: 'creation' }], creeLe: n, modifieLe: n };
};

export function changer(r, vers, type = 'statut', note = '') {
  const now = new Date().toISOString();
  r.historique.push({ date: now, type, de: r.statut, vers, note });
  r.statut = vers;
  r.dateTermine = vers === 'termine' ? now : null;
  r.modifieLe = now;
}
export function noter(r, type, note) {
  r.historique.push({ date: new Date().toISOString(), type, note });
  r.modifieLe = new Date().toISOString();
}
export function avancer(r) {
  const i = ORDRE.indexOf(r.statut);
  if (i >= ORDRE.length - 1) return;
  if (r.statut === 'a_planifier' && !r.dateRattrapage) throw new Error('Fixe d’abord une date de rattrapage.');
  changer(r, ORDRE[i + 1]);
}
export function reporter(r, note = 'Élève indisponible') {
  const ancienne = r.dateRattrapage;
  changer(r, 'a_planifier', 'report', (ancienne ? `Date annulée : ${fmt(ancienne)}. ` : '') + note);
  r.dateRattrapage = null; r.heure = null;
}
export function reculer(r) {
  const i = ORDRE.indexOf(r.statut);
  if (i <= 0) return;
  if (ORDRE[i - 1] === 'a_planifier') return reporter(r, 'Retour en arrière');
  changer(r, ORDRE[i - 1]);
}

// Sections du tableau de bord, les plus urgentes en premier. Chaque rattrapage n'apparaît qu'une fois.
export function sections(list, S) {
  const act = list.filter(r => r.statut !== 'termine');
  const vus = new Set();
  const take = f => act.filter(r => !vus.has(r.id) && f(r))
    .sort((a, b) => (a.dateRattrapage || '').localeCompare(b.dateRattrapage || ''))
    .map(r => (vus.add(r.id), r));
  const d = r => jours(r.dateRattrapage);
  const enCours = r => r.statut === 'planifie' || r.statut === 'prepare';
  return [
    { titre: 'À déposer au casier', aide: `Rattrapage dans ${S.seuilDepot} jours ou moins`, urgent: true, items: take(r => enCours(r) && d(r) <= S.seuilDepot) },
    { titre: 'À préparer', aide: `Rattrapage dans ${S.seuilPrep} jours ou moins`, urgent: true, items: take(r => r.statut === 'planifie' && d(r) <= S.seuilPrep) },
    { titre: 'À planifier', aide: 'Aucune date convenue', items: take(r => r.statut === 'a_planifier') },
    { titre: 'Planifiés', aide: 'Rien à faire pour l’instant', items: take(enCours) },
    { titre: 'Déposés', aide: 'En attente du passage de l’élève', items: take(r => r.statut === 'depose') }
  ].filter(s => s.items.length);
}
