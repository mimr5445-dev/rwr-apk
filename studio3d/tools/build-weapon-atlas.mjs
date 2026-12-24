// The Aegis weapons share one external atlas (CC0): node tools/build-weapon-atlas.mjs /tmp/a/aegis-protocol/assets/textures/weapons
import sharp from 'sharp'; const s = process.argv[2] + '/weapons_atlas_', o = new URL('../../app/src/main/assets/studio3d/content/weapons/', import.meta.url).pathname;
await sharp(s + 'albedo.jpg').webp({ quality: 86 }).toFile(o + 'atlas_c.webp'); await sharp(s + 'normal.jpg').webp({ quality: 86 }).toFile(o + 'atlas_n.webp');
const g = async (n) => (await sharp(s + n).greyscale().raw().toBuffer({ resolveWithObject: true })), r = await g('roughness.jpg'), m = await g('metallic.jpg'), d = Buffer.alloc(r.info.width * r.info.height * 3); for (let i = 0; i < d.length / 3; i++) { d[i * 3] = 255; d[i * 3 + 1] = r.data[i * r.info.channels]; d[i * 3 + 2] = m.data[i * m.info.channels]; }
await sharp(d, { raw: { width: r.info.width, height: r.info.height, channels: 3 } }).webp({ quality: 88 }).toFile(o + 'atlas_orm.webp');
