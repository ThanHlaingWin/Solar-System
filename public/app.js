import * as THREE from 'three';
import { DATA, SUN, BODY_INDEX } from './data.js';
import { t, localizeBody, unitLabel, NARRATION_MY } from './i18n.js';

const canvas = document.getElementById('scene');
const labels = document.getElementById('label-layer');
const $ = id => document.getElementById(id);
const clamp = THREE.MathUtils.clamp;
const DEG = Math.PI / 180;
const storedLang = (() => { try { return localStorage.getItem('orrery-lang'); } catch { return null; } })();
const initialLang = storedLang === 'en' || storedLang === 'my' ? storedLang : ((navigator.language || '').toLowerCase().startsWith('my') ? 'my' : 'en');
const app = {
  bodies: new Map(), clock: 0, playing: true, speed: 1, lang: initialLang,
  selectedId: null, follow: false, transition: null,
  hoverId: null, last: 0, ready: false, width: innerWidth, height: innerHeight,
};
window.__orrery = app;
// ?tv=1 is the Android TV wrapper's entry point (see android/): the D-pad gets its own
// navigation model — worlds on ◀ ▶, OK to follow, ▼ for the control bar, Back to leave.
const tv = { active: new URLSearchParams(location.search).get('tv') === '1', controls: false, index: 0 };
let tvHintTimer = 0;
app.tv = tv;
const T = (key, vars) => t(app.lang, key, vars);
const L = data => localizeBody(data, app.lang);
const fmtNum = n => Math.abs(n).toLocaleString('en-US', { maximumFractionDigits: 1 });

const startupError = text => { $('loading-screen').querySelector('span').textContent = text; };

function makeTexture(w, h, paint) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const radial = (size, stops) => makeTexture(size, size, (ctx) => {
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [at, color] of stops) g.addColorStop(at, color);
  ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
});

async function loadTextures(done) {
  const files = new Set(['earth_clouds.jpg', ...DATA.map(p => p.texture), ...DATA.flatMap(p => p.moons.map(m => m.texture).filter(Boolean))]);
  let count = 0;
  const loader = new THREE.TextureLoader();
  const values = await Promise.all([...files].map(async file => {
    try {
      const t = await loader.loadAsync(`./assets/${file}`);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = Math.min(8, app.renderer.capabilities.getMaxAnisotropy());
      return t;
    } catch (e) {
      console.warn('Could not load', file, e);
      return null;
    } finally { done(++count, files.size); }
  }));
  return Object.fromEntries(values.map((v, i) => [[...files][i], v]));
}

function addStars(scene) {
  let seed = 41783;
  const rand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const count = 3500, positions = new Float32Array(count * 3), colors = new Float32Array(count * 3);
  const palette = ['#edf1ff', '#fff2db', '#b8d8ff', '#e6d9f8'].map(c => new THREE.Color(c));
  for (let i = 0; i < count; i++) {
    const theta = rand() * Math.PI * 2, phi = Math.acos(2 * rand() - 1), r = 105 + rand() * 48;
    positions.set([r * Math.cos(theta) * Math.sin(phi), r * Math.sin(theta) * Math.sin(phi), r * Math.cos(phi)], i * 3);
    colors.set(palette[Math.floor(rand() * palette.length)].multiplyScalar(.56 + .5 * rand() ** 2).toArray(), i * 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const field = new THREE.Points(geometry, new THREE.PointsMaterial({
    size: 1.45, map: radial(32, [[0, 'white'], [.22, 'rgba(255,255,255,.88)'], [.53, 'rgba(255,255,255,.22)'], [1, 'rgba(255,255,255,0)']]),
    vertexColors: true, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, sizeAttenuation: false, toneMapped: false,
  }));
  field.renderOrder = -5; scene.add(field); return field;
}

function addGlow(root, radius, stops, color = 0xffffff) {
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: radial(256, stops), color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  glow.scale.setScalar(radius * 2); root.add(glow); return glow;
}

function orbitLine(radius, parent, opacity) {
  const points = [];
  for (let i = 0; i <= 256; i++) { const a = i / 256 * Math.PI * 2; points.push(new THREE.Vector3(Math.cos(a) * radius, Math.sin(a) * radius, 0)); }
  const line = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineBasicMaterial({ color: '#a8bed3', transparent: true, opacity, depthWrite: false }));
  line.renderOrder = 1; parent.add(line); return line;
}

function addLabel(body, isMoon) {
  const label = document.createElement('button');
  label.type = 'button';
  label.className = 'world-label ' + (isMoon ? 'small' : body.id === 'sun' ? 'sun-label' : 'major');
  label.style.setProperty('--label-accent', body.color);
  label.dataset.body = body.id;
  const mark = document.createElement('i');
  label.append(mark, document.createTextNode(body.name));
  label.addEventListener('click', () => { if (!dragMoved) selectBody(body.id); });
  label.addEventListener('pointerenter', () => setHover(body.id));
  label.addEventListener('pointerleave', () => setHover(null));
  labels.append(label); return label;
}

function moonMap(m) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const x = c.getContext('2d'), w = c.width, h = c.height, icy = m.moonKey === 'europa' || m.moonKey === 'enceladus';
  x.fillStyle = m.color; x.fillRect(0, 0, w, h);
  let seed = [...m.moonKey].reduce((a, ch) => a + ch.charCodeAt(0), 97);
  const rand = () => { seed = Math.imul(seed, 1664525) + 1013904223 >>> 0; return seed / 4294967296; };
  for (let i = 0; i < (icy ? 130 : 82); i++) {
    const px = rand() * w, py = rand() * 13 + rand() * 96, rx = 1 + rand() * (icy ? 18 : 10), ry = 1 + rand() * (icy ? 3 : 5);
    x.fillStyle = icy ? (i % 3 === 0 ? 'rgba(112,76,63,.22)' : 'rgba(255,253,234,.22)') : (i % 2 ? 'rgba(255,237,206,.15)' : 'rgba(30,22,19,.22)');
    x.beginPath(); x.ellipse(px, py, rx, ry, (rand() - .5) * 1.2, 0, Math.PI * 2); x.fill();
    if (!icy && i % 3 === 0) { x.strokeStyle = 'rgba(255,246,221,.14)'; x.lineWidth = .65; x.stroke(); }
  }
  if (icy) for (let i = 0; i < 16; i++) {
    const y = rand() * h;
    x.strokeStyle = i % 2 ? 'rgba(100,72,62,.32)' : 'rgba(126,99,84,.20)'; x.lineWidth = .6 + rand() * 1.2;
    x.beginPath(); x.moveTo(0, y); x.bezierCurveTo(75, y + rand() * 45 - 22, 180, y + rand() * 37 - 18, w, y + rand() * 30 - 15); x.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function buildSystem(scene, maps) {
  scene.add(new THREE.AmbientLight(0xa2b9d3, 1.2));
  const sunlight = new THREE.PointLight(0xfff0d2, 28, 0, 0); scene.add(sunlight);
  const root = new THREE.Group(); scene.add(root);

  const register = (data, info) => { app.bodies.set(data.id, info); };

  const sunMap = maps['sun.jpg'];
  const sunMat = new THREE.MeshBasicMaterial({ map: sunMap || null, color: sunMap ? 0xfffff2 : '#ffc887', toneMapped: false });
  const sun = new THREE.Mesh(new THREE.SphereGeometry(2.12, 64, 32), sunMat);
  sun.renderOrder = 5; root.add(sun);
  const corona = new THREE.Group(); root.add(corona);
  addGlow(corona, 8.4, [[0, 'rgba(255,249,220,.39)'], [.17, 'rgba(255,226,170,.25)'], [.37, 'rgba(255,175,87,.10)'], [.69, 'rgba(228,126,33,.026)'], [1, 'rgba(220,120,24,0)']]);
  addGlow(corona, 15, [[0, 'rgba(255,219,153,.12)'], [.47, 'rgba(247,153,67,.045)'], [1, 'rgba(237,112,45,0)']]);
  register(SUN, { data: SUN, mesh: sun, body: sun, label: addLabel(SUN), radius: 2.12, moon: false });

  for (const planet of DATA) {
    const plane = new THREE.Group(); root.add(plane);
    // The orbit ring belongs to the static root so it stays centred on the Sun while the
    // planet's own plane (holding the mesh and moons) travels along it.
    orbitLine(planet.orbit, root, .58);
    const orbit = new THREE.Group(); plane.add(orbit);
    const tilt = new THREE.Group(); tilt.rotation.z = -planet.tilt * DEG; orbit.add(tilt);
    const shape = new THREE.Group(); tilt.add(shape);
    shape.rotation.set(.12 + (DATA.indexOf(planet) % 3) * .12, planet.id === 'earth' ? 2.2 : planet.id === 'saturn' ? .4 : planet.id === 'venus' ? 2.9 : 1.2 + DATA.indexOf(planet) * .3, -.15);
    const mat = new THREE.MeshStandardMaterial({
      map: maps[planet.texture] || null, color: maps[planet.texture] ? 0xffffff : planet.color,
      emissive: maps[planet.texture] ? 0xffffff : planet.color, emissiveMap: maps[planet.texture] || null,
      emissiveIntensity: .35, roughness: .93, metalness: 0,
    });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(planet.size, 64, 40), mat);
    mesh.renderOrder = 3; shape.add(mesh);
    const record = { data: planet, mesh, body: mesh, plane, orbit, tilt, shape, material: mat, radius: planet.size, label: addLabel(planet), moon: false };

    if (planet.id === 'earth' || planet.id === 'venus') {
      const cloudMat = new THREE.MeshStandardMaterial({
        map: planet.id === 'earth' ? (maps['earth_clouds.jpg'] || null) : null,
        color: planet.id === 'earth' ? 0xffffff : 0xffedc9,
        emissive: planet.id === 'earth' ? 0xffffff : 0xffe2b3, emissiveMap: planet.id === 'earth' ? (maps['earth_clouds.jpg'] || null) : null, emissiveIntensity: .38,
        opacity: planet.id === 'earth' ? .8 : .24, transparent: true, depthWrite: false, roughness: 1,
      });
      if (planet.id === 'venus') {
        const cloudMap = makeTexture(512, 256, (x, w, h) => {
          x.fillStyle = '#d6bb95'; x.fillRect(0, 0, w, h);
          let s = 5501; const rnd = () => { s = Math.imul(s, 1664525) + 1013904223 >>> 0; return s / 4294967296; };
          for (let i = 0; i < 55; i++) { const yy = rnd() * h; x.strokeStyle = `rgba(255,241,217,${.015 + rnd() * .06})`; x.lineWidth = 1 + rnd() * 5; x.beginPath(); x.moveTo(-20, yy); x.bezierCurveTo(w * .3, yy + rnd() * 30 - 15, w * .65, yy + rnd() * 32 - 16, w + 20, yy + rnd() * 22 - 11); x.stroke(); }
        });
        cloudMat.map = cloudMap; cloudMat.emissiveMap = cloudMap;
      }
      const cloud = new THREE.Mesh(new THREE.SphereGeometry(planet.size * 1.012, 64, 40), cloudMat);
      cloud.renderOrder = 5; shape.add(cloud); record.cloud = cloud;
    }
    if (planet.id === 'earth') {
      const atmosphere = addGlow(shape, planet.size * 1.24, [[0, 'rgba(119,177,244,0)'], [.52, 'rgba(119,177,244,0)'], [.61, 'rgba(99,153,222,.42)'], [.68, 'rgba(101,167,228,.13)'], [1, 'rgba(94,167,222,0)']], 0x9ecbff);
      atmosphere.renderOrder = 1;
    }
    if (planet.id === 'saturn') {
      const bandMap = makeTexture(512, 32, (x, w, h) => {
        let seed = 827; const rand = () => { seed = Math.imul(seed, 1664525) + 1013904223 >>> 0; return seed / 4294967296; };
        for (let i = 0; i < w; i++) {
          const u = i / w, band = .55 + .17 * Math.sin(u * 105) + .16 * rand() + .12 * Math.sin(u * 44 + 1.2);
          const gap = (u > .115 && u < .137) || (u > .57 && u < .606) || (u > .875 && u < .895) || u < .075;
          const edge = Math.min(1, (1 - u) * 14) * Math.min(1, (u - .075) * 20);
          x.fillStyle = `rgba(${Math.round(205 + 35 * band)},${Math.round(179 + 31 * band)},${Math.round(139 + 35 * band)},${gap ? .045 : Math.max(0, edge * band * .94)})`;
          x.fillRect(i, 0, 1, h);
        }
      });
      const inner = planet.size * 1.22, outer = planet.size * 2.15;
      const g = new THREE.RingGeometry(inner, outer, 180, 1);
      const pos = g.attributes.position, uv = g.attributes.uv, v = new THREE.Vector3();
      for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i); uv.setXY(i, (v.length() - inner) / (outer - inner), .5); }
      const rings = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: bandMap, transparent: true, side: THREE.DoubleSide, depthWrite: false, opacity: .98 }));
      rings.rotation.x = Math.PI / 2; shape.add(rings); record.rings = rings;
    }
    if (planet.id === 'uranus') {
      const g = new THREE.RingGeometry(planet.size * 1.7, planet.size * 1.77, 128);
      const rings = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#b6d6df', transparent: true, opacity: .24, side: THREE.DoubleSide, depthWrite: false }));
      rings.rotation.x = Math.PI / 2; tilt.add(rings); record.ringHandle = rings;
    }
    register(planet, record);

    for (const m of planet.moons) {
      const data = BODY_INDEX[`${planet.id}.${m.id}`];
      const incline = new THREE.Group(); incline.rotation.x = 0; tilt.add(incline);
      const localOrbit = new THREE.Group(); incline.add(localOrbit);
      orbitLine(planet.size * 1.15 + m.orbit, localOrbit, .115);
      const mOrbit = new THREE.Group(); localOrbit.add(mOrbit);
      const mTilt = new THREE.Group(); mTilt.rotation.z = -.2; mOrbit.add(mTilt);
      const anchor = new THREE.Group(); anchor.rotation.set(.24, .4 + m.orbit, .13); mTilt.add(anchor);
      let info;
      const mr = m.size * .47;
      const ownMap = m.texture ? maps[m.texture] : null;
      const map = ownMap || moonMap(data);
      const material = new THREE.MeshStandardMaterial({
        map, color: m.tint ? new THREE.Color(...m.tint) : 0xffffff,
        emissive: m.haze ? 0x513118 : (m.tint ? new THREE.Color(...m.tint) : 0xffffff), emissiveMap: map,
        emissiveIntensity: m.haze ? .22 : .35, roughness: .95, metalness: 0,
      });
      let mesh;
      if (m.rock) {
        const g = new THREE.IcosahedronGeometry(mr, 3), p = g.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
          const bump = 1 + .14 * Math.sin(11 * x / mr + y * 9 / mr) + .085 * Math.sin(14 * y / mr - z * 9 / mr) + .065 * Math.cos(12 * z / mr + x * 5 / mr);
          p.setXYZ(i, x * bump * 1.04, y * bump * .9, z * bump * (m.id === 'phobos' ? .75 : .87));
        }
        g.computeVertexNormals();
        mesh = new THREE.Mesh(g, material); anchor.add(mesh);
        const pick = new THREE.Mesh(new THREE.SphereGeometry(mr * 1.65, 16, 12), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }));
        anchor.add(pick); pick.userData.bodyId = data.id;
        mesh.userData.interactive = true;
      } else {
        mesh = new THREE.Mesh(new THREE.SphereGeometry(mr, 40, 26), material); anchor.add(mesh);
      }
      mesh.renderOrder = 4;
      const label = addLabel(data, true);
      const moonInfo = { data, mesh, body: mesh, object: anchor, orbit: mOrbit, plane: localOrbit, anchor: mOrbit, material, radius: mr, label, moon: true, owner: record, worldRadius: Math.max(mr, .035) };
      moonInfo.orbit = mOrbit;
      record.moons ||= []; record.moons.push(moonInfo); register(data, moonInfo);
    }
  }

  // The model clock runs in Earth days; world periods are used for relative cadence.
  // One real second advances 1.6 model days at 1x, so the inner worlds visibly drift
  // while Neptune takes about a minute per circuit instead of millennia.
  const DAYS_PER_SECOND = 1.6;
  const orbitalAngle = (phase, days, period, direction = 1) => (phase || 0) + direction * (days / period) * Math.PI * 2;

  function advance(dt) {
    app.clock += dt;
    const days = app.clock * DAYS_PER_SECOND;
    sun.rotation.y = -.47 + days * .018;
    for (const b of app.bodies.values()) {
      const o = b.data;
      if (!o.period) continue;
      if (!b.moon && b.plane) {
        const angle = orbitalAngle(o.phase, days, o.period);
        b.plane.position.set(Math.cos(angle) * o.orbit, Math.sin(angle) * o.orbit, 0);
        b.shape.rotation.y = 1.2 + o.phase + days * (Math.sign(o.day) || 1) * .045;
        if (b.cloud) b.cloud.rotation.y = days * .006;
      } else if (b.moon && b.orbit) {
        const owner = o.parent ? DATA.find(p => p.id === o.parent) : null;
        if (!owner) continue;
        const sign = o.reverse ? -1 : 1;
        const angle = orbitalAngle(o.phase, days, o.period, sign);
        const radius = owner.size * 1.15 + o.orbit;
        b.orbit.position.set(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
        b.mesh.rotation.y = .24 + o.phase + (o.reverse ? -1 : 1) * days * .12;
      }
    }
  }
  return { root, update: advance };
}

const camera = app.camera = new THREE.PerspectiveCamera(26, innerWidth / innerHeight, .05, 300);
let overview = null, transition = null, approachAt = 0;
const goal = new THREE.Vector3(), look = new THREE.Vector3();

function updateCamera(dt) {
  const body = app.selectedId ? app.bodies.get(app.selectedId) : null;
  const damping = 1 - Math.exp(-dt * 7);
  if (transition?.mode === 'focus' && body) {
    const anchor = new THREE.Vector3(); body.body.getWorldPosition(anchor);
    const aspect = camera.aspect;
    const userPanel = aspect > 1.25 ? Math.min(.30, (app.width > 1050 ? 408 : 320) / app.width) : 0;
    const isMoon = !!body.moon;
    let distance = (isMoon ? Math.max(.51, body.radius * 11) : Math.max(1.45, body.radius * 5.5)) + (isMoon ? .26 : .8);
    if (app.width <= 680 && aspect < .75) distance *= 1.42;
    const visibleWidth = 1 - userPanel;
    const horizontal = (.5 - (aspect > 1.25 ? userPanel / 2 : 0)) * visibleWidth;
    const vertical = aspect < 1 ? .39 : aspect < 1.25 ? .48 : .5;
    const view = camera.clone();
    const yaw = isMoon ? -.38 : -.28, pitch = isMoon ? .2 : body.data.id === 'saturn' ? .38 : .23;
    orbitYaw = yaw; orbitPitch = pitch;
    const direction = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    view.position.copy(anchor).addScaledVector(direction, distance);
    view.lookAt(anchor);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(horizontal * 2 - 1, vertical * 2 - 1), view);
    view.position.copy(anchor).sub(ray.ray.direction.clone().multiplyScalar(distance));
    view.lookAt(anchor);
    const orient = view.quaternion;
    goal.lerp(view.position, approachAt === 0 ? 1 : damping);
    look.lerp(anchor, approachAt === 0 ? 1 : damping);
    camera.quaternion.slerp(orient, approachAt === 0 ? 1 : damping);
    transition.elapsed += dt;
    if (transition.elapsed > .15) { camera.position.copy(goal); camera.lookAt(look); }
    if (transition.elapsed >= .8) transition = null;
  } else if (transition?.mode === 'overview') {
    transition.elapsed += dt;
    const k = Math.min(1, transition.elapsed / 1.1), e = k * k * (3 - 2 * k);
    goal.lerp(overview.position, e);
    look.lerp(overview.look, e);
    camera.position.copy(goal); camera.lookAt(look);
    if (k >= 1) transition = null;
  } else if (body && app.follow) {
    const anchor = new THREE.Vector3(); body.body.getWorldPosition(anchor);
    const current = camera.position.clone().sub(anchor), dist = current.length();
    const desired = anchor.clone().addScaledVector(current.normalize(), dist);
    camera.position.lerp(desired, 1 - Math.exp(-dt * 6));
    camera.lookAt(anchor);
  } else if (body) {
    // Once settled, keep the selected body centred while the model clock keeps running.
    const anchor = new THREE.Vector3(); body.body.getWorldPosition(anchor);
    if (approachAt) {
      const offset = camera.position.clone().sub(look);
      const next = anchor.clone().add(offset);
      camera.position.copy(next); look.copy(anchor);
    }
    camera.lookAt(look);
  } else {
    camera.position.copy(goal); camera.lookAt(look);
  }
  camera.updateMatrixWorld();
}

function setOverview(immediate = false) {
  app.selectedId = null; app.follow = false; app.transition = null;
  $('planet-panel').hidden = true; $('empty-panel').hidden = false;
  $('hero-heading').parentElement.classList.remove('is-tucked');
  $('hint').classList.remove('is-hidden');
  setHover(null);
  labels.classList.remove('tucked');
  document.querySelectorAll('.nav-item, .sun-item, .world-label').forEach(b => b.classList.remove('active'));
  const aspect = app.width / app.height;
  const portrait = aspect < .75, tablet = aspect < 1.15;
  // The reference sketch reads as a flat diagram: look straight down on the orbital
  // plane so the Sun-centred planetary orbits and moon paths draw as true circles.
  const fitWidth = portrait ? 20.5 : tablet ? 25.5 : 30;
  const fitHeight = portrait ? 15.5 : tablet ? 24.5 : 23;
  const distance = Math.max(fitWidth / (aspect * .5), fitHeight * .5) / Math.tan(camera.fov * DEG / 2);
  const target = new THREE.Vector3(portrait ? -.1 : .42, portrait ? -.8 : .12, 0);
  const dir = new THREE.Vector3(0, 0, 1).normalize();
  const pos = target.clone().addScaledVector(dir, distance);
  overview = { position: pos, look: target.clone() };
  if (immediate) { goal.copy(overview.position); look.copy(overview.look); orbitYaw = 0; orbitPitch = 0; }
  else { transition = { mode: 'overview', elapsed: 0 }; }
  camera.position.copy(goal); camera.lookAt(look);
}

function refreshPanel() {
  const raw = BODY_INDEX[app.selectedId];
  if (!raw) return;
  const data = L(raw);
  const panel = $('planet-panel'), owner = data.parent ? DATA.find(p => p.id === data.parent) : raw;
  panel.hidden = false; $('empty-panel').hidden = true;
  panel.dataset.body = data.id;
  panel.style.setProperty('--panel-accent', data.color || data.accent);
  $('planet-name').textContent = data.name; $('panel-kicker').textContent = `${data.number} / ${data.kind}`;
  $('planet-number').textContent = data.number; $('planet-epithet').textContent = data.epithet;
  $('planet-description').textContent = data.description || data.blurb || '';
  $('hero-heading').parentElement.classList.add('is-tucked');
  $('hint').classList.add('is-hidden');
  const stat = (key, value) => {
    const safe = Array.isArray(value) ? value : [null, ''];
    const [n, unit] = safe;
    const val = n == null ? '—' : fmtNum(n);
    $(key).innerHTML = `${key === 'stat-day' && n < 0 ? '−' : ''}${val}<small> ${unitLabel(unit, app.lang)}</small>`;
  };
  stat('stat-diameter', data.diameter);
  const period = data.parent
    ? (data.period ? `${fmtNum(data.period)} ${T('dayUnit')}` : '—')
    : data.id === 'sun' ? '—'
    : app.lang === 'my' ? `${fmtNum(data.period)} ${T('dayUnit')}` : data.orbitPeriod;
  $('stat-orbit').innerHTML = `${period}<small> ${data.parent ? T('orbitWord') : data.id === 'sun' ? '' : T('aroundSun')}</small>`;
  if (data.id === 'sun') $('stat-orbit').innerHTML = `—<small> ${T('centerWord')}</small>`;
  stat('stat-day', data.day || [null, '']);
  stat('stat-temp', data.temp);
  $('stat-note').textContent = data.statNote;
  $('observed-title').textContent = data.observedTitle || data.name;
  $('observed-detail').textContent = data.observedDetail || data.detail;
  labels.querySelectorAll('.world-label').forEach(el => el.classList.toggle('active', el.dataset.body === data.id));
  // Boolean(...) matters: a planet has no `parent`, and toggle(cls, undefined) would flip every item on.
  document.querySelectorAll('.nav-item, .sun-item').forEach(el => el.classList.toggle('active', Boolean(el.dataset.body === data.id || (data.parent && el.dataset.body === data.subject))));
  const group = $('moon-list'), all = owner.moons || [];
  group.replaceChildren(); $('moon-count').textContent = all.length ? T('moonCountShown', { n: all.length }) : T('moonCountNone');
  if (!all.length) { const p = document.createElement('p'); p.className = 'moon-empty'; p.textContent = T('moonEmpty'); group.append(p); }
  for (const m of all) {
    const b = L(BODY_INDEX[`${owner.id}.${m.id}`]), button = document.createElement('button');
    button.type = 'button'; button.className = 'moon-button'; button.dataset.moon = b.id;
    button.setAttribute('aria-pressed', String(b.id === app.selectedId)); button.setAttribute('aria-label', T('viewBody', { name: b.name }));
    const dot = document.createElement('i'); dot.style.setProperty('--moon-color', b.color);
    button.append(dot, document.createTextNode(b.name)); button.onclick = () => selectBody(b.id); group.append(button);
  }
}

function selectBody(id, immediate = false) {
  if (!BODY_INDEX[id] || !app.bodies.has(id)) return;
  app.selectedId = id; app.follow = false; transition = { mode: 'focus', elapsed: 0 };
  approachAt = immediate ? 1 : 0; refreshPanel();
  if (app.width <= 680) {
    // Start the small-screen bottom sheet at the top; updateCamera handles the pull-back.
    $('planet-panel').scrollTop = 0;
  }
  updateFollowButton();
}
function clearSelection() { app.follow = false; setOverview(false); }
function updateFollowButton() {
  const button = $('follow-button');
  button.setAttribute('aria-pressed', String(app.follow));
  button.querySelector('span').textContent = app.follow ? T('stopFollow') : T('follow');
}
function nextBody() {
  const ids = ['sun', ...DATA.map(p => p.id)];
  const i = ids.indexOf(app.selectedId);
  selectBody(ids[i < 0 || i === ids.length - 1 ? 0 : i + 1]);
}
function priorBody() {
  const ids = ['sun', ...DATA.map(p => p.id)];
  const i = ids.indexOf(app.selectedId);
  selectBody(ids[i <= 0 ? ids.length - 1 : i - 1]);
}

function buildNav() {
  const rail = $('planet-rail'); rail.replaceChildren();
  for (const p of DATA) {
    const info = L(p);
    const button = document.createElement('button'); button.type = 'button'; button.className = 'nav-item'; button.dataset.body = p.id;
    button.title = `${p.number} · ${info.name}`; button.setAttribute('aria-label', T('viewBody', { name: info.name }));
    button.style.setProperty('--orb-glow', p.color + '66');
    button.innerHTML = `<span class="nav-orb ${p.id}" aria-hidden="true"></span><span></span>`;
    button.lastElementChild.textContent = info.name;
    button.onclick = () => selectBody(p.id); rail.append(button);
  }
  if (app.selectedId) {
    const data = BODY_INDEX[app.selectedId];
    document.querySelectorAll('.nav-item, .sun-item').forEach(el => el.classList.toggle('active', Boolean(el.dataset.body === data.id || (data.parent && el.dataset.body === data.subject))));
  }
}
buildNav();
document.querySelector('.sun-item').onclick = () => selectBody('sun');
$('deselect').onclick = clearSelection;
$('overview-button').onclick = clearSelection;
document.querySelector('[data-home]').addEventListener('click', e => { e.preventDefault(); clearSelection(); });
$('panel-next').onclick = nextBody;
$('follow-button').onclick = () => {
  if (!app.selectedId) return;
  app.follow = !app.follow; approachAt = 0; transition = app.follow ? null : { mode: 'focus', elapsed: 0 }; updateFollowButton();
  if (app.follow) { orbitYaw = -.28; orbitPitch = .23; }
};
$('play-button').onclick = () => setPaused(app.playing);
function setPaused(paused) {
  app.playing = !paused;
  $('play-button').setAttribute('aria-pressed', String(paused));
  $('play-button').setAttribute('aria-label', T(paused ? 'resumeOrbits' : 'pauseOrbits'));
  $('status-label').textContent = T(paused ? 'statusPaused' : 'statusLive');
  document.querySelector('.status-pill').classList.toggle('is-paused', paused);
}
function setSpeed(v) { app.speed = clamp(Number(v) || 1, .25, 2); $('speed').value = app.speed; $('speed-value').textContent = `${app.speed}×`; $('speed').style.setProperty('--fill', `${(app.speed - .25) / 1.75 * 100}%`); $('speed').setAttribute('aria-valuetext', T('speedAria', { n: app.speed })); }
$('speed').oninput = e => { setSpeed(e.target.value); }; setSpeed(1);
if ('speechSynthesis' in window) {
  // The synthetic narration is a fallback; a real device voice makes the story much easier to follow.
  $('audiobook-button').title = T('audioTitle');
}
$('help-button').onclick = () => $('help-dialog').showModal();
$('help-dialog').querySelector('.close-dialog').onclick = () => $('help-dialog').close();
$('help-dialog').onclick = e => { if (e.target.id === 'help-dialog') $('help-dialog').close(); };
$('fullscreen-button').onclick = async () => {
  try { document.fullscreenElement ? await document.exitFullscreen() : await document.documentElement.requestFullscreen(); }
  catch { showToast(T('toastFullscreen')); }
};
document.addEventListener('fullscreenchange', () => {
  $('fullscreen-button').setAttribute('aria-label', T(document.fullscreenElement ? 'exitFullscreen' : 'fullscreen'));
  resize();
});
$('zoom-in-button').onclick = () => tvZoom(.78);
$('zoom-out-button').onclick = () => tvZoom(1.28);
addEventListener('resize', resize);

const popovers = $('moon-tooltip');
const projected = new THREE.Vector3();
function hitBody(clientX, clientY, extra = 0) {
  let found = { id: null, score: Infinity };
  for (const b of app.bodies.values()) {
    const anchor = new THREE.Vector3(); b.body.getWorldPosition(anchor);
    projected.copy(anchor).project(camera); if (projected.z < -1 || projected.z > 1) continue;
    const x = (projected.x + 1) * innerWidth / 2, y = (1 - projected.y) * innerHeight / 2;
    const dist = camera.position.distanceTo(anchor), px = b.radius / Math.max(.01, dist * Math.tan(camera.fov * DEG / 2)) * innerHeight / 2;
    const r = Math.max(b.moon ? 11 : 9, px) + extra, d = Math.hypot(clientX - x, clientY - y);
    // Prefer the closest projected surface; planets win ties over their moons.
    if (d <= r) { const score = d / r + (b.moon ? .08 : 0); if (score < found.score) found = { id: b.data.id, score }; }
  }
  return found.id;
}
function setHover(id) {
  if (id === app.hoverId) return;
  app.hoverId = id;
  canvas.classList.toggle('has-hover', !!id);
  labels.querySelectorAll('.world-label').forEach(el => el.classList.toggle('hover', el.dataset.body === id));
  if (id) { const info = L(BODY_INDEX[id]); popovers.textContent = info.parent ? T('moonOf', { name: info.name, parent: info.parentName }) : info.name; popovers.hidden = false; }
  else popovers.hidden = true;
}
let drag = null, moved = false, dragMoved = false;
const pointers = new Map(); let pinch = null;
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('pointerdown', e => {
  if (e.button !== 0 && e.pointerType === 'mouse') return;
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 1) { drag = { x: e.clientX, y: e.clientY, time: performance.now() }; moved = false; dragMoved = false; }
  if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); }
});
canvas.addEventListener('pointermove', e => {
  if (!pointers.has(e.pointerId)) {
    if (e.pointerType === 'mouse' && app.ready) { const id = hitBody(e.clientX, e.clientY); setHover(id); popovers.style.left = e.clientX + 'px'; popovers.style.top = e.clientY + 'px'; }
    return;
  }
  const old = pointers.get(e.pointerId); pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2 && pinch) {
    const [a, b] = [...pointers.values()], d = Math.hypot(a.x - b.x, a.y - b.y), k = d / Math.max(1, pinch); pinch = d;
    if (app.selectedId) {
      const body = app.bodies.get(app.selectedId).body.getWorldPosition(new THREE.Vector3());
      const off = camera.position.clone().sub(body);
      const targetDistance = clamp(off.length() / clamp(k, .8, 1.2), body.moon ? .12 : .24, 80);
      camera.position.copy(body).add(off.setLength(targetDistance));
      if (!app.follow) { camera.lookAt(body); look.copy(body); }
    }
  } else if (drag) {
    if (!moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 5) { moved = true; dragMoved = true; transition = null; labels.classList.add('is-moving'); }
    if (moved) {
      const dx = e.clientX - old.x, dy = e.clientY - old.y;
      const center = app.selectedId ? app.bodies.get(app.selectedId).body.getWorldPosition(new THREE.Vector3()) : look.clone();
      orbitYaw -= dx * .0055; orbitPitch = clamp(orbitPitch + dy * .0038, -.06, 1.36);
      const radius = camera.position.distanceTo(center);
      camera.position.set(center.x + Math.sin(orbitYaw) * Math.cos(orbitPitch) * radius, center.y + Math.sin(orbitPitch) * radius, center.z + Math.cos(orbitYaw) * Math.cos(orbitPitch) * radius);
      camera.lookAt(center);
      if (!app.selectedId) { goal.copy(camera.position); look.copy(center); }
    }
  }
});
let orbitYaw = -.09, orbitPitch = .52;
function endPointer(e) {
  if (!pointers.has(e.pointerId)) return;
  pointers.delete(e.pointerId); pinch = null;
  if (pointers.size === 0) {
    const click = drag && !moved && e.type === 'pointerup' && performance.now() - drag.time < 650;
    drag = null; labels.classList.remove('is-moving');
    if (click) { const id = hitBody(e.clientX, e.clientY, 2); if (id) selectBody(id); }
  } else if (pointers.size === 1) { const [id, p] = pointers.entries().next().value; drag = { x: p.x, y: p.y, time: performance.now() }; }
}
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(type, endPointer);
canvas.addEventListener('pointerleave', () => setHover(null));
canvas.addEventListener('wheel', e => {
  e.preventDefault(); transition = null; if (app.selectedId) approachAt = 1;
  if (app.selectedId) {
    const body = app.bodies.get(app.selectedId).body.getWorldPosition(new THREE.Vector3());
    const off = camera.position.clone().sub(body);
    const targetDistance = clamp(off.length() * Math.exp(e.deltaY * .001), body.moon ? .12 : .24, 80);
    camera.position.copy(body).add(off.setLength(targetDistance));
  } else {
    const off = camera.position.clone().sub(look);
    const targetDistance = clamp(off.length() * Math.exp(e.deltaY * .001), 20, 150);
    camera.position.copy(look).add(off.setLength(targetDistance));
    goal.copy(camera.position);
  }
}, { passive: false });

function updateOverlays() {
  if (!app.ready) return;
  const focus = app.selectedId ? app.bodies.get(app.selectedId) : null;
  for (const b of app.bodies.values()) {
    if (!b.label) continue;
    const anchor = new THREE.Vector3(); b.body.getWorldPosition(anchor);
    const pos = anchor.project(camera);
    let visible = pos.z > -1 && pos.z < 1 && pos.x > -1.04 && pos.x < 1.04 && pos.y > -1.04 && pos.y < 1.04;
    // In overview mode keep the diagram clean: show only the Sun label and the
    // currently hovered/selected body label.
    if (!focus && b.data.id !== 'sun' && b.data.id !== app.hoverId) visible = false;
    b.label.classList.toggle('visible', visible);
    const x = (pos.x * .5 + .5) * innerWidth, y = (-pos.y * .5 + .5) * innerHeight;
    b.label.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`;
    b.label.classList.toggle('active', b === focus);
  }
  const ring = $('selection-ring');
  ring.classList.toggle('visible', !!focus && focus !== app.bodies.get('sun'));
  if (focus) {
    const pos = focus.body.getWorldPosition(new THREE.Vector3()).project(camera);
    const x = (pos.x * .5 + .5) * innerWidth, y = (-pos.y * .5 + .5) * innerHeight;
    const dist = camera.position.distanceTo(focus.body.getWorldPosition(new THREE.Vector3()));
    const r = Math.max(focus.moon ? 11 : 17, focus.radius / Math.max(.01, dist * Math.tan(camera.fov * DEG / 2)) * innerHeight / 2 + (focus.moon ? 7 : 11));
    ring.style.width = ring.style.height = `${r * 2}px`;
    ring.style.transform = `translate3d(${x - r}px,${y - r}px,0)`;
  }
}

function resize() {
  app.width = innerWidth; app.height = innerHeight;
  app.renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1)); app.renderer.setSize(app.width, app.height, false);
  camera.aspect = app.width / app.height; camera.updateProjectionMatrix();
  if (app.selectedId) {
    if (transition?.mode !== 'focus') transition = null;
    if (!transition) {
      const b = app.bodies.get(app.selectedId);
      if (b) {
        const anchor = b.body.getWorldPosition(new THREE.Vector3());
        const offset = camera.position.clone().sub(look).setLength(camera.position.distanceTo(anchor) || 4);
        camera.position.copy(anchor).add(offset); look.copy(anchor); camera.lookAt(look);
      }
    }
  } else setOverview(true);
  document.body.classList.toggle('compact', app.width < 680);
}

function audioSetup() {
  let ctx, buffer, source, started = 0, offset = 0, amb = null, narration = null, master = null;
  const duration = 52, script = [
    [0, 8, 'You are looking at our solar system. A yellow star, eight planets, and the moons that travel with them. The Sun holds nearly all the mass here.'],
    [8, 17, 'Mercury races around in eighty eight days. Venus hides below an acid cloud and spins backwards. Earth is our blue home, with continents, oceans, and one large Moon.'],
    [17, 25.5, 'Mars is smaller and rusty, with two tiny moons. Beyond it is Jupiter, a giant with banded clouds and four especially large companions.'],
    [25.5, 35.5, 'Saturn wears rings of ice and rock. Titan has a thick orange sky over methane seas. Far away Enceladus sprays the ocean beneath its icy crust into space.'],
    [35.5, 44, 'Uranus is tipped on its side and follows a long route around the Sun. Neptune orbits still farther out, in blue, with winds racing across the planet.'],
    [44, 52, 'Orrery is a slower look at our neighborhood. Select any world to learn its story. In this model, distances and sizes are compressed, so the whole system stays in view.'],
  ];
  const init = () => {
    if (ctx) return; const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ctx = new AC(); const rate = ctx.sampleRate, frames = Math.round(duration * rate), pcm = new Float32Array(frames);
    const forms = [[730, 1090, 2440], [570, 840, 2410], [510, 750, 2470]], pitch = [0, .07, .13, .05, -.06, .11, .04, .06, .12];
    let seed = 5832;
    for (const [start, end, text] of script) {
      const words = text.split(/\s+/); let at = start + .19;
      for (const word of words) {
        const length = Math.max(.13, word.length * .069 + (word.length > 6 ? .07 : 0)), n = Math.round(length * rate), startAt = Math.round(at * rate);
        const form = forms[(word.length + start) % forms.length], phase = [0, 0, 0];
        for (let j = 0; j < n && startAt + j < frames; j++) {
          const u = j / n, env = Math.min(1, u * 16) * Math.min(1, (1 - u) * 22);
          seed = Math.imul(seed, 1664525) + 1013904223 >>> 0;
          const gate = Math.floor(u * Math.max(4, word.length * 1.2)), ch = word.charCodeAt(gate % word.length);
          const f0 = pitch[(ch + gate) % pitch.length] * (.94 + ((ch * 31) % 30) / 118) * (1 + .015 * Math.sin(j / rate * 34));
          let v = 0; for (let k = 0; k < 3; k++) { phase[k] += 2 * Math.PI * f0 * (k === 2 ? 2.45 : 1) / rate; v += Math.sin(phase[k]) * [1.0, .5, .13][k]; }
          pcm[startAt + j] += v * env * .032 * (1 + .17 * Math.sin(Math.min(1, u * 16) * Math.PI));
        }
        at += length + .028;
      }
    }
    buffer = ctx.createBuffer(1, frames, rate); buffer.copyToChannel(pcm, 0);
  };
  const ambience = on => {
    init(); if (!ctx) return false;
    if (on && !amb) {
      master = ctx.createGain(); master.gain.value = .48; master.connect(ctx.destination);
      const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 390; filter.connect(master);
      const oscillators = [];
      for (const [f, gv, lfo, depth, type] of [[55, .04, .032, .017, 'triangle'], [82.41, .022, .045, .013, 'sine'], [110, .012, .027, .007, 'sine']]) {
        const o = ctx.createOscillator(), g = ctx.createGain(), sweep = ctx.createOscillator(), amt = ctx.createGain();
        o.type = type; o.frequency.value = f; g.gain.value = gv; sweep.type = 'sine'; sweep.frequency.value = lfo; amt.gain.value = depth;
        sweep.connect(amt); amt.connect(g.gain); o.connect(g); g.connect(filter); o.start(); sweep.start(); oscillators.push(o, sweep);
      }
      amb = { filter, oscillators };
    } else if (!on && amb) { for (const o of amb.oscillators) o.stop(); amb.filter.disconnect(); amb = null; }
    $('audio-button').setAttribute('aria-pressed', String(!!amb)); $('audio-button').setAttribute('aria-label', T(amb ? 'muteSound' : 'enableSound'));
    return !!amb;
  };
  const speechOK = 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
  const spoken = script.map(([, , text]) => text).join(' ');
  let speech = false, timeAtSpeech = 0;
  const stopSpeech = () => { if (speechOK) window.speechSynthesis.cancel(); speech = false; narration?.disconnect(); narration = null; };
  const stopNarration = () => {
    if (source) { try { source.onended = null; source.stop(); } catch { /* ended */ } source = null; }
    stopSpeech();
    $('audiobook-button').setAttribute('aria-pressed', 'false'); $('audiobook-text').textContent = T('listenLabel'); $('intro-progress').classList.remove('visible');
  };
  const narrate = async () => {
    init(); if (!ctx) return; await ctx.resume();
    if (speech || source) {
      if (speech) offset = Math.min(duration, (ctx.currentTime - timeAtSpeech) / 2);
      else offset = (offset + (ctx.currentTime - started) * 2) % duration;
      stopNarration(); return;
    }
    offset = 0;
    // Prefer the browser's speech engine when present; Web Audio is the silent-speaker fallback.
    if (speechOK) {
      try {
        const voiceList = window.speechSynthesis.getVoices();
        const myVoice = app.lang === 'my' ? voiceList.find(v => /^my/i.test(v.lang || '')) : null;
        const chosen = myVoice || voiceList.find(v => v.lang?.startsWith('en') && /natural|google|samantha|aria|zira/i.test(v.name)) || voiceList.find(v => v.lang?.startsWith('en'));
        const utterance = new SpeechSynthesisUtterance(myVoice ? NARRATION_MY : spoken);
        utterance.lang = myVoice ? myVoice.lang : 'en-US'; utterance.rate = myVoice ? .9 : .94; if (chosen) utterance.voice = chosen;
        utterance.onend = () => { if (speech) stopNarration(); };
        utterance.onerror = () => { if (speech) stopNarration(); };
        window.speechSynthesis.cancel(); window.speechSynthesis.speak(utterance); speech = true; timeAtSpeech = ctx.currentTime;
      } catch { speech = false; }
    }
    if (!speech) {
      const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 4800; filter.Q.value = .45;
      const gain = ctx.createGain(); gain.gain.value = 1.3; filter.connect(gain); master = master || ctx.createGain(); master.gain.value = .48; master.connect(ctx.destination); gain.connect(master);
      narration = filter;
      source = ctx.createBufferSource(); source.buffer = buffer; source.connect(narration); source.onended = () => { if (source) stopNarration(); };
      started = ctx.currentTime; source.start(0, 0);
    }
    $('audiobook-button').setAttribute('aria-pressed', 'true'); $('audiobook-text').textContent = T('listenPause'); $('intro-progress').classList.add('visible');
  };
  return {
    resume: () => (init(), ctx?.resume()), ambience, narrate, stopNarration,
    progress() {
      if (!ctx || (!source && !speech)) return;
      const p = speech ? (ctx.currentTime - timeAtSpeech) / 2 : offset + (ctx.currentTime - started) * 2;
      if (!speech && p >= duration) return stopNarration();
      $('intro-progress-fill').style.width = `${clamp(p / duration, 0, 1) * 100}%`;
      if (speech && p > duration + 2) { speech = false; stopNarration(); }
    },
  };
}
const audio = audioSetup();
app.ambient = false;
$('audio-button').onclick = () => { app.ambient = audio.ambience(!app.ambient); };
$('audiobook-button').onclick = () => { audio.narrate(); };

function applyLanguage() {
  document.documentElement.lang = app.lang;
  document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = T(el.dataset.i18n); });
  document.querySelectorAll('[data-i18n-html]').forEach(el => { el.innerHTML = T(el.dataset.i18nHtml); });
  document.querySelectorAll('[data-i18n-aria]').forEach(el => el.setAttribute('aria-label', T(el.dataset.i18nAria)));
  document.querySelectorAll('[data-i18n-title]').forEach(el => el.setAttribute('title', T(el.dataset.i18nTitle)));
  document.querySelectorAll('[data-i18n-content]').forEach(el => el.setAttribute('content', T(el.dataset.i18nContent)));
  document.querySelectorAll('.lang-option').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lang === app.lang)));
  document.title = T('docTitle');
  if ('speechSynthesis' in window) $('audiobook-button').title = T('audioTitle');
  audio.stopNarration();
  setPaused(!app.playing);
  setSpeed(app.speed);
  updateFollowButton();
  $('audio-button').setAttribute('aria-label', T(app.ambient ? 'muteSound' : 'enableSound'));
  buildNav();
  for (const b of app.bodies.values()) if (b.label?.lastChild) b.label.lastChild.textContent = L(b.data).name;
  setHover(null);
  if (app.selectedId) refreshPanel();
  if (tv.active) tvHint(6);
}
function setLanguage(lang) {
  if (lang !== 'en' && lang !== 'my') return;
  if (lang !== app.lang) {
    app.lang = lang;
    try { localStorage.setItem('orrery-lang', lang); } catch { /* storage unavailable */ }
  }
  applyLanguage();
}
document.querySelectorAll('.lang-option').forEach(button => { button.onclick = () => setLanguage(button.dataset.lang); });
applyLanguage();

// ---------- Android TV remote ----------
function tvHint(seconds = 5) {
  if (!tv.active) return;
  const el = $('tv-hint'), text = $('tv-hint-text');
  if (!el || !text) return;
  text.innerHTML = T(tv.controls ? 'tvHintControls' : 'tvHintWorld');
  el.classList.add('is-visible');
  clearTimeout(tvHintTimer);
  tvHintTimer = setTimeout(() => el.classList.remove('is-visible'), seconds * 1000);
}
// Remote zoom works like the mouse wheel: it moves the camera only, never the clock.
function tvZoom(factor) {
  transition = null;
  if (app.selectedId) {
    approachAt = 1;
    const body = app.bodies.get(app.selectedId).body.getWorldPosition(new THREE.Vector3());
    const off = camera.position.clone().sub(body);
    const dist = clamp(off.length() * factor, body.moon ? .12 : .24, 80);
    camera.position.copy(body).add(off.setLength(dist));
    look.copy(body);
  } else {
    const off = camera.position.clone().sub(look);
    const dist = clamp(off.length() * factor, 20, 150);
    camera.position.copy(look).add(off.setLength(dist));
    goal.copy(camera.position);
  }
  camera.updateMatrixWorld();
}
// Every control reachable with the remote, in the order ◀ ▶ walks them.
function tvFocusables() {
  const list = [];
  const sun = document.querySelector('.sun-item');
  if (sun) list.push({ el: sun, act: () => selectBody('sun') });
  document.querySelectorAll('#planet-rail .nav-item').forEach(el => list.push({ el, act: () => selectBody(el.dataset.body) }));
  document.querySelectorAll('#moon-list .moon-button').forEach(el => list.push({ el, act: () => selectBody(el.dataset.moon) }));
  const click = (id, keep) => { const el = $(id); if (el) list.push({ el, act: () => el.click(), keep }); };
  click('play-button', true);
  const speed = document.querySelector('.speed-wrap');
  if (speed) list.push({ el: speed, keep: true, act: () => { const steps = [.25, .5, .75, 1, 1.25, 1.5, 1.75, 2]; const i = steps.indexOf(app.speed); setSpeed(steps[(i + 1) % steps.length]); } });
  click('zoom-out-button', true);
  click('zoom-in-button', true);
  click('overview-button', false);
  click('audio-button', true);
  click('audiobook-button', true);
  click('help-button', true);
  const lang = document.querySelector('.lang-switch');
  if (lang) list.push({ el: lang, keep: true, act: () => setLanguage(app.lang === 'en' ? 'my' : 'en') });
  return list;
}
function tvPaintFocus() {
  document.querySelectorAll('.tv-focus').forEach(el => el.classList.remove('tv-focus'));
  if (!tv.active || !tv.controls) return;
  const list = tvFocusables();
  if (!list.length) return;
  tv.index = ((tv.index % list.length) + list.length) % list.length;
  const el = list[tv.index].el;
  el.classList.add('tv-focus');
  try { el.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); } catch { /* older WebViews */ }
}
function tvSetControls(on) {
  tv.controls = on;
  document.body.classList.toggle('tv-controls', on);
  if (on) {
    const list = tvFocusables();
    const active = list.findIndex(f => f.el.classList.contains('active'));
    tv.index = active >= 0 ? active : Math.min(tv.index, list.length - 1);
    tvPaintFocus();
  } else {
    document.querySelectorAll('.tv-focus').forEach(el => el.classList.remove('tv-focus'));
    try { document.activeElement?.blur?.(); } catch { /* noop */ }
  }
  tvHint();
}
// Returns true when the key was consumed by the TV navigation model.
function tvKey(e) {
  const code = e.keyCode || e.which, key = e.key || '';
  const ok = key === 'Enter' || key === 'Select' || code === 23 || code === 66;
  const back = key === 'Escape' || key === 'Back' || key === 'GoBack' || key === 'BrowserBack' || code === 4 || code === 27;
  const left = key === 'ArrowLeft' || code === 21, right = key === 'ArrowRight' || code === 22;
  const up = key === 'ArrowUp' || code === 19, down = key === 'ArrowDown' || code === 20;
  if (e.ctrlKey || e.metaKey || e.altKey) return false;
  const dialog = $('help-dialog');
  if (dialog.open) {
    if (ok || back) { e.preventDefault(); dialog.close(); tvHint(); return true; }
    return false;
  }
  if (!ok && !back && !left && !right && !up && !down) return false;
  e.preventDefault();
  if (tv.controls) {
    if (left) { tv.index -= 1; tvPaintFocus(); }
    else if (right) { tv.index += 1; tvPaintFocus(); }
    else if (up || back) { tvSetControls(false); return true; }
    else if (ok) {
      const list = tvFocusables(), entry = list[((tv.index % list.length) + list.length) % list.length];
      if (entry) {
        const keep = entry.keep === true;
        entry.act();
        if (keep) tvPaintFocus(); else tvSetControls(false);
      }
    }
    tvHint();
    return true;
  }
  if (left) priorBody();
  else if (right) nextBody();
  else if (ok) { if (app.selectedId) $('follow-button').click(); else selectBody('sun'); }
  else if (down) { tvSetControls(true); return true; }
  tvHint();
  return true;
}
// Called from the Android wrapper: returns true when the app handled Back itself.
app.tvBack = () => {
  if (!tv.active) return false;
  const dialog = $('help-dialog');
  if (dialog.open) { dialog.close(); return true; }
  if (tv.controls) { tvSetControls(false); return true; }
  if (app.selectedId) { clearSelection(); return true; }
  return false;
};
// Hardware media keys forwarded by the wrapper.
app.tvRemote = action => {
  if (!tv.active) return;
  if (action === 'playpause') { setPaused(app.playing); if (tv.controls) tvPaintFocus(); tvHint(); }
  else if (action === 'controls') tvSetControls(!tv.controls);
};

document.addEventListener('keydown', e => {
  if (tv.active && tvKey(e)) return;
  if ($('help-dialog').open) return;
  const tag = e.target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === 'Space' && !(document.activeElement instanceof HTMLButtonElement)) { e.preventDefault(); setPaused(app.playing); }
  else if (e.key === 'Escape') { if (app.selectedId) clearSelection(); else if (app.hoverId) setHover(null); }
  else if (e.key === 'ArrowRight') { e.preventDefault(); nextBody(); }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); priorBody(); }
  else if (e.key.toLowerCase() === 'f' && app.selectedId) $('follow-button').click();
  else if (e.key.toLowerCase() === 'r') clearSelection();
  else if (e.key === '?' || e.key === 'h') $('help-dialog').showModal();
});

function showToast(text) { const el = $('toast'); el.textContent = text; el.hidden = false; clearTimeout(showToast.timer); showToast.timer = setTimeout(() => { el.hidden = true; }, 3000); }

async function start() {
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }); }
  catch (e) { console.error(e); return startupError(T('webglError')); }
  app.renderer = renderer;
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12;
  resize();
  const scene = app.scene = new THREE.Scene();
  const stars = addStars(scene);
  const maps = await loadTextures((n, total) => { $('loading-bar').style.width = `${8 + Math.round(n / total * 84)}%`; });
  app.model = buildSystem(scene, maps);
  app.sky = stars;
  app.ready = true; app.last = performance.now();
  setOverview(true); updateCamera(0);
  // ?paused starts with the clock held; ?speed=0.5 sets an initial cadence.
  const query = new URLSearchParams(location.search);
  if (query.has('speed')) setSpeed(query.get('speed'));
  if (query.has('paused')) setPaused(true);
  updateCamera(0); renderer.render(scene, camera);
  $('loading-bar').style.width = '100%';
  setTimeout(() => { $('loading-screen').classList.add('is-ready'); }, 180);
  setTimeout(() => { $('loading-screen').hidden = true; }, 800);
  if (tv.active) setTimeout(() => tvHint(9), 750);
  Object.assign(app, { select: selectBody, deselect: clearSelection, reset: clearSelection, next: nextBody, previous: priorBody, toggleFollow: () => $('follow-button').click(), setLanguage, measure: id => {
    const b = id ? app.bodies.get(id) : null; if (!b) return null;
    const p = new THREE.Vector3(); b.body.getWorldPosition(p); p.project(camera);
    return { id, x: (p.x * .5 + .5) * innerWidth, y: (-p.y * .5 + .5) * innerHeight, radius: b.radius, z: p.z };
  } });
  requestAnimationFrame(function frame(t) {
    app.raf = requestAnimationFrame(frame);
    const dt = Math.min(.05, Math.max(0, (t - app.last) / 1000)); app.last = t;
    const simDt = app.playing ? dt * app.speed : 0;
    app.model.update(simDt, t / 1000); updateCamera(dt); renderer.render(scene, app.camera);
    updateOverlays();
    stars.material.opacity = Math.min(.93, stars.material.opacity + dt * .34);
    audio.progress();
  });
}
start();
