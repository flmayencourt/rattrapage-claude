import { fmt } from './utils.js';

export const DEFAULT_MAIL = {
  objet: 'Rattrapage de {branche} le {dateRattrapage}',
  corps: `Bonjour {eleve},

Suite à ton absence à l’examen de {branche} du {dateOrigine}, un rattrapage est prévu.

Date : {dateRattrapage}
Heure : {heure}
Durée : {duree}
Matériel autorisé : {materiel}

Merci de te présenter à l’heure.

Bien cordialement`
};

export const vars = r => ({
  eleve: r.eleve, classe: r.classe, branche: r.branche,
  dateOrigine: fmt(r.dateOrigine), dateRattrapage: fmt(r.dateRattrapage),
  heure: r.heure || '', duree: r.duree ? r.duree + ' min' : '', materiel: r.materiel || ''
});

// Une ligne contenant une variable vide est omise.
const fill = (tpl, v) => tpl.split('\n').map(l => {
  let vide = false;
  const o = l.replace(/\{(\w+)\}/g, (m, k) => { if (!(k in v)) return m; if (!v[k]) vide = true; return v[k]; });
  return vide ? null : o;
}).filter(l => l !== null).join('\n').replace(/\n{3,}/g, '\n\n');

export const mailFor = (r, tpl) => ({ objet: fill(tpl.objet, vars(r)), corps: fill(tpl.corps, vars(r)) });
