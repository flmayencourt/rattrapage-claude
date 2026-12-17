import * as DB from './db.js';

export async function exporter() {
  const data = { format: 'rattrapages', version: 1, exporteLe: new Date().toISOString(), rattrapages: await DB.all(), reglages: await DB.getSettings() };
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  a.download = `rattrapages-${data.exporteLe.slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  const s = await DB.getSettings(); s.dernierExport = data.exporteLe; await DB.saveSettings(s);
}

export async function importer(file, mode) {
  let d;
  try { d = JSON.parse(await file.text()); } catch { throw new Error('Ce fichier n’est pas un JSON valide.'); }
  if (d.format !== 'rattrapages' || !Array.isArray(d.rattrapages) || !d.rattrapages.every(r => r.id && r.statut && Array.isArray(r.historique)))
    throw new Error('Fichier non reconnu : utilise une sauvegarde exportée depuis cette application.');
  if (mode === 'remplacer') {
    await DB.clearR();
    if (d.reglages) await DB.saveSettings({ ...DB.DEFAULTS, ...d.reglages });
  }
  await DB.putMany(d.rattrapages);
  return d.rattrapages.length;
}
