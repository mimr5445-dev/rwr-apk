const NAME = 'scenario-studio-3d', STORES = ['assets', 'motions', 'projects'];
let h = null;
const open = () => (h ??= new Promise((ok, no) => { const r = indexedDB.open(NAME, 1); r.onupgradeneeded = () => STORES.forEach((s) => r.result.createObjectStore(s, { keyPath: 'id' })); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }));
const run = async (s, mode, f) => { const d = await open(); return new Promise((ok, no) => { const t = d.transaction(s, mode), q = f(t.objectStore(s)); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error); }); };
export const db = { all: (s) => run(s, 'readonly', (o) => o.getAll()), get: (s, id) => run(s, 'readonly', (o) => o.get(id)), put: (s, v) => run(s, 'readwrite', (o) => o.put(v)), del: (s, id) => run(s, 'readwrite', (o) => o.delete(id)) };

/** Saves a file: Android bridge inside the app, normal download in a browser. */
export async function saveFile(name, blob, onProgress) {
  const A = window.StudioHost;
  if (!A) { const u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); return name; }
  const id = A.beginSave(name, blob.type || 'application/octet-stream'); if (!id) throw new Error('تعذر إنشاء الملف');
  const N = 768 * 1024;
  for (let o = 0; o < blob.size; o += N) {
    const s = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = no; r.readAsDataURL(blob.slice(o, o + N)); });
    if (!A.appendSave(id, s)) throw new Error('تعذرت الكتابة على التخزين'); onProgress?.(Math.min(1, (o + N) / blob.size));
  }
  const where = A.endSave(id); if (!where) throw new Error('تعذر حفظ الملف'); return where;
}
