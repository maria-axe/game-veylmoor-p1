import * as THREE from 'three';

const loader = new THREE.TextureLoader();
interface Picture {
  source: THREE.Texture['source'];
  /** Those that wait for it to arrive; null once it has. */
  users: THREE.Texture[] | null;
}

/** One for each file. */
const known = new Map<string, Picture>();

/**
 * A picture from a file. However often it is asked for, the graphics card keeps it once: each caller gets a texture
 * of its own, to repeat and turn as it likes, over the same picture.
 */
export function loadPicture(file: string) {
  const picture = known.get(file);
  if (!picture) {
    const first = loader.load(file, () => {
      for (const user of entry.users!) user.needsUpdate = true;
      entry.users = null;
    });
    const entry: Picture = { source: first.source, users: [] };
    known.set(file, entry);
    return first;
  }
  const texture = new THREE.Texture();
  texture.source = picture.source;
  if (picture.users) picture.users.push(texture);
  else texture.needsUpdate = true;
  return texture;
}
