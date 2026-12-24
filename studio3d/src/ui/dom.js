/** Tiny DOM helpers shared by every panel. */
export function h(tag, props = {}, ...kids) {
  const [name, ...cls] = tag.split('.'), el = document.createElement(name || 'div'); if (cls.length) el.className = cls.join(' ');
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v); else if (k === 'class') el.className += ' ' + v; else if (k in el && k !== 'list') el[k] = v; else el.setAttribute(k, v === true ? '' : v);
  }
  add(el, kids); return el;
}
const add = (el, kids) => { for (const k of kids.flat(9)) if (k !== null && k !== undefined && k !== false) el.append(k.nodeType ? k : document.createTextNode(k)); };
export const fill = (el, ...kids) => { el.replaceChildren(); add(el, kids); return el; };

const P = {
  code: 'm8 8-5 4 5 4M16 8l5 4-5 4M13.500 5l-3 14',   gear: 'M4 7h9M19 7h1M4 17h1M11 17h9M16 9.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM8 19.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z', menu: 'M4 7h16M4 12h16M4 17h16', add: 'M12 5v14M5 12h14', undo: 'M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3', redo: 'm15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h3', play: 'M7 4.5v15l12-7.5z', pause: 'M8 5v14M16 5v14', start: 'M6 5v14M19 5 9 12l10 7z', stop: 'M6 6h12v12H6z',
  cam: 'M3 7h12v10H3zM15 11l6-3.5v9L15 13', eye: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', globe: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c3 3 3.6 6 3.6 9s-.6 6-3.6 9c-3-3-3.6-6-3.6-9S9 6 12 3z', sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2v3M12 19v3M4.9 4.9 7 7M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1',
  bone: 'M8.5 15.5l7-7M6 14a2.2 2.2 0 1 0-1.2 4A2.2 2.2 0 1 0 9.6 18M14.4 6A2.2 2.2 0 1 1 19 6a2.2 2.2 0 1 1-1 4', film: 'M4 4h16v16H4zM8 4v16M16 4v16M4 9h4M4 15h4M16 9h4M16 15h4', save: 'M12 3v12m-4.5-4.5L12 15l4.5-4.5M4 20h16', upload: 'M12 15V3M7.5 7.5 12 3l4.5 4.5M4 20h16', trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6', copy: 'M9 9h11v11H9zM5 15H4V4h11v1', x: 'M6 6l12 12M18 6 6 18', check: 'M5 12.5 10 17l9-10', path: 'M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM8 17h6a3 3 0 0 0 0-6h-4a3 3 0 0 1 0-6h6', target: 'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 2v5M12 17v5M2 12h5M17 12h5', fire: 'M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 .5 1.500 1.500 2 2 2 0-3-1-5 1-8z', wheel: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM3.500 10.500 10 11.500M20.500 10.500 14 11.500M12 14v7', sound: 'M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 0 1 0 6M18.500 6.500a8 8 0 0 1 0 11', text: 'M5 6V4h14v2M12 4v16M9 20h6', key: 'M12 3 20 12l-8 9-8-9z', more: 'M5 12h.01M12 12h.01M19 12h.01', full: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', cut: 'M6 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM6 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM8 7l12 10M8 17 20 7', up: 'm6 15 6-6 6 6', down: 'm6 9 6 6 6-6', back: 'm9 5 7 7-7 7', person: 'M12 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM5 21c.5-5 3-7 7-7s6.500 2 7 7', info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 8h.01', rec: 'M12 18a6 6 0 1 0 0-12 6 6 0 0 0 0 12z', focus: 'M12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM4 8V4h4M20 8V4h-4M4 16v4h4M20 16v4h-4', magnet: 'M5 4h4v8a3 3 0 0 0 6 0V4h4v8a7 7 0 0 1-14 0zM5 8h4M15 8h4', search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16 16l5 5',
};
export function icon(n, fillIt) { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.classList.add('ic'); const p = document.createElementNS(s.namespaceURI, 'path'); p.setAttribute('d', P[n] || P.more); if (fillIt || n === 'play' || n === 'stop' || n === 'rec') p.setAttribute('fill', 'currentColor'); s.append(p); return s; }
export const btn = (label, onclick, { ic, cls = '', title, on, disabled } = {}) => h('button.' + ('btn ' + cls).trim().split(/\s+/).join('.'), { type: 'button', onclick, title: title || (label ? undefined : ''), 'aria-label': title || label, 'aria-pressed': on === undefined ? undefined : String(!!on), disabled }, ic && icon(ic), label && h('span', {}, label));

export function slider(label, { min, max, step = 0.01, value, unit = '', fmt, oninput, onchange }) {
  const f = fmt || ((v) => (Math.abs(step) >= 1 ? Math.round(v) : (+v).toFixed(step < 0.1 ? 2 : 1)) + (unit ? ' ' + unit : '')), out = h('output', {}, f(value));
  const i = h('input', { type: 'range', min, max, step, value, 'aria-label': label, oninput: () => { out.textContent = f(+i.value); oninput?.(+i.value); }, onchange: () => onchange?.(+i.value) });
  const el = h('label.sl', {}, h('span', {}, label), out, i); el.set = (v) => { i.value = v; out.textContent = f(v); }; return el;
}
export function select(label, options, value, onchange) {
  const mk = ([v, t]) => (Array.isArray(t) ? h('optgroup', { label: v }, t.map(mk)) : h('option', { value: v, selected: String(v) === String(value ?? '') }, t));
  return h('label.fld', {}, label && h('span', {}, label), h('select', { onchange: (e) => onchange(e.target.value) }, options.map(mk)));
}
export const field = (label, value, onchange, props = {}) => h('label.fld', {}, label && h('span', {}, label), h('input', { type: 'text', value: value ?? '', dir: 'auto', onchange: (e) => onchange(e.target.value), ...props }));
export const num = (label, value, onchange, props = {}) => h('label.fld.num', {}, h('span', {}, label), h('input', { type: 'number', inputMode: 'decimal', value: +(+value).toFixed(3), step: 'any', dir: 'ltr', onchange: (e) => { const v = parseFloat(e.target.value); if (Number.isFinite(v)) onchange(v); }, ...props }));
export const seg = (options, value, onchange) => { const el = h('div.seg', { role: 'group' }); options.forEach(([v, t]) => el.append(h('button', { type: 'button', 'aria-pressed': String(v === value), onclick: () => { el.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', String(options[i][0] === v))); onchange(v); } }, t))); return el; };
export const check = (label, value, onchange) => h('label.chk', {}, h('input', { type: 'checkbox', checked: !!value, onchange: (e) => onchange(e.target.checked) }), h('span', {}, label));

let toastBox;
export function toast(msg, bad) { toastBox ??= document.body.appendChild(h('div.toasts', { role: 'status', 'aria-live': 'polite' })); const el = h('div.toast' + (bad ? '.bad' : ''), {}, msg); toastBox.append(el); setTimeout(() => el.remove(), bad ? 6000 : 2800); }
/** modal sheet. returns {el, body, close} */
export function sheet(title, body, { wide, foot, onclose } = {}) {
  const prev = document.activeElement; const close = () => { if (!wrap.isConnected) return; wrap.remove(); removeEventListener('keydown', esc); prev?.focus?.(); onclose?.(); }; const esc = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  const b = h('div.sheet-b', {}, body), box = h('section.sheet' + (wide ? '.wide' : ''), { role: 'dialog', 'aria-modal': 'true', 'aria-label': title, tabIndex: -1 }, h('header', {}, h('h2', {}, title), btn('', () => close(), { ic: 'x', cls: 'ghost', title: 'إغلاق' })), b, foot && h('footer', {}, foot));
  const wrap = h('div.veil', { onpointerdown: (e) => { if (e.target === wrap) close(); } }, box); document.body.append(wrap); addEventListener('keydown', esc); box.focus(); return { el: box, body: b, close };
}
export const ask = (title, text, yes = 'نعم', danger) => new Promise((ok) => { let r = false; const s = sheet(title, h('p', {}, text), { foot: [btn(yes, () => { r = true; s.close(); }, { cls: danger ? 'bad' : 'pri' }), btn('إلغاء', () => s.close())], onclose: () => ok(r) }); });
export const pickFiles = (accept, multiple = true) => new Promise((ok) => { const i = h('input', { type: 'file', multiple, accept, style: { display: 'none' }, onchange: () => { ok([...i.files]); i.remove(); }, oncancel: () => { ok([]); i.remove(); } }); document.body.append(i); i.click(); });
