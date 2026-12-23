import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export const BASE = new URL('./content/', document.baseURI).href;
const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const tex = new THREE.TextureLoader();
export const loadGLB = (url) => gltf.loadAsync(url);
export const parseGLB = (buf) => new Promise((ok, no) => gltf.parse(buf, '', ok, no));
export function texture(path, { srgb = false, repeat = true, aniso = 4 } = {}) {
  const t = tex.load(BASE + path);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  return t;
}
export const json = (path) => fetch(BASE + path).then((r) => { if (!r.ok) throw new Error(path + ' ' + r.status); return r.json(); });
