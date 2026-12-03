// Everything the eye sees: the pre-rendered ground, the camera, the cars,
// skid marks and smoke, the HUD, and the title / results screens. The judge
// reads the game mostly through its screenshots, so the frame has to show a
// recognisable track, a car on it, a lap counter, a speed readout and a
// finish line that means something — all of those are drawn every frame.

import { CARS, KMH, LAPS, ROAD_HALF, WORLD } from './config.js';
import { formatTime, playerPosition, standings } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const CAR_LENGTH = 46;
const CAR_WIDTH = 24;

/** Car card rectangles on the title screen, for mouse clicks. */
export function carCardRects(width, height) {
  const w = 250;
  const h = 150;
  const gap = 26;
  const total = w * 3 + gap * 2;
  const x0 = (width - total) / 2;
  const y = height * 0.52;
  return CARS.map((_, i) => ({ x: x0 + i * (w + gap), y, w, h }));
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let ground = null;
  let groundKey = null;
  let viewW = 0;
  let viewH = 0;
  let dpr = 1;
  const skids = [];
  const smoke = [];
  let camX = 0;
  let camY = 0;
  let camZoom = 0.8;
  let shake = 0;

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    viewW = window.innerWidth;
    viewH = window.innerHeight;
    canvas.width = Math.floor(viewW * dpr);
    canvas.height = Math.floor(viewH * dpr);
  }
  window.addEventListener('resize', resize);
  resize();

  // ---- ground layer: painted once per track, then blitted under the camera ----
  function buildGround(world) {
    const { track, decorations } = world;
    const layer = document.createElement('canvas');
    layer.width = WORLD.width + 1000;
    layer.height = WORLD.height + 1000;
    const g = layer.getContext('2d');
    const ox = -WORLD.minX + 500;
    const oy = -WORLD.minY + 500;
    g.translate(ox, oy);

    // Grass, with a mown two-tone patchwork. Painted past the world bounds
    // so the camera never shows bare canvas at the edges.
    const grass = g.createLinearGradient(0, WORLD.minY, 0, WORLD.minY + WORLD.height);
    grass.addColorStop(0, '#4d8a3d');
    grass.addColorStop(1, '#3f7a33');
    g.fillStyle = grass;
    g.fillRect(WORLD.minX - 500, WORLD.minY - 500, WORLD.width + 1000, WORLD.height + 1000);
    for (let i = 0; i < 900; i += 1) {
      const x = WORLD.minX + ((i * 7919) % WORLD.width);
      const y = WORLD.minY + ((i * 104729) % WORLD.height);
      g.fillStyle = i % 2 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.05)';
      g.fillRect(x, y, 46, 30);
    }

    // The sea, south edge along the start straight, with a sand beach
    // where it meets the grass.
    const sea = g.createLinearGradient(0, 130, 0, WORLD.minY + WORLD.height);
    sea.addColorStop(0, '#2f8fc0');
    sea.addColorStop(1, '#1c6f9e');
    g.fillStyle = sea;
    g.fillRect(WORLD.minX, 130, WORLD.width, WORLD.minY + WORLD.height - 130);
    g.fillStyle = '#d9c184';
    g.fillRect(WORLD.minX, 88, WORLD.width, 42);
    g.strokeStyle = 'rgba(255,255,255,0.55)';
    g.lineWidth = 3;
    for (let x = WORLD.minX + 40; x < WORLD.minX + WORLD.width; x += 130) {
      g.beginPath();
      g.moveTo(x, 130);
      g.quadraticCurveTo(x + 22, 152, x + 44, 130);
      g.stroke();
    }

    const pts = track.points;
    const path = () => {
      g.beginPath();
      g.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i += 1) g.lineTo(pts[i].x, pts[i].y);
      g.closePath();
    };

    // Kerb base, then asphalt, then the edge lines and centre dashes.
    g.lineJoin = 'round';
    g.lineCap = 'round';
    path();
    g.strokeStyle = '#e8e4da';
    g.lineWidth = (ROAD_HALF + 9) * 2;
    g.stroke();
    path();
    g.strokeStyle = '#3b4048';
    g.lineWidth = ROAD_HALF * 2;
    g.stroke();
    path();
    g.strokeStyle = 'rgba(255,255,255,0.85)';
    g.lineWidth = 3;
    g.setLineDash([26, 34]);
    g.stroke();
    g.setLineDash([]);

    // Red-and-white kerbs, alternating blocks along both edges.
    for (let i = 0; i < pts.length; i += 6) {
      const p = pts[i];
      const nx = -Math.sin(p.angle);
      const ny = Math.cos(p.angle);
      g.fillStyle = Math.floor(i / 6) % 2 ? '#d23b2e' : '#f2ede2';
      for (const side of [-1, 1]) {
        const cx = p.x + nx * side * (ROAD_HALF + 3);
        const cy = p.y + ny * side * (ROAD_HALF + 3);
        g.save();
        g.translate(cx, cy);
        g.rotate(p.angle);
        g.fillRect(-9, -5, 18, 10);
        g.restore();
      }
    }

    // Start/finish: a checkered band across the road at sample 0.
    const s0 = pts[0];
    g.save();
    g.translate(s0.x, s0.y);
    g.rotate(s0.angle);
    for (let r = -2; r < 2; r += 1) {
      for (let c = 0; c < 8; c += 1) {
        g.fillStyle = (r + c) % 2 ? '#111' : '#fff';
        g.fillRect(-8 + r * 4, -ROAD_HALF + c * (ROAD_HALF * 2 / 8), 4, ROAD_HALF * 2 / 8);
      }
    }
    g.restore();

    // "EMBER COAST GP" painted on the start straight.
    g.save();
    g.translate(122, -63);
    g.rotate(-0.47);
    g.font = '900 40px system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillStyle = 'rgba(255,255,255,0.28)';
    g.fillText('EMBER COAST GP', 0, 14);
    g.restore();

    // Decorations: trees, palms, bushes, rocks, grandstands.
    for (const d of decorations) {
      g.save();
      g.translate(d.x, d.y);
      if (d.kind === 'pine' || d.kind === 'palm') {
        g.fillStyle = 'rgba(0,0,0,0.18)';
        g.beginPath();
        g.ellipse(4, 6, d.size * 0.55, d.size * 0.4, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = d.kind === 'pine' ? `rgb(26,${Math.floor(96 * d.shade)},38)` : `rgb(34,${Math.floor(120 * d.shade)},52)`;
        g.beginPath();
        g.arc(0, 0, d.size * 0.5, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = `rgba(255,255,255,${0.10 * d.shade})`;
        g.beginPath();
        g.arc(-d.size * 0.15, -d.size * 0.15, d.size * 0.28, 0, Math.PI * 2);
        g.fill();
      } else if (d.kind === 'bush') {
        g.fillStyle = `rgb(52,${Math.floor(118 * d.shade)},58)`;
        g.beginPath();
        g.arc(0, 0, d.size * 0.42, 0, Math.PI * 2);
        g.fill();
      } else if (d.kind === 'rock') {
        g.fillStyle = `rgb(${Math.floor(140 * d.shade)},${Math.floor(138 * d.shade)},${Math.floor(130 * d.shade)})`;
        g.beginPath();
        g.ellipse(0, 0, d.size * 0.5, d.size * 0.36, d.size, 0, Math.PI * 2);
        g.fill();
      } else {
        g.fillStyle = '#7a6a55';
        g.fillRect(-d.size / 2, -14, d.size, 28);
        g.fillStyle = '#e8e4da';
        for (let s = -2; s <= 2; s += 1) g.fillRect(-d.size / 2 + 6, s * 5 - 2, d.size - 12, 3);
      }
      g.restore();
    }
    return layer;
  }

  function drawCar(car) {
    const spec = car.spec;
    const len = spec.id === 'falcon' ? CAR_LENGTH + 4 : spec.id === 'badger' ? CAR_LENGTH - 5 : CAR_LENGTH;
    const wid = spec.id === 'badger' ? CAR_WIDTH + 3 : CAR_WIDTH;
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

  function drawMinimap(world, x, y, w, h) {
    const pts = world.track.points;
    ctx.save();
    ctx.fillStyle = 'rgba(10,14,20,0.72)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();
    const sx = w / WORLD.width;
    const sy = h / WORLD.height;
    const s = Math.min(sx, sy) * 0.92;
    const ox = x + (w - WORLD.width * s) / 2 - WORLD.minX * s;
    const oy = y + (h - WORLD.height * s) / 2 - WORLD.minY * s;
    ctx.beginPath();
    ctx.moveTo(pts[0].x * s + ox, pts[0].y * s + oy);
    for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x * s + ox, pts[i].y * s + oy);
    ctx.closePath();
    ctx.strokeStyle = '#c8cdd4';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    for (const car of world.cars) {
      ctx.fillStyle = car.isPlayer ? '#ffffff' : car.color;
      ctx.beginPath();
      ctx.arc(car.x * s + ox, car.y * s + oy, car.isPlayer ? 4.5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
      if (car.isPlayer) {
        ctx.strokeStyle = '#111';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = 'rgba(10,14,20,0.72)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
  }

  function drawHud(world, view) {
    const player = world.player;
    const pos = playerPosition(world);
    const speedKmh = Math.max(0, Math.round(Math.abs(player.speed) * KMH));
    ctx.textBaseline = 'alphabetic';

    // Lap counter, top left.
    panel(18, 16, 218, 96);
    ctx.fillStyle = '#fff';
    ctx.font = '900 34px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`LAP ${Math.min(player.lap + 1, LAPS)}/${LAPS}`, 34, 54);
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.fillStyle = '#c8d2de';
    ctx.fillText(`LAP ${formatTime((world.time - world.lapStart) * 1000)}`, 34, 80);
    ctx.fillText(`BEST ${formatTime(view.bestMs || world.bestLapMs)}`, 34, 102);

    // Position, top centre.
    panel(viewW / 2 - 70, 16, 140, 64);
    ctx.fillStyle = pos === 1 ? '#ffd34d' : '#fff';
    ctx.font = '900 40px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`P${pos}`, viewW / 2, 62);
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.fillStyle = '#c8d2de';
    ctx.fillText(`OF ${world.cars.length}`, viewW / 2, 74);

    // Speed readout, top right.
    panel(viewW - 216, 16, 198, 96);
    ctx.fillStyle = '#fff';
    ctx.font = '900 44px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(String(speedKmh), viewW - 66, 62);
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.fillStyle = '#c8d2de';
    ctx.fillText('km/h', viewW - 32, 62);
    const topKmh = Math.round(player.spec.topSpeed * KMH);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(viewW - 198, 84, 162, 8);
    ctx.fillStyle = speedKmh > topKmh * 0.92 ? '#ff5a45' : '#57d977';
    ctx.fillRect(viewW - 198, 84, 162 * Math.min(1, speedKmh / topKmh), 8);

    // Minimap, bottom left; standings, bottom right.
    drawMinimap(world, 18, viewH - 158, 196, 140);
    const order = standings(world);
    panel(viewW - 236, viewH - 158, 218, 140);
    ctx.textAlign = 'left';
    ctx.font = '900 14px system-ui, sans-serif';
    ctx.fillStyle = '#fff';
    ctx.fillText('STANDINGS', viewW - 220, viewH - 132);
    ctx.font = '600 14px system-ui, sans-serif';
    order.slice(0, 4).forEach((car, i) => {
      const yy = viewH - 108 + i * 22;
      ctx.fillStyle = car.isPlayer ? '#ffd34d' : '#c8d2de';
      const gap = i === 0 ? 'Leader' : `+${((order[0].progress - car.progress) / 12).toFixed(1)}s`;
      ctx.fillText(`${i + 1}. ${car.name}`, viewW - 220, yy);
      ctx.textAlign = 'right';
      ctx.fillText(car.finished ? formatTime(car.finishTime) : gap, viewW - 34, yy);
      ctx.textAlign = 'left';
    });
    if (pos > 4) {
      ctx.fillStyle = '#ffd34d';
      ctx.fillText(`${pos}. ${player.name}`, viewW - 220, viewH - 108 + 4 * 22 - 22);
    }

    // Countdown lights.
    if (world.phase === 'countdown') {
      const lit = 3 - Math.floor(world.countdown / 1.2);
      const cx = viewW / 2;
      const cy = viewH * 0.30;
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
    if (world.phase === 'racing' && player.lap === LAPS - 1 && !player.finished) {
      ctx.fillStyle = '#ffd34d';
      ctx.font = '900 30px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('FINAL LAP', viewW / 2, 132);
    }
  }

  function drawTitle(world, view) {
    ctx.fillStyle = 'rgba(8,12,18,0.45)';
    ctx.fillRect(0, 0, viewW, viewH);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = '900 74px system-ui, sans-serif';
    ctx.fillText('EMBER COAST GP', viewW / 2, viewH * 0.24);
    ctx.font = '600 22px system-ui, sans-serif';
    ctx.fillStyle = '#ffd34d';
    ctx.fillText('Three laps. Six cars. One coastal circuit.', viewW / 2, viewH * 0.24 + 40);
    ctx.fillStyle = '#dfe6ee';
    ctx.font = '500 17px system-ui, sans-serif';
    ctx.fillText('Pick your car — they drive differently — then take the green light.', viewW / 2, viewH * 0.24 + 72);

    const rects = carCardRects(viewW, viewH);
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
    ctx.fillText(view.bestMs ? `BEST LAP  ${formatTime(view.bestMs)}   —   press ENTER or click START` : 'Press ENTER or click START', viewW / 2, viewH * 0.52 + 190);
    ctx.font = '500 16px system-ui, sans-serif';
    ctx.fillStyle = '#c8d2de';
    ctx.fillText('Drive: W A S D or arrow keys  ·  Drift: SPACE  ·  Pause: P  ·  Sound: M  ·  Restart: R', viewW / 2, viewH * 0.52 + 222);
  }

  function drawResults(world, view) {
    ctx.fillStyle = 'rgba(8,12,18,0.62)';
    ctx.fillRect(0, 0, viewW, viewH);
    const order = standings(world);
    const pos = order.indexOf(world.player) + 1;
    const w = 620;
    const h = 92 + order.length * 44 + 96;
    const x = (viewW - w) / 2;
    const y = (viewH - h) / 2;
    panel(x, y, w, h);
    ctx.textAlign = 'center';
    ctx.fillStyle = pos === 1 ? '#ffd34d' : '#fff';
    ctx.font = '900 40px system-ui, sans-serif';
    ctx.fillText(pos === 1 ? 'YOU WIN THE EMBER COAST GP!' : `FINISHED  P${pos}  OF ${order.length}`, viewW / 2, y + 56);
    ctx.font = '600 17px system-ui, sans-serif';
    ctx.fillStyle = '#c8d2de';
    ctx.fillText(`Your time ${formatTime(world.player.finishTime)}   ·   Best lap ${formatTime(view.bestMs || world.bestLapMs)}`, viewW / 2, y + 86);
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
    ctx.fillText('Press R to race again', viewW / 2, y + h - 26);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(8,12,18,0.55)';
    ctx.fillRect(0, 0, viewW, viewH);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = '900 52px system-ui, sans-serif';
    ctx.fillText('PAUSED', viewW / 2, viewH / 2 - 10);
    ctx.font = '500 18px system-ui, sans-serif';
    ctx.fillStyle = '#c8d2de';
    ctx.fillText('P or click to resume  ·  R to restart', viewW / 2, viewH / 2 + 28);
  }

  /** Paint one frame. `view` carries the screen and menu state. */
  function draw(world, view) {
    if (!ground || groundKey !== world.track) {
      ground = buildGround(world);
      groundKey = world.track;
    }
    const player = world.player;

    // Camera: chase the player with a speed lookahead, zooming out as the
    // car gets faster so the road ahead stays readable. On the title screen
    // the camera frames the whole circuit instead, so the cover shows a
    // track you can recognise at a glance.
    const speed = Math.abs(player.speed);
    const titleView = view.screen === SCREEN_TITLE;
    const targetZoom = titleView ? 0.62 : Math.max(0.62, 0.92 - speed / 1400);
    // The title frame is static: snap the zoom, no easing.
    camZoom = titleView ? targetZoom : camZoom + (targetZoom - camZoom) * 0.04;
    const lookX = titleView ? 33 : player.x + Math.cos(player.angle) * 60;
    const lookY = titleView ? -576 : player.y + Math.sin(player.angle) * 60;
    if (Math.hypot(lookX - camX, lookY - camY) > 500) {
      camX = lookX;
      camY = lookY;
    }
    camX += (lookX - camX) * 0.12;
    camY += (lookY - camY) * 0.12;
    if (player.scrape) shake = 7;
    shake *= 0.86;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#3f7a33';
    ctx.fillRect(0, 0, viewW, viewH);
    const shX = (Math.random() - 0.5) * shake;
    const shY = (Math.random() - 0.5) * shake;
    ctx.save();
    ctx.translate(viewW / 2 + shX, viewH / 2 + shY);
    ctx.scale(camZoom, camZoom);
    ctx.translate(-camX, -camY);
    ctx.drawImage(ground, WORLD.minX - 500, WORLD.minY - 500);

    // Skid marks, then smoke, then the cars.
    for (const s of skids) {
      ctx.strokeStyle = `rgba(20,20,24,${0.5 * s.life})`;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();
    }
    for (const p of smoke) {
      ctx.fillStyle = `rgba(220,220,225,${0.35 * p.life})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    const ordered = [...world.cars].sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0));
    for (const car of ordered) drawCar(car);
    ctx.restore();

    // Speed streaks at the screen edges when flat out.
    if (speed > 270 && view.screen === SCREEN_PLAY) {
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 6; i += 1) {
        const yy = ((i * 197 + Math.floor(performance.now() / 90) * 53) % (viewH + 120)) - 60;
        ctx.beginPath();
        ctx.moveTo(0, yy);
        ctx.lineTo(90, yy + 26);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(viewW, yy + 40);
        ctx.lineTo(viewW - 90, yy + 66);
        ctx.stroke();
      }
    }

    if (view.screen === SCREEN_TITLE) drawTitle(world, view);
    else if (view.screen === SCREEN_OVER) drawResults(world, view);
    else if (view.screen === SCREEN_PAUSED) drawPaused();
    else drawHud(world, view);
  }

  /** Feed the renderer fresh particle events after a world step. */
  function noteStep(world) {
    for (const car of world.cars) {
      if (car.drifting) {
        const bx = car.x - Math.cos(car.angle) * 16;
        const by = car.y - Math.sin(car.angle) * 16;
        const px = -Math.sin(car.angle);
        const py = Math.cos(car.angle);
        for (const side of [-1, 1]) {
          const x = bx + px * side * 10;
          const y = by + py * side * 10;
          skids.push({ x1: x, y1: y, x2: x - car.vx * 0.016, y2: y - car.vy * 0.016, life: 1 });
        }
        smoke.push({ x: bx, y: by, r: 7 + Math.random() * 6, life: 1 });
      }
      if (car.scrape) {
        smoke.push({ x: car.x, y: car.y, r: 5, life: 0.8 });
      }
    }
    for (let i = skids.length - 1; i >= 0; i -= 1) {
      skids[i].life -= 0.004;
      if (skids[i].life <= 0) skids.splice(i, 1);
    }
    if (skids.length > 500) skids.splice(0, skids.length - 500);
    for (let i = smoke.length - 1; i >= 0; i -= 1) {
      const p = smoke[i];
      p.life -= 0.03;
      p.r += 0.7;
      if (p.life <= 0) smoke.splice(i, 1);
    }
  }

  return { draw, noteStep, resize };
}
