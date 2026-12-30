// Hands-on camp activities. Every game shares one input: press and release (button, tap, space, E or pad A).
import { T, V, PI, clamp, mix, world, splash, emit } from './world.js';
import { ripple } from './gfx.js';
import { mats, mesh, sphere, link, fishModel, guitar as guitarModel, pose, G } from './props.js';

export const FISH = [
  { name: 'Striped bass', color: 0x9fb3b5, belly: 0xf2efe3, min: 3, max: 22, odds: 30 },
  { name: 'Smallmouth bass', color: 0x8a7a3f, belly: 0xe4d9ac, min: 1, max: 5.5, odds: 26 },
  { name: 'Largemouth bass', color: 0x5f7d42, belly: 0xe8e8cf, min: 1.5, max: 9, odds: 14 },
  { name: 'Walleye', color: 0xa08a3c, belly: 0xf4ecd0, min: 2, max: 9, odds: 12, dusk: 2.5 },
  { name: 'Channel catfish', color: 0x5d646a, belly: 0xd9d6cb, min: 3, max: 18, odds: 10, dusk: 3 },
  { name: 'Black crappie', color: 0x66706b, belly: 0xe3e6df, min: 0.5, max: 2.5, odds: 12 },
  { name: 'Bluegill', color: 0x3f6d8c, belly: 0xe0a04a, min: 0.3, max: 1.5, odds: 16 },
];
const TAU = PI * 2;
const near = (v, a, b) => v >= a && v <= b;

export function createGames({ ui, sfx, getState }) {
  const q = (s) => ui.querySelector(s),
    canvas = q('canvas'),
    k = canvas.getContext('2d'),
    W = 360;
  let H = 120,
    game = null,
    held = false,
    t = 0;

  const say = (text) => (q('.gm-text').textContent = text);
  const button = (text) => {
    q('.gm-main').hidden = !text;
    q('.gm-main').textContent = text || '';
  };
  const alt = (text) => {
    q('.gm-alt').hidden = !text;
    q('.gm-alt').textContent = text || '';
  };
  const text = (s, x, y, size = 13, color = '#f8f4e9', weight = 700, align = 'center') => {
    k.font = `${weight} ${size}px system-ui`;
    k.textAlign = align;
    k.fillStyle = color;
    k.fillText(s, x, y);
  };
  const round = (x, y, w, h, r, fill, stroke) => {
    k.beginPath();
    k.roundRect(x, y, w, h, r);
    if (fill) {
      k.fillStyle = fill;
      k.fill();
    }
    if (stroke) {
      k.strokeStyle = stroke;
      k.lineWidth = 1.5;
      k.stroke();
    }
  };
  // Horizontal gauge with coloured target zones, value 0..1
  const gauge = (label, value, zones, y, color = '#fff') => {
    text(label, 20, y - 7, 12, '#c9d8d1', 700, 'left');
    round(20, y, W - 40, 16, 8, '#ffffff1f');
    for (const [a, b, c] of zones) round(20 + a * (W - 40), y, (b - a) * (W - 40), 16, 5, c);
    const x = 20 + clamp(value, 0, 1) * (W - 40);
    round(x - 4, y - 5, 8, 26, 4, color, '#0006');
  };

  // ---- Fishing ----
  function fishing(ctx) {
    const p = ctx.player,
      rod = G(p, 0.24, 1.12, -0.3);
    link(V(0, 0, 0.25), V(0, 1.5, -1.5), 0.016, mats.dark, rod);
    const reel = sphere(0.05, 0.05, 0.05, mats.metal, 0, 0.12, 0, rod);
    const bob = G(world.root);
    bob.scale.setScalar(2.2);
    sphere(0.1, 0.1, 0.1, mats.red, 0, 0.05, 0, bob);
    sphere(0.09, 0.09, 0.09, mats.white, 0, -0.01, 0, bob);
    const lineGeo = new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(new Float32Array(14 * 3), 3));
    const line = new T.Line(lineGeo, new T.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6 }));
    line.frustumCulled = false;
    world.root.add(line);
    let state = 'aim',
      power = 0,
      wait = 0,
      dist = 0,
      from = V(),
      to = V(),
      fly = 0,
      tension = 0.4,
      progress = 0,
      species = null,
      weight = 0,
      pull = 0,
      slack = 0,
      model = null,
      nibble = 0,
      sway = 0;
    const tip = () => rod.localToWorld(V(0, 1.5, -1.5));
    const reset = () => {
      state = 'aim';
      if (model) world.root.remove(model);
      model = null;
      bob.visible = false;
      progress = 0;
      say('Hold to load the cast, release to send it. Deeper water holds bigger fish.');
      button('Hold to cast');
      alt('');
    };
    reset();
    return {
      title: 'Shore fishing',
      behind: p,
      eye: V(p.position.x + 1.9, 2.5, p.position.z - 4),
      look: V(p.position.x - 0.4, 0.7, p.position.z + 9),
      press() {
        if (state === 'aim') {
          state = 'load';
          power = 0;
        } else if (state === 'wait') {
          state = 'aim';
          say('Too early! The fish was only nibbling. Cast again.');
          bob.visible = false;
          button('Hold to cast');
        } else if (state === 'bite') {
          state = 'reel';
          tension = 0.45;
          progress = 0.12;
          slack = 0;
          sfx.good();
          say('Hooked! Hold to reel, let go when the line gets tight.');
          button('Hold to reel');
        } else if (state === 'done') reset();
      },
      release() {
        if (state !== 'load') return;
        state = 'fly';
        fly = 0;
        dist = 6 + power * 20;
        from = tip();
        to = V(p.position.x + (Math.random() - 0.5) * 3, 0.03, p.position.z + 3 + dist);
        bob.visible = true;
        sfx.whoosh();
        say('Nice cast.');
        button('');
      },
      update(dt, auto) {
        sway += dt;
        const bend = state === 'reel' ? tension : 0;
        pose(p, { arm: [0.75 + bend * 0.4, 0.75 + bend * 0.4], elbow: [0.7, 0.7], lean: -bend * 0.2 });
        rod.rotation.x =
          state === 'load'
            ? 0.9 * power
            : state === 'fly'
              ? -0.5 * (1 - Math.min(1, fly))
              : 0.25 * bend + (held && state === 'reel' ? 0.06 * Math.sin(t * 16) : 0);
        if (state === 'load') power = 0.5 - 0.5 * Math.cos((sway - (this.start ??= sway)) * 2.6);
        else this.start = undefined;
        if (state === 'fly') {
          fly += dt * 1.25;
          bob.position.lerpVectors(from, to, Math.min(1, fly));
          bob.position.y += Math.sin(Math.min(1, fly) * PI) * (2 + dist * 0.16);
          if (fly >= 1) {
            state = 'wait';
            wait = 2.6 + Math.random() * 4.5;
            nibble = 1.2;
            splash(to.x, to.z, 0.25);
            ripple(to.x, to.z, 0.3);
            sfx.splash(0.2);
            say('Watch the bobber. Strike only when it goes under.');
            button('Set the hook');
          }
        } else if (state === 'wait') {
          wait -= dt;
          nibble -= dt;
          bob.position.y = 0.05 + Math.sin(t * 2.2) * 0.03;
          if (nibble < 0 && wait > 0.8) {
            nibble = 1 + Math.random() * 2;
            ripple(to.x, to.z, 0.15);
          }
          if (wait < 0) {
            state = 'bite';
            wait = 1.15;
            const dusk = near((getState().minutes % 1440) / 60, 18, 23) || near((getState().minutes % 1440) / 60, 4, 8);
            const odds = FISH.map((f) => f.odds * (dusk ? f.dusk || 1 : 1));
            let r = Math.random() * odds.reduce((a, b) => a + b);
            species = FISH[odds.findIndex((o) => (r -= o) < 0)] || FISH[0];
            weight = species.min + (species.max - species.min) * Math.random() ** 1.6 * (0.5 + 0.5 * (dist / 26));
            splash(to.x, to.z, 0.4);
            ripple(to.x, to.z, 0.5);
            sfx.splash(0.4);
            say('Fish on! Strike now!');
          }
        } else if (state === 'bite') {
          wait -= dt;
          bob.position.y = -0.4;
          if (wait < 0) {
            state = 'done';
            bob.visible = false;
            say('It slipped off the hook. Try another cast.');
            button('Cast again');
          }
        } else if (state === 'reel') {
          const strength = 0.35 + Math.min(1, weight / 14) * 0.5;
          pull = Math.max(0, Math.sin(t * 1.35) + Math.sin(t * 3.1) * 0.5) * strength;
          tension += (held ? 0.3 + pull * 0.5 : -0.55 + pull * 0.35) * dt;
          if (held) progress += dt * (0.24 - strength * 0.12) * (near(tension, 0.35, 0.85) ? 1.35 : 0.7);
          else progress -= pull * dt * 0.045;
          if (held && Math.floor(t * 14) !== Math.floor((t - dt) * 14)) sfx.click();
          tension = Math.max(0, tension);
          slack = tension < 0.06 ? slack + dt : 0;
          const x = to.x + Math.sin(t * 1.7) * 2.2 * (1 - progress);
          bob.position.set(mix(x, p.position.x, progress), -0.1, mix(to.z, p.position.z + 3.4, clamp(progress, 0, 1)));
          if (pull > 0.4 && Math.random() < dt * 5) {
            splash(bob.position.x, bob.position.z, 0.35);
            sfx.splash(0.25);
          }
          if (tension > 1 || slack > 2.2) {
            state = 'done';
            bob.visible = false;
            sfx.bad();
            say(tension > 1 ? 'The line snapped! Ease off when it gets tight.' : 'Too much slack. It shook the hook.');
            button('Cast again');
          } else if (progress >= 1) {
            state = 'done';
            bob.visible = false;
            model = fishModel(species.color, species.belly, 0.45 + Math.min(0.75, weight * 0.045));
            model.position.set(p.position.x + 0.75, 1.35, p.position.z + 0.35);
            model.rotation.y = PI / 2;
            splash(p.position.x, p.position.z + 3.2, 0.7);
            sfx.splash(0.7);
            sfx.chime();
            const log = getState().fish,
              best = log[species.name] || 0,
              lb = weight.toFixed(1);
            if (weight > best) log[species.name] = Number(lb);
            say(
              `${species.name}, ${lb} lb${weight > best ? (best ? ' · new personal best!' : ' · first of its kind!') : ''} Released safely.`,
            );
            button('Cast again');
            ctx.report({ fish: species.name, weight: Number(lb), first: !best });
          }
        }
        if (model) model.rotation.z = Math.sin(t * 9) * 0.12 * Math.max(0, Math.sin(t * 1.5));
        line.visible = bob.visible;
        if (line.visible) {
          const a = tip(),
            b = bob.position,
            sag = state === 'reel' ? 0.3 * (1 - tension) : 1.1;
          for (let i = 0; i < 14; i++) {
            const f = i / 13;
            lineGeo.attributes.position.setXYZ(
              i,
              mix(a.x, b.x, f),
              Math.max(0.02, mix(a.y, b.y, f) - Math.sin(f * PI) * sag),
              mix(a.z, b.z, f),
            );
          }
          lineGeo.attributes.position.needsUpdate = true;
        }
        if (auto) {
          if (state === 'aim' || state === 'bite') game.press();
          else if (state === 'load' && power > 0.8) game.release();
          else if (state === 'reel') held = tension < 0.7;
          else if (state === 'done' && (this.rest = (this.rest || 0) + dt) > 3) api.stop();
        }
      },
      draw() {
        if (state === 'reel') {
          gauge(
            'Line tension',
            tension,
            [
              [0, 0.08, '#d0604d99'],
              [0.35, 0.85, '#7fbf9a99'],
              [0.9, 1, '#d0604d'],
            ],
            34,
          );
          gauge('Bringing it in', progress, [[0, clamp(progress, 0, 1), '#f0c893']], 84);
        } else if (state === 'aim' || state === 'load')
          gauge('Cast distance', state === 'load' ? power : 0, [[0.78, 1, '#7fbf9a99']], 58);
        else if (state === 'bite') text('STRIKE!', W / 2, 74, 40, '#ffd08a', 900);
        else if (state === 'done' && model) text(`${species.name} · ${weight.toFixed(1)} lb`, W / 2, 68, 19, '#ffd9a0', 800);
        else text(state === 'wait' ? 'Waiting for a bite…' : '', W / 2, 66, 15, '#c9d8d1');
      },
      dispose() {
        p.remove(rod);
        world.root.remove(bob, line);
        if (model) world.root.remove(model);
        reel.geometry.dispose();
      },
    };
  }

  // ---- Skipping stones ----
  function stones(ctx) {
    const p = ctx.player,
      rock = sphere(0.09, 0.035, 0.075, mats.dark, 0, -9, 0);
    let state = 'angle',
      a = 0,
      power = 0,
      skips = 0,
      v = V(),
      rest = 0,
      clock = 0;
    const reset = () => {
      state = 'angle';
      clock = 0;
      say('Flat and fast skips furthest. Press to lock a low angle.');
      button('Lock angle');
    };
    const throwIt = () => {
      state = 'throw';
      skips = 0;
      const flat = 1 - Math.abs(a - 0.22) * 1.35;
      rock.position.set(p.position.x + 0.35, 0.9, p.position.z + 0.5);
      v.set((Math.random() - 0.5) * 0.8, -0.4, 8 + power * 9);
      rock.userData.keep = clamp(0.5 + flat * 0.24 + power * 0.2, 0.4, 0.93);
      sfx.whoosh();
      say('');
      button('');
    };
    reset();
    return {
      title: 'Skipping stones',
      behind: p,
      eye: V(p.position.x + 1.7, 2.1, p.position.z - 3.4),
      look: V(p.position.x, 0.4, p.position.z + 10),
      press() {
        if (state === 'angle') {
          state = 'power';
          clock = 0;
          sfx.click();
          say('Now press at full strength.');
          button('Throw');
        } else if (state === 'power') throwIt();
        else if (state === 'done') reset();
      },
      update(dt, auto) {
        clock += dt;
        pose(p, {
          arm: [0, state === 'throw' ? 1.2 : -0.7],
          elbow: [0.3, 0.5],
          lean: 0.25,
          knee: [0.3, 0.3],
          leg: [0.2, 0.2],
          spread: 0.35,
        });
        if (state === 'angle') a = 0.5 + 0.5 * Math.sin(clock * 3 - 1);
        else if (state === 'power') power = 0.5 + 0.5 * Math.sin(clock * 4.2 - 1.5);
        else if (state === 'throw') {
          v.y -= 7 * dt;
          rock.position.addScaledVector(v, dt);
          rock.rotation.y += dt * 25;
          if (rock.position.y < 0.05 && v.y < 0) {
            const keep = rock.userData.keep;
            splash(rock.position.x, rock.position.z, 0.22);
            ripple(rock.position.x, rock.position.z, 0.5);
            sfx.splash(0.15);
            if (v.z * keep < 3.4 || skips > 24) {
              state = 'done';
              rest = 0;
              rock.position.y = -9;
              const best = getState().skips || 0;
              getState().skips = Math.max(best, skips);
              say(
                `${skips} skip${skips === 1 ? '' : 's'}${skips > best ? ', a new record!' : `. Your record is ${Math.max(best, skips)}.`}`,
              );
              button('Throw another');
              if (skips > best) sfx.chime();
              ctx.report({ skips, record: skips > best });
            } else {
              skips++;
              v.y = 1.1 + v.z * 0.07;
              v.z *= keep;
              rock.position.y = 0.06;
              sfx.pluck(Math.min(14, skips));
            }
          }
        }
        if (auto) {
          if (state === 'angle' && Math.abs(a - 0.22) < 0.05) game.press();
          else if (state === 'power' && power > 0.93) game.press();
          else if (state === 'done' && (rest += dt) > 2.5) api.stop();
        }
      },
      camera(eye, look) {
        if (state === 'throw')
          look.set(rock.position.x * 0.5 + p.position.x * 0.5, 0.3, Math.max(p.position.z + 10, rock.position.z));
      },
      draw() {
        if (state === 'throw' || state === 'done')
          return text(`${skips} skip${skips === 1 ? '' : 's'}`, W / 2, 74, 38, '#ffd9a0', 900);
        gauge('Release angle: low is best', a, [[0.12, 0.32, '#7fbf9acc']], 34);
        gauge('Throwing strength', state === 'power' ? power : 0, [[0.85, 1, '#7fbf9acc']], 86);
      },
      dispose: () => world.root.remove(rock),
    };
  }

  // ---- Cliff jumping ----
  function jump(ctx) {
    const p = ctx.player,
      ledge = ctx.ledge;
    let state = 'ready',
      power = 0,
      com = V(),
      v = V(),
      spin = 0,
      rest = 0,
      tuck = 0,
      after = V();
    const reset = () => {
      state = 'ready';
      spin = 0;
      tuck = 0;
      com.copy(ledge).add(V(0, 0.95, 0));
      say('Hold to crouch, release to leap. In the air, hold to tuck and flip, then open up before the water.');
      button('Hold to jump');
    };
    reset();
    const enter = () => {
      state = 'swim';
      rest = 0;
      const turns = Math.abs(spin) / TAU,
        off = Math.abs(((Math.abs(spin) + PI / 2) % PI) - PI / 2),
        dive = Math.round(Math.abs(spin) / PI) % 2 === 1,
        flips = Math.round(turns * 2) / 2,
        ball = tuck > 0.6,
        clean = !ball && off < 0.42;
      splash(com.x, com.z, ball ? 2.6 : clean ? 0.7 : 1.8);
      ripple(com.x, com.z, 1);
      sfx.splash(ball ? 1.6 : clean ? 0.6 : 1.2);
      const kind = ball ? 'cannonball' : dive ? 'dive' : 'feet first';
      const name = `${flips >= 1 ? `${flips} flip ` : ''}${kind}`;
      const score = clamp(Math.round((ball ? 6 : clean ? 7 : 4) + flips * 1.5), 1, 10);
      say(
        ball
          ? `Massive ${name}! Everyone on the beach is soaked. ${score}/10`
          : clean
            ? `Clean ${name} entry! ${score}/10`
            : `Ouch, a flat landing. ${score}/10. Straighten out sooner.`,
      );
      if (score >= 8) sfx.chime();
      const s = getState();
      s.jump = Math.max(s.jump || 0, score);
      ctx.report({ score, name, clean, flips });
      button('Climb back up');
      after.copy(com);
    };
    return {
      title: 'Jump Rock',
      eye: V(ledge.x + 7, 5.4, ledge.z + 15),
      look: V(ledge.x + 4, 4.4, ledge.z),
      press() {
        if (state === 'ready') {
          state = 'crouch';
          power = 0;
        } else if (state === 'swim' && rest > 0.6) reset();
      },
      release() {
        if (state !== 'crouch') return;
        state = 'air';
        v.set(3 + power * 1.4, 3 + power * 3, 0);
        sfx.whoosh();
        say('Hold to tuck, release to open.');
        button('Hold to tuck');
      },
      update(dt, auto) {
        if (state === 'crouch') power = Math.min(1, power + dt * 1.3);
        const c = state === 'crouch' ? power : 0;
        if (state === 'air') {
          v.y -= 6.6 * dt;
          com.addScaledVector(v, dt);
          tuck = mix(tuck, held ? 1 : 0, 1 - Math.exp(-dt * 12));
          spin -= dt * (0.75 + tuck * 6.6);
          if (com.y < 0.75) enter();
        }
        if (state === 'swim') {
          rest += dt;
          tuck = 0;
          p.position.set(after.x, rest < 0.9 ? -2.4 : -1.05 + Math.sin(t * 3) * 0.05, after.z);
          p.rotation.set(0, PI, 0);
          pose(p, { arm: [0.4, 0.4], spread: 1 + Math.sin(t * 5) * 0.3 });
        } else {
          p.rotation.order = 'YXZ';
          p.rotation.set(spin, -PI / 2, 0);
          const hip = V(0, 0.95 - c * 0.18, 0).applyEuler(p.rotation);
          p.position.copy(com).sub(hip);
          if (c) p.position.y = ledge.y - c * 0.02;
          pose(p, {
            arm: state === 'air' ? [2.9 - tuck * 2, 2.9 - tuck * 2] : [-c * 0.9, -c * 0.9],
            elbow: [0.1 + tuck, 0.1 + tuck],
            leg: [tuck * 2 + c * 0.7, tuck * 2 + c * 0.7],
            knee: [tuck * 2.2 + c * 1.2, tuck * 2.2 + c * 1.2],
            lean: c * 0.4,
          });
        }
        if (auto) {
          if (state === 'ready' && (rest += dt) > 0.8) {
            rest = 0;
            game.press();
          } else if (state === 'crouch' && power >= 1) game.release();
          else if (state === 'air') held = Math.abs(spin) < TAU * 0.86 && com.y < ledge.y + 3 && com.y > 2;
          else if (state === 'swim' && rest > 3.4) api.stop();
        }
      },
      camera(eye, look) {
        if (state === 'air' || state === 'swim') look.set(com.x, Math.max(1, com.y * 0.8), com.z);
      },
      draw() {
        if (state === 'ready' || state === 'crouch') gauge('Leap', power * (state === 'crouch'), [[0.8, 1, '#7fbf9a99']], 58);
        else if (state === 'air') {
          const off = Math.abs(((Math.abs(spin) + PI / 2) % PI) - PI / 2);
          text(`${(Math.abs(spin) / TAU).toFixed(1)} flips`, W / 2, 58, 30, '#ffd9a0', 900);
          text(off < 0.42 ? 'Straight, good for entry' : 'Keep turning', W / 2, 86, 13, off < 0.42 ? '#9fe0b9' : '#c9d8d1');
        } else text(`Best jump ${getState().jump || 0}/10`, W / 2, 68, 22, '#ffd9a0', 800);
      },
      dispose() {
        p.rotation.order = 'XYZ';
        p.rotation.set(0, 0, 0);
      },
    };
  }

  // ---- Toasting marshmallows ----
  function smores(ctx) {
    const p = ctx.player,
      f = ctx.fire,
      skewer = G(world.root),
      m = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75 });
    let toast = 0,
      height = 1,
      burning = false,
      made = 0,
      rest = 0;
    link(V(0, 0, 0), V(-1.75, 0, 0), 0.012, mats.bark, skewer);
    const marsh = mesh(new T.CapsuleGeometry(0.075, 0.07, 6, 16), m, -1.7, 0, 0, skewer);
    marsh.rotation.z = PI / 2;
    const stages = [
      [0, 0xfffaf0],
      [0.4, 0xf6dfae],
      [0.66, 0xd89a4c],
      [0.85, 0x8c4f22],
      [1, 0x1f1512],
    ].map(([a, c]) => [a, new T.Color(c)]);
    const reset = () => {
      toast = 0;
      burning = false;
      say('Hold to lower the marshmallow. Aim for golden brown, then make the s’more.');
      button('Hold over the fire');
      alt('Make s’more');
    };
    reset();
    return {
      title: 'Toasting s’mores',
      eye: V(f.x + 0.4, 1.75, f.z + 3.1),
      look: V(f.x + 0.35, 0.85, f.z),
      press() {
        if (rest > 0) return;
      },
      alt() {
        if (rest > 0) return;
        const golden = near(toast, 0.55, 0.8);
        made++;
        rest = 2.4;
        golden ? sfx.chime() : sfx.good();
        say(
          burning || toast > 0.95
            ? 'Charcoal on a cracker. Some people swear by it.'
            : golden
              ? 'Perfectly golden. The best s’more on the lake!'
              : toast < 0.3
                ? 'Barely warm, but still chocolate.'
                : 'Nicely toasted. Gooey and good.',
        );
        button('');
        alt('');
        ctx.report({ golden });
      },
      update(dt, auto) {
        height = mix(height, held && !rest ? 0 : 1, 1 - Math.exp(-dt * 6));
        const heat = (1 - height) * (0.85 + 0.35 * Math.sin(t * 2.3)) + 0.05;
        if (!rest) toast += dt * heat * 0.17;
        if (toast > 1 && !burning && !rest) {
          burning = true;
          sfx.sizzle();
          say('It caught fire! Pull it out and call it well done.');
        }
        if (held && !rest && Math.random() < dt * 2) sfx.sizzle();
        let i = stages.findIndex(([a]) => a >= toast);
        if (i < 0) i = stages.length - 1;
        const [b, cb] = stages[i],
          [a, ca] = stages[Math.max(0, i - 1)];
        m.color.copy(ca).lerp(cb, b > a ? (toast - a) / (b - a) : 1);
        m.emissive.copy(m.color).multiplyScalar(0.45);
        skewer.position.set(f.x + 1.72, 1.15 + height * 0.35, f.z + 0.25);
        skewer.rotation.set(t * 0.9, 0, 0.06 - height * 0.05);
        skewer.visible = !rest;
        if (burning && !rest)
          emit(V(f.x + 0.02, 1.2 + height * 0.35, f.z + 0.25), V(0, 0.8, 0), { life: 0.4, size: 0.22, color: 0xff8a2a });
        pose(p, { arm: [1.1, 1.1], elbow: [0.4, 0.4], leg: [1.45, 1.45], knee: [1.4, 1.4] });
        if (rest) {
          rest -= dt;
          if (rest <= 0) {
            rest = 0;
            auto ? api.stop() : reset();
          }
        } else if (auto) {
          held = toast < 0.62;
          if (toast >= 0.62) game.alt();
        }
      },
      draw: () =>
        gauge(
          'Toastiness',
          toast,
          [
            [0.3, 0.55, '#f6dfae66'],
            [0.55, 0.8, '#d89a4c'],
            [0.92, 1, '#5a2a1c'],
          ],
          58,
        ),
      dispose: () => world.root.remove(skewer),
    };
  }

  // ---- Camp griddle ----
  function cooking(ctx) {
    H = 200;
    const menu = ctx.breakfast
      ? { name: 'Blueberry pancakes', raw: '#f3e3b5', done: '#c98a3e' }
      : { name: 'Cheeseburgers', raw: '#b5585a', done: '#6e3b22' };
    const items = Array.from({ length: 4 }, (_, i) => ({ x: 62 + i * 79, side: 0, cook: -0.12 * i, scores: [], flip: 0 }));
    let rest = 0;
    say(`${menu.name}: tap each one in the green, once per side.`);
    button('Flip the hottest');
    const lo = 0.6,
      hi = 0.86;
    const act = (o) => {
      if (!o || o.side > 1 || o.cook < 0.15) return;
      o.scores.push(near(o.cook, lo, hi) ? 2 : near(o.cook, lo - 0.18, hi + 0.12) ? 1 : 0);
      sfx[o.scores.at(-1) ? 'sizzle' : 'bad']();
      o.side++;
      o.cook = 0;
      o.flip = 1;
      if (items.every((i) => i.side > 1)) {
        const s = items.flatMap((i) => i.scores).reduce((a, b) => a + b, 0);
        rest = 3;
        sfx.chime();
        button('');
        say(
          s >= 14
            ? 'Five-star camp cooking! The whole crew wants seconds.'
            : s >= 9
              ? 'A proper feast at the picnic table.'
              : 'A little rustic, but everyone cleans their plate.',
        );
        ctx.report({ score: s, name: menu.name });
      }
    };
    return {
      title: 'Camp kitchen',
      eye: ctx.eye,
      look: ctx.look,
      press: () => act(items.filter((i) => i.side < 2).sort((a, b) => b.cook - a.cook)[0]),
      tap: (x) => act(items.find((i) => Math.abs(i.x - x) < 38)),
      update(dt, auto) {
        pose(ctx.player, { arm: [0.9, 0.9 + 0.2 * Math.sin(t * 4)], elbow: [0.6, 0.5] });
        for (const o of items) {
          o.flip = Math.max(0, o.flip - dt * 2.5);
          if (o.side < 2 && !rest) o.cook = Math.min(1.15, o.cook + dt * (0.13 + 0.025 * Math.sin(o.x)));
          if (auto && o.cook > 0.68) act(o);
        }
        if (rest && (rest -= dt) <= 0) api.stop();
      },
      draw() {
        round(14, 46, W - 28, 96, 18, '#22282b', '#ffffff30');
        for (const o of items) {
          const y = 94 - Math.sin(o.flip * PI) * 40,
            r = 31;
          k.save();
          k.translate(o.x, y);
          k.scale(1, 0.35 + 0.65 * Math.abs(Math.cos(o.flip * PI)));
          const c = new T.Color(menu.raw).lerp(new T.Color(menu.done), clamp(o.side ? 1 : o.cook, 0, 1));
          if (o.cook > 0.95) c.multiplyScalar(0.35);
          k.fillStyle = c.getStyle();
          k.beginPath();
          k.arc(0, 0, r, 0, TAU);
          k.fill();
          k.restore();
          if (o.side < 2) {
            const arc = (a, b, col, w) => {
              k.strokeStyle = col;
              k.lineWidth = w;
              k.beginPath();
              k.arc(o.x, 94, 38, -PI / 2 + a * TAU, -PI / 2 + b * TAU);
              k.stroke();
            };
            arc(0, 1, '#ffffff22', 5);
            arc(lo, hi, '#7fbf9a', 7);
            arc(0, clamp(o.cook, 0, 1), o.cook > hi ? '#e06a4c' : '#ffd9a0', 3);
          }
          text(
            o.side < 2 ? `Side ${o.side + 1}` : ['Rustic', 'Good', 'Perfect'][Math.floor((o.scores[0] + o.scores[1]) / 2)],
            o.x,
            166,
            12,
            o.side < 2 ? '#c9d8d1' : '#ffd9a0',
          );
        }
        text(menu.name, W / 2, 28, 15, '#ffd9a0', 800);
      },
    };
  }

  // ---- Sandcastle ----
  function sandcastle(ctx) {
    const parts = ['Pack the foundation', 'Raise the walls', 'Stack the towers', 'Carve the battlements', 'Top the keep'];
    let step = 0,
      x = 0,
      total = 0,
      rest = 0,
      clock = 0,
      last = '';
    say(parts[0]);
    button('Tip the bucket');
    return {
      title: 'Sandcastle',
      eye: V(ctx.at.x + 2.6, 2.1, ctx.at.z + 3.8),
      look: V(ctx.at.x, 0.7, ctx.at.z),
      press() {
        if (rest) return;
        const miss = Math.abs(x - 0.5),
          s = miss < 0.06 ? 2 : miss < 0.16 ? 1 : 0;
        total += s;
        last = ['Crumbly', 'Solid', 'Perfect'][s];
        s ? sfx.pluck(step * 2 + s) : sfx.bad();
        step++;
        ctx.progress(step / 5);
        if (step === 5) {
          rest = 3;
          button('');
          sfx.chime();
          say(
            total >= 8
              ? 'A masterpiece fit for a desert king!'
              : total >= 4
                ? 'A fine castle with real character.'
                : 'It leans a bit, but it is yours.',
          );
          ctx.report({ score: total });
        } else say(parts[step]);
      },
      update(dt, auto) {
        clock += dt * (1.5 + step * 0.42);
        x = 0.5 + 0.5 * Math.sin(clock * 1.5);
        pose(ctx.player, {
          arm: [1.1 + 0.2 * Math.sin(t * 5), 1.1 - 0.2 * Math.sin(t * 5)],
          leg: [1.5, 0.1],
          knee: [1.5, 1.6],
          lean: 0.35,
        });
        if (auto && Math.abs(x - 0.5) < 0.04 && clock > 2 + step) game.press();
        if (rest && (rest -= dt) <= 0) api.stop();
      },
      draw() {
        gauge(
          step < 5 ? `${parts[step]} · ${step + 1} of 5` : 'Finished',
          x,
          [
            [0.34, 0.66, '#f0c89355'],
            [0.44, 0.56, '#7fbf9a'],
          ],
          48,
        );
        text(last, W / 2, 100, 16, '#ffd9a0', 800);
      },
      dispose: () => step < 5 && ctx.progress(0),
    };
  }

  // ---- Canyon Dice: push your luck against a friend ----
  function dice(ctx) {
    H = 210;
    const FACES = [
        ['☀️', 1],
        ['🐟', 1],
        ['🚤', 2],
        ['⭐', 3],
        ['🌵', 1],
        ['⛈️', 0],
      ],
      GOAL = 30;
    let set = [],
      pot = 0,
      you = 0,
      them = 0,
      rolling = 0,
      turn = 'you',
      wait = 0,
      over = false;
    const storms = () => set.filter((d) => d === 5).length;
    const fresh = () => {
      set = [0, 1, 2, 3, 4];
      pot = 0;
    };
    const roll = () => {
      set = set.map((d) => (d === 5 ? 5 : Math.floor(Math.random() * 6)));
      rolling = 0.5;
      sfx.click();
    };
    const settle = () => {
      if (storms() >= 3) {
        sfx.bad();
        say(turn === 'you' ? 'Three storms! You lose this round’s points.' : 'Your friend got stormed out.');
        pot = 0;
        end();
      } else {
        pot += set.reduce((a, d) => a + FACES[d][1], 0);
        if (turn === 'you') {
          say(`${pot} points on the table, ${storms()} storm${storms() === 1 ? '' : 's'}. Roll again or keep them?`);
          button('Roll again');
          alt(`Keep ${pot}`);
        }
      }
    };
    const end = () => {
      if (turn === 'you') you += pot;
      else them += pot;
      button('');
      alt('');
      if (you >= GOAL || them >= GOAL) {
        over = true;
        const won = you >= GOAL;
        won ? sfx.chime() : sfx.good();
        say(won ? `You win ${you} to ${them}!` : `Your friend wins ${them} to ${you}. Rematch?`);
        button('Play again');
        ctx.report({ won });
        wait = 0;
        return;
      }
      turn = turn === 'you' ? 'them' : 'you';
      wait = 1.5;
    };
    fresh();
    say('Storms lock. Three storms and the round is lost. First to 30 wins.');
    button('Roll the dice');
    return {
      title: 'Canyon Dice',
      eye: ctx.eye,
      look: ctx.look,
      press() {
        if (over) {
          you = them = 0;
          over = false;
          turn = 'you';
          fresh();
          button('Roll the dice');
          return say('New game. First to 30 wins.');
        }
        if (turn === 'you' && !rolling && !wait) {
          button('');
          alt('');
          roll();
        }
      },
      alt() {
        if (turn === 'you' && !rolling && !wait && pot) {
          sfx.good();
          say(`You keep ${pot}.`);
          end();
        }
      },
      update(dt, auto) {
        pose(ctx.player, { arm: [0.9, 0.9 + (rolling ? 0.4 * Math.sin(t * 25) : 0)], elbow: [0.8, 0.8] });
        if (rolling && (rolling -= dt) <= 0) {
          rolling = 0;
          settle();
          if (turn === 'them') wait = Math.max(wait, 1);
        } else if (wait && (wait -= dt) <= 0) {
          wait = 0;
          if (turn === 'you') {
            fresh();
            say('Your turn.');
            button('Roll the dice');
          } else if (!pot && storms() < 3 && !this.theirs) {
            this.theirs = true;
            fresh();
            say('Your friend rolls…');
            roll();
          } else if (this.theirs && (pot >= 12 || them + pot >= GOAL || storms() >= 2)) {
            this.theirs = false;
            say(`Your friend keeps ${pot}.`);
            end();
          } else {
            if (!this.theirs) fresh();
            this.theirs = true;
            say('Your friend rolls…');
            roll();
          }
        }
        if (turn === 'you') this.theirs = false;
        if (auto && !rolling && !wait) {
          this.think = (this.think || 0) + dt;
          if (this.think < 1) return;
          this.think = 0;
          if (over) api.stop();
          else if (turn === 'you') pot > 9 || storms() > 1 ? this.alt() : this.press();
        }
      },
      draw() {
        text(`You ${you}`, 24, 30, 17, turn === 'you' ? '#ffd9a0' : '#c9d8d1', 800, 'left');
        text(`Friend ${them}`, W - 24, 30, 17, turn === 'them' ? '#ffd9a0' : '#c9d8d1', 800, 'right');
        for (const [v, y, c] of [
          [you, 42, '#f0c893'],
          [them, 52, '#8fbdb2'],
        ]) {
          round(24, y, W - 48, 6, 3, '#ffffff1c');
          round(24, y, Math.max(6, (W - 48) * Math.min(1, v / GOAL)), 6, 3, c);
        }
        set.forEach((d, i) => {
          const x = 40 + i * 58,
            locked = d === 5;
          k.save();
          k.translate(x + 24, 118);
          if (rolling && !locked) k.rotate(Math.sin(t * 40 + i) * 0.4);
          round(-24, -24, 48, 48, 11, locked ? '#54616b' : '#f6ecd8');
          text(FACES[rolling && !locked ? Math.floor(t * 22 + i * 2) % 6 : d][0], 0, 10, 28);
          k.restore();
        });
        text(pot ? `On the table: ${pot}` : '☀️🐟🌵 1   🚤 2   ⭐ 3   ⛈️ danger', W / 2, 182, 14, '#e6eee9');
      },
    };
  }

  // ---- Campfire guitar ----
  function guitar(ctx) {
    H = 200;
    const CH = {
        G: [98, 123.5, 147, 196, 247, 392],
        C: [130.8, 164.8, 196, 261.6, 329.6],
        D: [146.8, 220, 293.7, 370],
        Em: [82.4, 123.5, 164.8, 196, 247, 329.6],
      },
      names = Object.keys(CH),
      song = 'G D Em C G D C C G D Em C G D G G'.split(' ');
    const prop = guitarModel(ctx.player);
    let i = 0,
      beat = 1.6,
      hits = 0,
      rest = 0,
      flash = -1,
      flashT = 0;
    const PERIOD = 1.25;
    const strum = (n) => {
      CH[names[n]].forEach((f, j) => sfx.note(f, j * 0.022));
      flash = n;
      flashT = 0.35;
      if (rest || i >= song.length) return;
      if (names[n] === song[i] && beat < 0.42) {
        hits++;
        i++;
        beat += PERIOD;
        if (i >= song.length) finish();
      }
    };
    const finish = () => {
      rest = 3.4;
      button('');
      const s = hits / song.length;
      say(
        s > 0.85
          ? 'The whole camp sings along!'
          : s > 0.5
            ? 'Feet are tapping around the fire.'
            : 'A loose jam. The coyotes approve.',
      );
      sfx.chime();
      ctx.report({ hits, great: s > 0.85 });
    };
    say('Strum the lit chord as its ring closes. Keys 1 to 4 work too.');
    button('Strum');
    return {
      title: 'Campfire guitar',
      eye: V(ctx.fire.x + 0.8, 1.7, ctx.fire.z + 3.6),
      look: V(ctx.fire.x + 0.8, 0.9, ctx.fire.z),
      press: () => i < song.length && strum(names.indexOf(song[i])),
      key: (n) => n < 4 && strum(n),
      tap: (x) => strum(clamp(Math.floor((x - 10) / 85), 0, 3)),
      update(dt, auto) {
        pose(ctx.player, {
          arm: [0.8, 0.7 + (flashT > 0 ? Math.sin(t * 24) * 0.2 : 0)],
          elbow: [1.2, 1.3],
          leg: [1.45, 1.45],
          knee: [1.4, 1.4],
        });
        flashT -= dt;
        if (rest) {
          if ((rest -= dt) <= 0) api.stop();
          return;
        }
        beat -= dt;
        if (auto && beat < 0.05) return strum(names.indexOf(song[i]));
        if (beat < -0.42) {
          i++;
          beat += PERIOD;
          if (i >= song.length) finish();
        }
      },
      draw() {
        for (let s = 0; s < 8 && i + s < song.length; s++)
          text(song[i + s], 40 + s * 40, 28, s ? 14 : 20, s ? '#a9bcb4' : '#ffd9a0', 800);
        names.forEach((n, j) => {
          const x = 52 + j * 85,
            on = song[i] === n && !rest;
          k.fillStyle = flash === j && flashT > 0 ? '#ffd08a' : on ? '#c98a3e' : '#ffffff1c';
          k.beginPath();
          k.arc(x, 112, 32, 0, TAU);
          k.fill();
          if (on) {
            k.strokeStyle = Math.abs(beat) < 0.25 ? '#9fe0b9' : '#ffe3b6';
            k.lineWidth = 3;
            k.beginPath();
            k.arc(x, 112, 33 + Math.max(0, beat) * 26, 0, TAU);
            k.stroke();
          }
          text(n, x, 119, 20, '#fff', 800);
          text(String(j + 1), x, 172, 11, '#a9bcb4');
        });
      },
      dispose: () => ctx.player.remove(prop),
    };
  }

  const MAKERS = { fishing, stones, jump, smores, cooking, sandcastle, dice, guitar };
  const api = {
    get active() {
      return !!game;
    },
    start(id, ctx) {
      if (game) return;
      H = 120;
      held = false;
      alt('');
      button('');
      ctx.report ||= () => {};
      const mine = ctx.report;
      ctx.report = (r) => mine(id, r);
      game = MAKERS[id](ctx);
      game.exit = ctx.exit;
      q('.gm-title').textContent = game.title;
      const dpr = Math.min(2, devicePixelRatio || 1);
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      canvas.style.aspectRatio = `${W} / ${H}`;
      k.setTransform(dpr, 0, 0, dpr, 0, 0);
      ui.hidden = false;
    },
    press() {
      if (!game || held) return;
      held = true;
      q('.gm-main').classList.add('held');
      game.press?.();
    },
    release() {
      if (!held) return;
      held = false;
      q('.gm-main').classList.remove('held');
      game?.release?.();
    },
    alt: () => game?.alt?.(),
    key: (n) => game?.key?.(n),
    stop() {
      if (!game) return;
      const g = game;
      game = null;
      held = false;
      ui.hidden = true;
      g.dispose?.();
      g.exit?.();
    },
    update(dt, auto) {
      if (!game) return;
      t += dt;
      game.update(dt, auto);
      if (!game) return;
      k.clearRect(0, 0, W, H);
      game.draw?.();
    },
    camera(eye, look) {
      if (!game?.eye) return false;
      eye.copy(game.eye);
      look.copy(game.look);
      game.camera?.(eye, look);
      if (game.behind && innerHeight > innerWidth) eye.x = look.x = game.behind.position.x + 0.5;
      return true;
    },
  };
  const main = q('.gm-main');
  main.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    main.setPointerCapture(e.pointerId);
    api.press();
  });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) main.addEventListener(ev, () => api.release());
  canvas.addEventListener('pointerdown', (e) => {
    const r = canvas.getBoundingClientRect();
    if (game?.tap) game.tap(((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H);
  });
  q('.gm-alt').onclick = () => api.alt();
  q('.gm-close').onclick = () => api.stop();
  return api;
}
