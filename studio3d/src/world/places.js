import { rng, hash } from '../lib/util.js';
import SIZES from '../film/sizes.json';

/**
 * Ready-made places. A preset fills in the soil, the sky, how much stands around the set, and — where the set needs
 * building — puts buildings, sandbags and trees on the ground. Everything it puts down is ordinary props from the
 * library, so they can be moved or deleted afterwards like anything else.
 */
export const PRESETS = {
  desert_open: { name: 'صحراء مفتوحة', ground: 'sand', rock: 'desert_rock', sky: 'desert_day', flatten: 160, relief: 1, scatter: 0.25, ambience: 'amb_desert', doc: 'كثبان ورمال، مدى واسع للدبابات والمدرعات' },
  desert_camp: { name: 'معسكر صحراوي', ground: 'gravel_desert', rock: 'desert_rock', sky: 'desert_day', flatten: 140, relief: 0.8, scatter: 0.3, ambience: 'amb_desert', doc: 'خيام وسواتر وأبراج حراسة', set: 'camp' },
  desert_rocks: { name: 'وادٍ صخري', ground: 'desert_rock', rock: 'desert_rock', sky: 'desert_day', flatten: 40, relief: 1.6, scatter: 0.9, ambience: 'amb_desert', doc: 'صخور ومنحدرات، مناسب للكمائن' },
  desert_night: { name: 'صحراء ليلاً', ground: 'sand', rock: 'desert_rock', sky: 'desert_day', night: 0.85, flatten: 150, relief: 1, scatter: 0.25, ambience: 'amb_night', doc: 'ليل صحراوي، أضواء الانفجارات تظهر بقوة' },
  village: { name: 'قرية', ground: 'cracked_ground', rock: 'desert_rock', sky: 'autumn', flatten: 120, relief: 0.7, scatter: 0.5, ambience: 'amb_birds', doc: 'بيوت منخفضة وأزقة ضيقة', set: 'village' },
  city_street: { name: 'شارع مدينة', ground: 'cracked_ground', rock: 'desert_rock', sky: 'overcast', flatten: 200, relief: 0.3, scatter: 0.15, ambience: 'amb_city', doc: 'مبانٍ على جانبي شارع، قتال شوارع', set: 'city' },
  city_ruins: { name: 'مدينة مهدّمة', ground: 'cracked_ground', rock: 'desert_rock', sky: 'sunset', flatten: 200, relief: 0.3, scatter: 0.35, ambience: 'amb_war', doc: 'مبانٍ محترقة وحطام في الشارع', set: 'ruins' },
  farmland: { name: 'أرض زراعية', ground: 'temperate_grass', rock: 'desert_rock', sky: 'autumn', flatten: 200, relief: 0.6, scatter: 0.9, ambience: 'amb_birds', doc: 'عشب وأشجار، قرى وحقول' },
  forest: { name: 'غابة', ground: 'temperate_grass', rock: 'desert_rock', sky: 'overcast', flatten: 60, relief: 1.2, scatter: 1.5, ambience: 'amb_birds', doc: 'أشجار كثيفة، كمائن ودوريات' },
  mud_field: { name: 'وحل وشتاء', ground: 'temperate_mud', rock: 'desert_rock', sky: 'overcast', flatten: 150, relief: 0.8, scatter: 0.6, ambience: 'amb_war', doc: 'أرض موحلة وسماء ملبدة' },
  coast: { name: 'ساحل بحري', ground: 'sand', rock: 'desert_rock', sky: 'desert_day', flatten: 120, relief: 1, scatter: 0.3, ambience: 'amb_drops', doc: 'شاطئ البحر، للسفن والإنزال' },
  airbase: { name: 'قاعدة جوية', ground: 'gravel_desert', rock: 'desert_rock', sky: 'desert_day', flatten: 320, relief: 0.2, scatter: 0.1, ambience: 'amb_desert', doc: 'مدرج وحظائر ومهبط مروحيات', set: 'base' },
  checkpoint: { name: 'حاجز تفتيش', ground: 'gravel_desert', rock: 'desert_rock', sky: 'desert_day', flatten: 120, relief: 0.5, scatter: 0.25, ambience: 'amb_desert', doc: 'حواجز وأكياس رمل وبرج حراسة', set: 'checkpoint' },
  trench: { name: 'خندق وخط دفاعي', ground: 'temperate_mud', rock: 'desert_rock', sky: 'overcast', flatten: 100, relief: 0.6, scatter: 0.3, ambience: 'amb_war', doc: 'سواتر وأكياس رمل وقنفذات', set: 'trench' },
};

/**
 * What each kind of set is made of: [prop id, how many, nearest, farthest, scale].
 * `street` lines the buildings up along both sides of a road (the road itself is left free for the actors and the cameras),
 * everything else is spread in a ring around an open middle.
 */
const SETS = {
  camp: { props: [['tent', 5, 18, 40, 1], ['command_post', 1, 28, 34, 1], ['guard_tower', 2, 26, 38, 1], ['sandbags', 6, 12, 26, 1], ['barrel', 5, 12, 28, 1], ['crate', 6, 10, 24, 1], ['jerrycan', 4, 10, 22, 1], ['tyre', 2, 14, 26, 1]], ring: 42 },
  village: { street: 9, props: [['building_a', 6, 0, 0, 1], ['wall', 6, 16, 40, 1], ['bunker', 1, 24, 32, 1], ['burnt_car', 1, 16, 26, 1], ['crate', 4, 12, 26, 1], ['barrel', 3, 12, 24, 1]], ring: 44 },
  city: { street: 11, props: [['building_b', 8, 0, 0, 1], ['building_c', 3, 0, 0, 1], ['streetlight', 8, 0, 0, 1], ['barrier', 6, 9, 30, 1], ['burnt_car', 2, 12, 26, 1], ['barrel', 3, 12, 26, 1]], ring: 46 },
  ruins: { street: 11, props: [['building_burnt', 7, 0, 0, 1], ['building_b', 3, 0, 0, 1], ['rubble', 10, 8, 40, 1], ['burnt_car', 3, 10, 28, 1], ['barrier', 4, 9, 28, 1], ['tyre', 4, 10, 24, 1]], ring: 46 },
  base: { props: [['helipad', 1, 20, 24, 1], ['barracks', 3, 30, 52, 1], ['radar', 1, 32, 40, 1], ['ammo_bunker', 2, 30, 48, 1], ['fuel_tank', 2, 30, 46, 1], ['barrier', 6, 16, 44, 1], ['guard_tower', 2, 28, 44, 1]], ring: 52 },
  checkpoint: { props: [['barrier', 6, 8, 22, 1], ['sandbags', 8, 7, 22, 1], ['guard_tower', 1, 13, 17, 1], ['tent', 1, 13, 17, 1], ['barrel', 4, 7, 18, 1], ['hedgehog', 4, 9, 24, 1]], ring: 24 },
  trench: { props: [['sandbags', 14, 6, 28, 1], ['hedgehog', 6, 9, 32, 1], ['bunker', 1, 17, 24, 1], ['ammo_bunker', 1, 19, 28, 1], ['camo_net', 2, 13, 26, 1], ['crate', 5, 9, 24, 1], ['barrel', 4, 9, 22, 1]], ring: 28 },
};

export const PRESET_NAMES = Object.keys(PRESETS);

/** the part of the project a preset sets; the position on Earth is left alone */
export function presetPlace(id, place) {
  const p = PRESETS[id]; if (!p) return { ...place };
  const out = { ...place, preset: id, ground: p.ground, rock: p.rock, flatten: p.flatten, relief: p.relief, scatter: p.scatter };
  return out;
}
export function presetSky(id, sky) { const p = PRESETS[id]; if (!p) return { ...sky }; return { ...sky, sky: p.sky, night: p.night ?? 0, haze: p.night ? 0.15 : 0.3 }; }

/** the props a preset stands on the ground, as actors of the scene */
export function presetSet(id, lib, seed = 'set') {
  const p = PRESETS[id], set = p && SETS[p.set]; if (!set) return [];
  const R = rng(hash(seed + id)), out = [], have = (x) => !!lib.item(x); let i = 0, side = 1, along = -3;
  const put = (prop, x, z, yaw, sc) => out.push({ id: `${prop}_${++i}`, asset: prop, keys: [{ t: 0, x: +x.toFixed(2), z: +z.toFixed(2), y: 0, yaw: +yaw.toFixed(3) }], scale: sc });
  for (const [prop, n, r0, r1, sc] of set.props) {
    if (!have(prop)) continue;
    for (let k = 0; k < n; k++) {
      if (set.street && r1 === 0) { // buildings and street furniture: a row on each side of the road, the road stays free
        const w = set.street + Math.max(SIZES[prop]?.[0] ?? 4, SIZES[prop]?.[1] ?? 4) * 0.5;
        side = -side; if (side > 0) along++;
        const z = (along - 1.5) * 15 + (R() - 0.5) * 4;
        put(prop, side * (w + R() * 2.5), z, side > 0 ? -Math.PI / 2 + (R() - 0.5) * 0.12 : Math.PI / 2 + (R() - 0.5) * 0.12, sc);
      } else {
        const a = R() * 6.2832, r = r0 + Math.sqrt(R()) * (r1 - r0), x = Math.cos(a) * r, z = Math.sin(a) * r;
        if (set.street && Math.abs(x) < set.street * 0.8) { k--; continue; } // nothing stands in the road
        put(prop, x, z, R() * 6.2832, sc);
      }
    }
  }
  return out;
}
export const presetRing = (id) => (SETS[PRESETS[id]?.set]?.ring ?? 0);
