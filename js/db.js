import { DEFAULT_MAIL } from './mail.js';

let dbp;
const open = () => dbp ??= new Promise((res, rej) => {
  const q = indexedDB.open('rattrapages-db', 1);
  q.onupgradeneeded = () => { q.result.createObjectStore('r', { keyPath: 'id' }); q.result.createObjectStore('s'); };
  q.onsuccess = () => res(q.result);
  q.onerror = () => rej(q.error);
});
const tx = async (store, mode, fn) => {
  const d = await open();
  return new Promise((res, rej) => {
    const t = d.transaction(store, mode);
    const rq = fn(t.objectStore(store));
    t.oncomplete = () => res(rq?.result);
    t.onerror = () => rej(t.error);
  });
};

export const all = () => tx('r', 'readonly', s => s.getAll());
export const get = id => tx('r', 'readonly', s => s.get(id));
export const put = r => tx('r', 'readwrite', s => s.put(r));
export const putMany = rs => tx('r', 'readwrite', s => { rs.forEach(r => s.put(r)); });
export const del = id => tx('r', 'readwrite', s => s.delete(id));
export const delMany = ids => tx('r', 'readwrite', s => { ids.forEach(i => s.delete(i)); });
export const clearR = () => tx('r', 'readwrite', s => s.clear());

export const DEFAULTS = { theme: 'auto', seuilPrep: 7, seuilDepot: 2, archiveJours: 30, mail: DEFAULT_MAIL, dernierExport: null };
export const getSettings = async () => ({ ...DEFAULTS, ...((await tx('s', 'readonly', s => s.get('main'))) || {}) });
export const saveSettings = v => tx('s', 'readwrite', s => s.put(v, 'main'));
export const wipe = async () => { await clearR(); await tx('s', 'readwrite', s => s.clear()); };
