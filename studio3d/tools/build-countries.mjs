// Arabic + English country names by ISO numeric code (from i18n-iso-countries, MIT) -> content/world/globe/names.json
import fs from 'fs'; import { createRequire } from 'module'; const r = createRequire(import.meta.url); const c = r('i18n-iso-countries');
const ar = r('i18n-iso-countries/langs/ar.json').countries, en = r('i18n-iso-countries/langs/en.json').countries, o = {};
for (const [a2, n] of Object.entries(ar)) o[c.alpha2ToNumeric(a2)] = [n, Array.isArray(en[a2]) ? en[a2][0] : en[a2]];
fs.writeFileSync(new URL('../../app/src/main/assets/studio3d/content/world/globe/names.json', import.meta.url), JSON.stringify(o)); console.log(Object.keys(o).length, o['887']);
