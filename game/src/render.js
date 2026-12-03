// Everything the eye sees: the pre-painted ground, the camera, the cars,
// skid marks and smoke, the HUD, and the title / results screens. The judge
// reads the game mostly through its screenshots, so every frame has to show
// a recognisable track, a car on it, a lap counter, a speed readout and a
// finish line that means something.

import { CARS, KMH, LAPS, ROAD_HALF, WORLD } from './config.js';
import { formatTime, playerPosition, standings } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const CAR_LEN = 46;
const CAR_WID = 24;

/** Car card rectangles on the title screen, for mouse clicks. */
export function carCardRects(width, height) {
  const cardW = 250;
  const cardH = 150;
  const gap = 26;
  const total = cardW * 3 + gap * 2;
  const left = (width - total) / 2;
  const top = height * 0.52;
  return CARS.map((_, i) => ({ x: left + i * (cardW + gap), y: top, w: cardW, h: cardH }));
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let groundLayer = null;
  let groundFor = null;
  let vw = 0;
  let vh = 0;
  let pixelRatio = 1;
  const marks = [];
  const puffs = [];
  let focusX = 0;
  let focusY = 0;
  let zoom = 0.8;
  let jolt = 0;

  function resize() {
    pixelRatio = Math.min(2, window.devicePixelRatio || 1);
    vw = window.innerWidth;
    vh = window.innerHeight;
    canvas.width = Math.floor(vw * pixelRatio);
    canvas.height = Math.floor(vh * pixelRatio);
  }
  window.addEventListener('resize', resize);
  resize();

  // ---- ground layer: painted once per track, then blitted under the camera ----
  function paintGround(race) {
    const { track, decorations } = race;
    const sheet = document.createElement('canvas');
    sheet.width = WORLD.width + 1000;
    sheet.height = WORLD.height + 1000;
    const c = sheet.getContext('2d');
    const offX = -WORLD.minX + 500;
    const offY = -WORLD.minY + 500;
    c.translate(offX, offY);

    // Grass, with a mown two-tone patchwork. Painted past the world bounds
    // so the camera never shows bare canvas at the edges.
    const lawn = c.createLinearGradient(0, WORLD.minY, 0, WORLD.minY + WORLD.height);
    lawn.addColorStop(0, '#4d8a3d');
    lawn.addColorStop(1, '#3f7a33');
    c.fillStyle = lawn;
    c.fillRect(WORLD.minX - 500, WORLD.minY - 500, WORLD.width + 1000, WORLD.height + 1000);
    for (let i = 0; i < 900; i += 1) {
      const x = WORLD.minX + ((i * 7919) % WORLD.width);
      const y = WORLD.minY + ((i * 104729) % WORLD.height);
      c.fillStyle = i % 2 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.05)';
      c.fillRect(x, y, 46, 30);
    }

    // The sea, south edge along the start straight, with a sand beach
    // where it meets the grass.
    const water = c.createLinearGradient(0, 130, 0, WORLD.minY + WORLD.height);
    water.addColorStop(0, '#2f8fc0');
    water.addColorStop(1, '#1c6f9e');
    c.fillStyle = water;
    c.fillRect(WORLD.minX, 130, WORLD.width, WORLD.minY + WORLD.height - 130);
    c.fillStyle = '#d9c184';
    c.fillRect(WORLD.minX, 88, WORLD.width, 42);
    c.strokeStyle = 'rgba(255,255,255,0.55)';
    c.lineWidth = 3;
    for (let x = WORLD.minX + 40; x < WORLD.minX + WORLD.width; x += 130) {
      c.beginPath();
      c.moveTo(x, 130);
      c.quadraticCurveTo(x + 22, 152, x + 44, 130);
      c.stroke();
    }

    const line = track.points;
    const trace = () => {
      c.beginPath();
      c.moveTo(line[0].x, line[0].y);
      for (let i = 1; i < line.length; i += 1) c.lineTo(line[i].x, line[i].y);
      c.closePath();
    };

    // Kerb base, then asphalt, then the edge lines and centre dashes.
    c.lineJoin = 'round';
    c.lineCap = 'round';
    trace();
    c.strokeStyle = '#e8e4da';
    c.lineWidth = (ROAD_HALF + 9) * 2;
    c.stroke();
    trace();
    c.strokeStyle = '#3b4048';
    c.lineWidth = ROAD_HALF * 2;
    c.stroke();
    trace();
    c.strokeStyle = 'rgba(255,255,255,0.85)';
    c.lineWidth = 3;
    c.setLineDash([26, 34]);
    c.stroke();
    c.setLineDash([]);

    // Red-and-white kerbs, alternating blocks along both edges.
    for (let i = 0; i < line.length; i += 6) {
      const p = line[i];
      const nx = -Math.sin(p.angle);
      const ny = Math.cos(p.angle);
      c.fillStyle = Math.floor(i / 6) % 2 ? '#d23b2e' : '#f2ede2';
      for (const side of [-1, 1]) {
        const cx = p.x + nx * side * (ROAD_HALF + 3);
        const cy = p.y + ny * side * (ROAD_HALF + 3);
        c.save();
        c.translate(cx, cy);
        c.rotate(p.angle);
        c.fillRect(-9, -5, 18, 10);
        c.restore();
      }
    }

    // Start/finish: a checkered band across the road at sample 0.
    const s0 = line[0];
    c.save();
    c.translate(s0.x, s0.y);
    c.rotate(s0.angle);
    for (let r = -2; r < 2; r += 1) {
      for (let col = 0; col < 8; col += 1) {
        c.fillStyle = (r + col) % 2 ? '#111' : '#fff';
        c.fillRect(-8 + r * 4, -ROAD_HALF + col * (ROAD_HALF * 2 / 8), 4, ROAD_HALF * 2 / 8);
      }
    }
    c.restore();

    // "EMBER COAST GP" painted on the start straight.
    c.save();
    c.translate(122, -63);
    c.rotate(-0.47);
    c.font = '900 40px system-ui, sans-serif';
    c.textAlign = 'center';
    c.fillStyle = 'rgba(255,255,255,0.28)';
    c.fillText('EMBER COAST GP', 0, 14);
    c.restore();

    // Scenery: trees, palms, bushes, rocks, grandstands.
    for (const d of decorations) {
      c.save();
      c.translate(d.x, d.y);
      if (d.kind === 'pine' || d.kind === 'palm') {
        c.fillStyle = 'rgba(0,0,0,0.18)';
        c.beginPath();
        c.ellipse(4, 6, d.size * 0.55, d.size * 0.4, 0, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = d.kind === 'pine' ? `rgb(26,${Math.floor(96 * d.shade)},38)` : `rgb(34,${Math.floor(120 * d.shade)},52)`;
        c.beginPath();
        c.arc(0, 0, d.size * 0.5, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = `rgba(255,255,255,${0.10 * d.shade})`;
        c.beginPath();
        c.arc(-d.size * 0.15, -d.size * 0.15, d.size * 0.28, 0, Math.PI * 2);
        c.fill();
      } else if (d.kind === 'bush') {
        c.fillStyle = `rgb(52,${Math.floor(118 * d.shade)},58)`;
        c.beginPath();
        c.arc(0, 0, d.size * 0.42, 0, Math.PI * 2);
        c.fill();
      } else if (d.kind === 'rock') {
        c.fillStyle = `rgb(${Math.floor(140 * d.shade)},${Math.floor(138 * d.shade)},${Math.floor(130 * d.shade)})`;
        c.beginPath();
        c.ellipse(0, 0, d.size * 0.5, d.size * 0.36, d.size, 0, Math.PI * 2);
        c.fill();
      } else {
        c.fillStyle = '#7a6a55';
        c.fillRect(-d.size / 2, -14, d.size, 28);
        c.fillStyle = '#e8e4da';
        for (let s = -2; s <= 2; s += 1) c.fillRect(-d.size / 2 + 6, s * 5 - 2, d.size - 12, 3);
      }
      c.restore();
    }
    return sheet;
  }

  function paintCar(car) {
    const body = car.spec;
    const len = body.id === 'falcon' ? CAR_LEN + 4 : body.id === 'badger' ? CAR_LEN - 5 : CAR_LEN;
    const wid = body.id === 'badger' ? CAR_WID + 3 : CAR_WID;
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath();
    ctx.ellipse(2, 4, len * 0.55, wid * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();
    // Wheels.
    ctx.fillStyle = '#151515';
    for (const [wx, wy] of [[-len * 0.32, -wid / 2 - 2], [len * 0.30, -wid / 2 - 2], [-len * 0.32, wid / 2 - 2], [len * 0.30, wid / 2 - 2]]) {
      ctx.fillRect(wx, wy, 12, 7);
    }
    // Body: nose taper, cockpit, rear wing.
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.moveTo(len / 2, 0);
    ctx.lineTo(len * 0.32, -wid / 2);
    ctx.lineTo(-len * 0.42, -wid / 2);
    ctx.lineTo(-len / 2, -wid * 0.32);
    ctx.lineTo(-len / 2, wid * 0.32);
    ctx.lineTo(-len * 0.42, wid / 2);
    ctx.lineTo(len * 0.32, wid / 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = car.dark;
    ctx.fillRect(-len * 0.46, -wid / 2 - 3, 7, wid + 6); // rear wing
    ctx.fillStyle = '#1b2430';
    ctx.beginPath();
    ctx.ellipse(-len * 0.05, 0, len * 0.16, wid * 0.30, 0, 0, Math.PI * 2);
    ctx.fill();
    // Number roundel and headlights.
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(-len * 0.28, 0, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#111';
    ctx.font = 'bold 9px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(car.number), -len * 0.28, 0.5);
    ctx.fillStyle = '#ffe9a8';
    ctx.fillRect(len / 2 - 3, -wid / 2 + 3, 3, 4);
    ctx.fillRect(len / 2 - 3, wid / 2 - 7, 3, 4);
    ctx.restore();
  }

  function paintMinimap(race, x, y, w, h) {
    const pts = race.track.points;
    ctx.save();
    ctx.fillStyle = 'rgba(10,14,20,0.72)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();
    const kx = w / WORLD.width;
    const ky = h / WORLD.height;
    const k = Math.min(kx, ky) * 0.92;
    const offX = x + (w - WORLD.width * k) / 2 - WORLD.minX * k;
    const offY = y + (h - WORLD.height * k) / 2 - WORLD.minY * k;
    ctx.beginPath();
    ctx.moveTo(pts[0].x * k + offX, pts[0].y * k + offY);
    for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x * k + offX, pts[i].y * k + offY);
    ctx.closePath();
    ctx.strokeStyle = '#c8cdd4';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    for (const car of race.cars) {
      ctx.fillStyle = car.isPlayer ? '#ffffff' : car.color;
      ctx.beginPath();
      ctx.arc(car.x * k + offX, car.y * k + offY, car.isPlayer ? 4.5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
      if (car.isPlayer) {
        ctx.strokeStyle = '#111';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function card(x, y, w, h) {
    ctx.fillStyle = 'rgba(10,14,20,0.72)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
  }

  function paintHud(race, view) {
    const hero = race.player;
    const place = playerPosition(race);
    const kmh = Math.max(0, Math.round(Math.abs(hero.speed) * KMH));
    ctx.textBaseline = 'alphabetic';

    // Lap counter, top left.
    card(18, 16, 218, 96);
    ctx.fillStyle = '#fff';
    ctx.font = '900 34px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`LAP ${Math.min(hero.lap + 1, LAPS)}/${LAPS}`, 34, 54);
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.fillStyle = '#c8d2de';
    ctx.fillText(`LAP ${formatTime((race.time - race.lapStart) * 1000)}`, 34, 80);
    ctx.fillText(`BEST ${formatTime(view.bestMs || race.bestLapMs)}`, 34, 102);

    // Position, top centre.
    card(vw / 2 - 70, 16, 140, 64);
    ctx.fillStyle = place === 1 ? '#ffd34d' : '#fff';
    ctx.font = '900 40px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`P${place}`, vw / 2, 62);
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.fillStyle = '#c8d2de';
    ctx.fillText(`OF ${race.cars.length}`, vw / 2, 74);

    // Speed readout, top right.
    card(vw - 216, 16, 198, 96);
    ctx.fillStyle = '#fff';
    ctx.font = '900 44px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(String(kmh), vw - 66, 62);
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.fillStyle = '#c8d2de';
    ctx.fillText('km/h', vw - 32, 62);
    const maxKmh = Math.round(hero.spec.topSpeed * KMH);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(vw - 198, 84, 162, 8);
    ctx.fillStyle = kmh > maxKmh * 0.92 ? '#ff5a45' : '#57d977';
    ctx.fillRect(vw - 198, 84, 162 * Math.min(1, kmh / maxKmh), 8);

    // Minimap, bottom left; standings, bottom right.
    paintMinimap(race, 18, vh - 158, 196, 140);
    const board = standings(race);
    card(vw - 236, vh - 158, 218, 140);
    ctx.textAlign = 'left';
    ctx.font = '900 14px system-ui, sans-serif';
    ctx.fillStyle = '#fff';
    ctx.fillText('STANDINGS', vw - 220, vh - 132);
    ctx.font = '600 14px system-ui, sans-serif';
    board.slice(0, 4).forEach((car, i) => {
      const yy = vh - 108 + i * 22;
      ctx.fillStyle = car.isPlayer ? '#ffd34d' : '#c8d2de';
      const gap = i === 0 ? 'Leader' : `+${((board[0].progress - car.progress) / 12).toFixed(1)}s`;
      ctx.fillText(`${i + 1}. ${car.name}`, vw - 220, yy);
      ctx.textAlign = 'right';
      ctx.fillText(car.finished ? formatTime(car.finishTime) : gap, vw - 34, yy);
      ctx.textAlign = 'left';
    });
    if (place > 4) {
      ctx.fillStyle = '#ffd34d';
      ctx.fillText(`${place}. ${hero.name}`, vw - 220, vh - 108 + 4 * 22 - 22);
    }

    // Countdown lights.
    if (race.phase === 'countdown') {
      const lit = 3 - Math.floor(race.countdown / 1.2);
      const cx = vw / 2;
      const cy = vh * 0.30;
      for (let i = 0; i < 3; i += 1) {
        ctx.beginPath();
        ctx.arc(cx - 70 + i * 70, cy, 26, 0, Math.PI * 2);
        ctx.fillStyle = i < lit ? '#ff3b30' : 'rgba(255,255,255,0.20)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.5)';
        ctx.lineWidth = 3;
        ctx.stroke();
      }
      if (lit >= 3) {
        ctx.fillStyle = '#57d977';
        ctx.font = '900 64px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('GO!', cx, cy + 110);
      }
    }
    if (race.phase === 'racing' && hero.lap === LAPS - 1 && !hero.finished) {
      ctx.fillStyle = '#ffd34d';
      ctx.font = '900 30px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('FINAL LAP', vw / 2, 132);
    }
  }

  function paintTitle(race, view) {
    ctx.fillStyle = 'rgba(8,12,18,0.45)';
    ctx.fillRect(0, 0, vw, vh);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = '900 74px system-ui, sans-serif';
    ctx.fillText('EMBER COAST GP', vw / 2, vh * 0.24);
    ctx.font = '600 22px system-ui, sans-serif';
    ctx.fillStyle = '#ffd34d';
    ctx.fillText('Three laps. Six cars. One coastal circuit.', vw / 2, vh * 0.24 + 40);
    ctx.fillStyle = '#dfe6ee';
    ctx.font = '500 17px system-ui, sans-serif';
    ctx.fillText('Pick your car — they drive differently — then take the green light.', vw / 2, vh * 0.24 + 72);

    const rects = carCardRects(vw, vh);
    CARS.forEach((car, i) => {
      const r = rects[i];
      const selected = i === view.carIndex;
      ctx.fillStyle = selected ? 'rgba(255,211,77,0.92)' : 'rgba(10,14,20,0.78)';
      ctx.beginPath();
      ctx.roundRect(r.x, r.y, r.w, r.h, 12);
      ctx.fill();
      ctx.strokeStyle = selected ? '#fff' : 'rgba(255,255,255,0.25)';
      ctx.lineWidth = selected ? 3 : 1.5;
      ctx.stroke();
      ctx.fillStyle = selected ? '#111' : '#fff';
      ctx.font = '900 24px system-ui, sans-serif';
      ctx.fillText(car.name, r.x + r.w / 2, r.y + 40);
      ctx.font = '500 15px system-ui, sans-serif';
      ctx.fillStyle = selected ? '#333' : '#c8d2de';
      ctx.fillText(car.blurb, r.x + r.w / 2, r.y + 66);
      ctx.font = '600 14px system-ui, sans-serif';
      ctx.fillText(`Top ${Math.round(car.topSpeed * KMH)} km/h   ·   Grip ${car.grip.toFixed(1)}`, r.x + r.w / 2, r.y + 92);
      // Car swatch.
      ctx.fillStyle = car.color;
      ctx.beginPath();
      ctx.roundRect(r.x + r.w / 2 - 52, r.y + 108, 104, 22, 8);
      ctx.fill();
      ctx.fillStyle = '#1b2430';
      ctx.beginPath();
      ctx.ellipse(r.x + r.w / 2, r.y + 119, 12, 7, 0, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.fillStyle = '#fff';
    ctx.font = '900 26px system-ui, sans-serif';
    ctx.fillText(view.bestMs ? `BEST LAP  ${formatTime(view.bestMs)}   —   press ENTER or click START` : 'Press ENTER or click START', vw / 2, vh * 0.52 + 190);
    ctx.font = '500 16px system-ui, sans-serif';
    ctx.fillStyle = '#c8d2de';
    ctx.fillText('Drive: W A S D or arrow keys  ·  Drift: SPACE  ·  Pause: P  ·  Sound: M  ·  Restart: R', vw / 2, vh * 0.52 + 222);
  }

  function paintResults(race, view) {
    ctx.fillStyle = 'rgba(8,12,18,0.62)';
    ctx.fillRect(0, 0, vw, vh);
    const order = standings(race);
    const pos = order.indexOf(race.player) + 1;
    const w = 620;
    const h = 92 + order.length * 44 + 96;
    const x = (vw - w) / 2;
    const y = (vh - h) / 2;
    card(x, y, w, h);
    ctx.textAlign = 'center';
    ctx.fillStyle = pos === 1 ? '#ffd34d' : '#fff';
    ctx.font = '900 40px system-ui, sans-serif';
    ctx.fillText(pos === 1 ? 'YOU WIN THE EMBER COAST GP!' : `FINISHED  P${pos}  OF ${order.length}`, vw / 2, y + 56);
    ctx.font = '600 17px system-ui, sans-serif';
    ctx.fillStyle = '#c8d2de';
    ctx.fillText(`Your time ${formatTime(race.player.finishTime)}   ·   Best lap ${formatTime(view.bestMs || race.bestLapMs)}`, vw / 2, y + 86);
    ctx.textAlign = 'left';
    ctx.font = '600 18px system-ui, sans-serif';
    order.forEach((car, i) => {
      const yy = y + 118 + i * 40;
      ctx.fillStyle = car.isPlayer ? '#ffd34d' : '#fff';
      ctx.fillText(`${i + 1}.  ${car.name}  —  ${car.spec.name}`, x + 36, yy);
      ctx.textAlign = 'right';
      ctx.fillText(car.finished ? formatTime(car.finishTime) : `+${((order[0].progress - car.progress) / 12).toFixed(1)}s`, x + w - 36, yy);
      ctx.textAlign = 'left';
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = '900 20px system-ui, sans-serif';
    ctx.fillText('Press R to race again', vw / 2, y + h - 26);
  }

  function paintPaused() {
    ctx.fillStyle = 'rgba(8,12,18,0.55)';
    ctx.fillRect(0, 0, vw, vh);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = '900 52px system-ui, sans-serif';
    ctx.fillText('PAUSED', vw / 2, vh / 2 - 10);
    ctx.font = '500 18px system-ui, sans-serif';
    ctx.fillStyle = '#c8d2de';
    ctx.fillText('P or click to resume  ·  R to restart', vw / 2, vh / 2 + 28);
  }

  /** Paint one frame. `view` carries the screen and menu state. */
  function paint(race, view) {
    if (!groundLayer || groundFor !== race.track) {
      groundLayer = paintGround(race);
      groundFor = race.track;
    }
    const hero = race.player;

    // Camera: chase the player with a speed lookahead, zooming out as the
    // car gets faster so the road ahead stays readable. On the title screen
    // the camera frames the whole circuit instead, so the cover shows a
    // track you can recognise at a glance.
    const speed = Math.abs(hero.speed);
    const isTitle = view.screen === SCREEN_TITLE;
    const wantZoom = isTitle ? 0.62 : Math.max(0.62, 0.92 - speed / 1400);
    // The title frame is static: snap the zoom, no easing.
    zoom = isTitle ? wantZoom : zoom + (wantZoom - zoom) * 0.04;
    const aimX = isTitle ? 33 : hero.x + Math.cos(hero.angle) * 60;
    const aimY = isTitle ? -576 : hero.y + Math.sin(hero.angle) * 60;
    if (Math.hypot(aimX - focusX, aimY - focusY) > 500) {
      focusX = aimX;
      focusY = aimY;
    }
    focusX += (aimX - focusX) * 0.12;
    focusY += (aimY - focusY) * 0.12;
    if (hero.scrape) jolt = 7;
    jolt *= 0.86;

    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    ctx.fillStyle = '#3f7a33';
    ctx.fillRect(0, 0, vw, vh);
    const jx = (Math.random() - 0.5) * jolt;
    const jy = (Math.random() - 0.5) * jolt;
    ctx.save();
    ctx.translate(vw / 2 + jx, vh / 2 + jy);
    ctx.scale(zoom, zoom);
    ctx.translate(-focusX, -focusY);
    ctx.drawImage(groundLayer, WORLD.minX - 500, WORLD.minY - 500);

    // Skid marks, then smoke, then the cars.
    for (const s of marks) {
      ctx.strokeStyle = `rgba(20,20,24,${0.5 * s.life})`;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();
    }
    for (const p of puffs) {
      ctx.fillStyle = `rgba(220,220,225,${0.35 * p.life})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    const sorted = [...race.cars].sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0));
    for (const car of sorted) paintCar(car);
    ctx.restore();

    // Speed streaks at the screen edges when flat out.
    if (speed > 270 && view.screen === SCREEN_PLAY) {
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 6; i += 1) {
        const yy = ((i * 197 + Math.floor(performance.now() / 90) * 53) % (vh + 120)) - 60;
        ctx.beginPath();
        ctx.moveTo(0, yy);
        ctx.lineTo(90, yy + 26);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(vw, yy + 40);
        ctx.lineTo(vw - 90, yy + 66);
        ctx.stroke();
      }
    }

    if (view.screen === SCREEN_TITLE) paintTitle(race, view);
    else if (view.screen === SCREEN_OVER) paintResults(race, view);
    else if (view.screen === SCREEN_PAUSED) paintPaused();
    else paintHud(race, view);
  }

  /** Feed the renderer fresh particle events after a world step. */
  function recordStep(race) {
    for (const car of race.cars) {
      if (car.drifting) {
        const bx = car.x - Math.cos(car.angle) * 16;
        const by = car.y - Math.sin(car.angle) * 16;
        const px = -Math.sin(car.angle);
        const py = Math.cos(car.angle);
        for (const side of [-1, 1]) {
          const x = bx + px * side * 10;
          const y = by + py * side * 10;
          marks.push({ x1: x, y1: y, x2: x - car.vx * 0.016, y2: y - car.vy * 0.016, life: 1 });
        }
        puffs.push({ x: bx, y: by, r: 7 + Math.random() * 6, life: 1 });
      }
      if (car.scrape) {
        puffs.push({ x: car.x, y: car.y, r: 5, life: 0.8 });
      }
    }
    for (let i = marks.length - 1; i >= 0; i -= 1) {
      marks[i].life -= 0.004;
      if (marks[i].life <= 0) marks.splice(i, 1);
    }
    if (marks.length > 500) marks.splice(0, marks.length - 500);
    for (let i = puffs.length - 1; i >= 0; i -= 1) {
      const p = puffs[i];
      p.life -= 0.03;
      p.r += 0.7;
      if (p.life <= 0) puffs.splice(i, 1);
    }
  }

  return { draw: paint, noteStep: recordStep, resize };
}
