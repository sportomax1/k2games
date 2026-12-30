// Camera mode: a viewfinder over the first-person view, subject recognition and an album of snapshots.
import { V, world } from './world.js';

export const PHOTO_SUBJECTS = [
  ['heron', 'Great blue heron', '🐦', 'Stands in the shallows west of the beach'],
  ['bighorn', 'Desert bighorn', '🐏', 'Grazes on the sandstone beside the overlook trail'],
  ['eagle', 'Bald eagle', '🦅', 'Circles above camp by day'],
  ['lizard', 'Collared lizard', '🦎', 'Suns itself on a rock near the trailhead'],
  ['arch', 'Hidden Arch', '🌉', 'Down the canyon, reached by water'],
  ['petroglyphs', 'Petroglyph panel', '🪨', 'On the canyon wall, reached by water'],
  ['houseboat', 'The houseboat', '🚢', 'Moored at camp'],
  ['campfire', 'Fire after dark', '🔥', 'Camp, once night falls'],
  ['sunset', 'Lake Powell sunset', '🌅', 'Look west between 7 and 8 PM'],
  ['milkyway', 'Milky Way', '🌌', 'Look up on a dark night'],
];

export function createCamera({ ui, renderer, scene, cam, sfx, getState, onPhoto, onExit }) {
  let active = false,
    zoom = 1,
    cooldown = 0;
  const q = (s) => ui.querySelector(s);
  function inFrame() {
    const list = [];
    for (const s of world.subjects) {
      if (s.when && !s.when()) continue;
      if (s.facing) {
        if (cam.getWorldDirection(V()).dot(s.facing()) > (s.align || 0.8)) list.push(s);
        continue;
      }
      const at = s.pos(),
        d = at.distanceTo(cam.position),
        p = at.clone().project(cam);
      if (d < s.range * zoom && p.z < 1 && Math.abs(p.x) < 0.7 && Math.abs(p.y) < 0.75) list.push(s);
    }
    return list;
  }
  function shoot() {
    if (cooldown > 0) return;
    cooldown = 0.7;
    renderer.render(scene, cam);
    const c = document.createElement('canvas'),
      src = renderer.domElement,
      w = 300,
      h = 200,
      r = Math.min(src.width / w, src.height / h);
    c.width = w;
    c.height = h;
    c.getContext('2d').drawImage(src, (src.width - w * r) / 2, (src.height - h * r) / 2, w * r, h * r, 0, 0, w, h);
    const img = c.toDataURL('image/jpeg', 0.72);
    sfx.shutter();
    q('.ph-flash').animate([{ opacity: 0.85 }, { opacity: 0 }], { duration: 320 });
    const got = inFrame(),
      fresh = got.filter((s) => !getState().photos[s.id]);
    for (const s of got) getState().photos[s.id] = img;
    getState().lastPhoto = img;
    q('.ph-text').textContent = fresh.length
      ? `New in your album: ${fresh.map((s) => s.name).join(', ')}`
      : got.length
        ? `Another great shot of the ${got[0].name.toLowerCase()}`
        : 'A nice view for the album';
    if (fresh.length) sfx.chime();
    onPhoto(fresh);
  }
  q('.ph-shoot').onclick = shoot;
  q('.ph-close').onclick = () => api.exit();
  q('.ph-zoom').onclick = () => {
    zoom = zoom >= 4 ? 1 : zoom * 2;
    q('.ph-zoom').textContent = `${zoom}×`;
  };
  const api = {
    get active() {
      return active;
    },
    shoot,
    enter() {
      active = true;
      zoom = 1;
      q('.ph-zoom').textContent = '1×';
      q('.ph-text').textContent = 'Drag to aim, move to get closer. Wildlife, landmarks and skies go in your album.';
      ui.hidden = false;
    },
    exit() {
      if (!active) return;
      active = false;
      ui.hidden = true;
      cam.fov = 58;
      cam.updateProjectionMatrix();
      onExit();
    },
    update(dt) {
      cooldown -= dt;
      cam.fov += (58 / zoom - cam.fov) * (1 - Math.exp(-dt * 8));
      cam.updateProjectionMatrix();
      const f = inFrame();
      q('.ph-tag').textContent = f.map((s) => s.name).join(' · ');
      ui.classList.toggle('locked', f.length > 0);
    },
  };
  return api;
}
