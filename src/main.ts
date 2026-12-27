import './style.css';
import { applyUpgrade, clamp, getUpgradeOptions, type Stats, type UpgradeId } from './game';

type Point = { x: number; y: number };
type Enemy = Point & { radius: number; health: number; speed: number; seed: number };
type Shot = Point & { vx: number; vy: number; radius: number; damage: number; life: number };
type Particle = Point & { vx: number; vy: number; life: number; size: number; color: string };
type Ruin = Point & { size: number; rotation: number; kind: number };

const app = document.querySelector<HTMLDivElement>('#app')!;
app.innerHTML = `
  <main class="shell">
    <canvas class="canvas" aria-label="Night Ember game canvas"></canvas>
    <div class="hud">
      <div class="hud-group">
        <div class="hud-pill" id="health">진지 100</div>
        <div class="hud-pill" id="wave">웨이브 1</div>
        <div class="hud-pill" id="score">잔불 0</div>
      </div>
      <div class="hud-pill" id="timer">00:30</div>
    </div>
    <div class="joystick" aria-label="터치 이동 조이스틱"></div>
  </main>
`;

const canvas = document.querySelector<HTMLCanvasElement>('canvas')!;
const ctx = canvas.getContext('2d')!;
const healthElement = document.querySelector<HTMLElement>('#health')!;
const waveElement = document.querySelector<HTMLElement>('#wave')!;
const timerElement = document.querySelector<HTMLElement>('#timer')!;
const scoreElement = document.querySelector<HTMLElement>('#score')!;
const joystick = document.querySelector<HTMLElement>('.joystick')!;

let width = 0;
let height = 0;
let dpr = 1;
let lastTime = performance.now();
let running = false;
let paused = false;
let wave = 1;
let waveTime = 30;
let shrineHealth = 100;
let score = 0;
let spawnClock = 0;
let shotClock = 0;
let screenShake = 0;
let saveClock = 0;
let ambientTime = 0;
const keys = new Set<string>();
const touchMove: Point = { x: 0, y: 0 };
const player = { x: 0, y: 0, radius: 16 };
const stats: Stats = { damage: 1, fireRate: 1.1, speed: 175, firePower: 1 };
let enemies: Enemy[] = [];
let shots: Shot[] = [];
let particles: Particle[] = [];
const ruins: Ruin[] = [];

for (let i = 0; i < 38; i++) {
  ruins.push({
    x: 0,
    y: 0,
    size: 16 + Math.random() * 38,
    rotation: Math.random() * Math.PI,
    kind: Math.floor(Math.random() * 3),
  });
}

function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  width = window.innerWidth;
  height = window.innerHeight;
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (!player.x) {
    player.x = width / 2;
    player.y = height * 0.72;
  }
  generateRuinPositions();
}

function generateRuinPositions() {
  for (let i = 0; i < ruins.length; i++) {
    const column = i % 7;
    const row = Math.floor(i / 7);
    ruins[i].x = ((column + 0.5) / 7) * width + Math.sin(i * 7.4) * 26;
    ruins[i].y = ((row + 0.5) / 6) * height + Math.cos(i * 4.1) * 20;
  }
}

function showOverlay(html: string) {
  const old = document.querySelector('.overlay');
  old?.remove();
  const overlay = document.createElement('div');
  overlay.className = 'overlay';
  overlay.innerHTML = html;
  document.querySelector('.shell')!.append(overlay);
  return overlay;
}

function showTitle() {
  const saved = localStorage.getItem('night-ember-save');
  const overlay = showOverlay(`
    <section class="panel title-panel">
      <img class="title-emblem" src="./night-ember-emblem.svg" alt="불빛의 심장 휘장">
      <h1>불빛의 심장</h1>
      <p>어둠이 몰려옵니다. 중앙의 불꽃을 지키며 가능한 한 오래 버티세요.</p>
      <p>WASD 또는 방향키로 이동합니다. 공격은 가장 가까운 적을 자동으로 조준합니다.</p>
      <div class="main-actions">
        <button id="start">새 불꽃 시작</button>
        ${saved ? '<button id="continue">이어하기</button>' : ''}
      </div>
    </section>
  `);
  overlay.querySelector('#start')?.addEventListener('click', () => startGame(false));
  overlay.querySelector('#continue')?.addEventListener('click', () => startGame(true));
}

function startGame(loadSave: boolean) {
  if (loadSave) {
    try {
      const save = JSON.parse(localStorage.getItem('night-ember-save') || '{}');
      wave = Math.max(1, Number(save.wave) || 1);
      score = Number(save.score) || 0;
      shrineHealth = Number(save.shrineHealth) || 100;
    } catch {
      wave = 1;
      score = 0;
      shrineHealth = 100;
    }
  } else {
    wave = 1;
    score = 0;
    shrineHealth = 100;
    Object.assign(stats, { damage: 1, fireRate: 1.1, speed: 175, firePower: 1 });
  }
  waveTime = 30;
  enemies = [];
  shots = [];
  player.x = width / 2;
  player.y = height * 0.72;
  document.querySelector('.overlay')?.remove();
  running = true;
  paused = false;
  updateHud();
}

function saveGame() {
  localStorage.setItem('night-ember-save', JSON.stringify({ wave, score, shrineHealth }));
}

function spawnEnemy() {
  const margin = 60;
  const side = Math.floor(Math.random() * 4);
  let x = 0;
  let y = 0;
  if (side === 0) { x = Math.random() * width; y = -margin; }
  if (side === 1) { x = width + margin; y = Math.random() * height; }
  if (side === 2) { x = Math.random() * width; y = height + margin; }
  if (side === 3) { x = -margin; y = Math.random() * height; }
  const health = 18 + wave * 5 + Math.floor(Math.random() * 8);
  enemies.push({ x, y, radius: 11 + Math.random() * 5, health, speed: 38 + wave * 3 + Math.random() * 24, seed: Math.random() * 6.28 });
}

function burst(x: number, y: number, color: string, amount: number, speed = 80) {
  for (let i = 0; i < amount; i++) {
    const angle = Math.random() * Math.PI * 2;
    const velocity = speed * (0.35 + Math.random() * 0.65);
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * velocity,
      vy: Math.sin(angle) * velocity,
      life: 0.35 + Math.random() * 0.55,
      size: 1.5 + Math.random() * 3.5,
      color,
    });
  }
}

function shoot() {
  let target: Enemy | undefined;
  let bestDistance = Infinity;
  for (const enemy of enemies) {
    const dx = enemy.x - player.x;
    const dy = enemy.y - player.y;
    const distance = dx * dx + dy * dy;
    if (distance < bestDistance) {
      bestDistance = distance;
      target = enemy;
    }
  }
  if (!target) return;
  const dx = target.x - player.x;
  const dy = target.y - player.y;
  const length = Math.hypot(dx, dy) || 1;
  shots.push({
    x: player.x,
    y: player.y,
    vx: dx / length * 330,
    vy: dy / length * 330,
    radius: 4 + stats.firePower * 2,
    damage: stats.damage * 10,
    life: 1.8,
  });
}

function showUpgrade() {
  paused = true;
  const options = getUpgradeOptions(wave);
  const overlay = showOverlay(`
    <section class="panel">
      <h2>불꽃을 강화하세요</h2>
      <p>웨이브 ${wave}의 흔적이 남았습니다.</p>
      <div class="cards">
        ${options.map((option) => `
          <button class="upgrade-card" data-upgrade="${option.id}">
            <strong>${option.name}</strong>
            <span>${option.description}</span>
          </button>
        `).join('')}
      </div>
    </section>
  `);
  for (const button of overlay.querySelectorAll<HTMLButtonElement>('[data-upgrade]')) {
    button.addEventListener('click', () => {
      Object.assign(stats, applyUpgrade(stats, button.dataset.upgrade as UpgradeId));
      wave += 1;
      waveTime = Math.max(18, 32 - wave);
      enemies = [];
      shots = [];
      overlay.remove();
      paused = false;
      saveGame();
      updateHud();
    });
  }
}

function endGame() {
  running = false;
  saveGame();
  showOverlay(`
    <section class="panel">
      <h2>불꽃이 잠들었습니다</h2>
      <p>${wave}웨이브까지 버텼고, ${score}개의 잔불을 얻었습니다.</p>
      <div class="main-actions">
        <button id="retry">다시 도전</button>
        <button id="menu">처음으로</button>
      </div>
    </section>
  `);
  document.querySelector('#retry')?.addEventListener('click', () => startGame(false));
  document.querySelector('#menu')?.addEventListener('click', showTitle);
}

function updateHud() {
  healthElement.textContent = `진지 ${Math.ceil(shrineHealth)}`;
  waveElement.textContent = `웨이브 ${wave}`;
  timerElement.textContent = `00:${Math.ceil(waveTime).toString().padStart(2, '0')}`;
  scoreElement.textContent = `잔불 ${score}`;
}

function update(dt: number) {
  if (!running || paused) return;
  ambientTime += dt;
  waveTime -= dt;
  spawnClock -= dt;
  shotClock -= dt;
  saveClock -= dt;

  let dx = 0;
  let dy = 0;
  if (keys.has('w') || keys.has('arrowup')) dy -= 1;
  if (keys.has('s') || keys.has('arrowdown')) dy += 1;
  if (keys.has('a') || keys.has('arrowleft')) dx -= 1;
  if (keys.has('d') || keys.has('arrowright')) dx += 1;
  dx += touchMove.x;
  dy += touchMove.y;
  const length = Math.hypot(dx, dy);
  if (length > 0) {
    player.x = clamp(player.x + dx / length * stats.speed * dt, 20, width - 20);
    player.y = clamp(player.y + dy / length * stats.speed * dt, 20, height - 20);
  }

  if (shotClock <= 0) {
    shoot();
    shotClock = stats.fireRate;
  }

  if (spawnClock <= 0) {
    spawnEnemy();
    spawnClock = Math.max(0.16, 0.72 - wave * 0.035);
  }

  for (const shot of shots) {
    shot.x += shot.vx * dt;
    shot.y += shot.vy * dt;
    shot.life -= dt;
  }
  shots = shots.filter((shot) => shot.life > 0 && shot.x > -40 && shot.x < width + 40 && shot.y > -40 && shot.y < height + 40);

  const shrineX = width / 2;
  const shrineY = height / 2;
  for (const enemy of enemies) {
    const targetX = enemy.health > 0 ? shrineX : shrineX;
    const targetY = enemy.health > 0 ? shrineY : shrineY;
    const ex = targetX - enemy.x;
    const ey = targetY - enemy.y;
    const distance = Math.hypot(ex, ey) || 1;
    enemy.x += ex / distance * enemy.speed * dt;
    enemy.y += ey / distance * enemy.speed * dt;
  }

  for (const shot of shots) {
    for (const enemy of enemies) {
      if (enemy.health <= 0) continue;
      const dxShot = enemy.x - shot.x;
      const dyShot = enemy.y - shot.y;
      if (Math.hypot(dxShot, dyShot) < enemy.radius + shot.radius) {
        enemy.health -= shot.damage;
        shot.life = 0;
        burst(shot.x, shot.y, '#fde68a', 5, 55);
        if (enemy.health <= 0) {
          score += 1;
          burst(enemy.x, enemy.y, '#c084fc', 12, 95);
        }
      }
    }
  }
  enemies = enemies.filter((enemy) => enemy.health > 0);

  for (const enemy of enemies) {
    const dxShrine = shrineX - enemy.x;
    const dyShrine = shrineY - enemy.y;
    if (Math.hypot(dxShrine, dyShrine) < 58 + enemy.radius) {
      shrineHealth -= enemy.radius * 0.75 * dt;
      enemy.health = 0;
      screenShake = 8;
      burst(enemy.x, enemy.y, '#fb7185', 18, 120);
    }
  }
  enemies = enemies.filter((enemy) => enemy.health > 0);

  if (screenShake > 0) screenShake = Math.max(0, screenShake - 30 * dt);
  for (const particle of particles) {
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vx *= 1 - dt * 1.8;
    particle.vy *= 1 - dt * 1.8;
    particle.life -= dt;
  }
  particles = particles.filter((particle) => particle.life > 0);
  if (shrineHealth <= 0) {
    shrineHealth = 0;
    endGame();
  } else if (waveTime <= 0) {
    showUpgrade();
  }
  updateHud();
  if (saveClock <= 0) {
    saveGame();
    saveClock = 2;
  }
}

function draw() {
  ctx.save();
  if (screenShake > 0) ctx.translate((Math.random() - 0.5) * screenShake, (Math.random() - 0.5) * screenShake);
  const floor = ctx.createRadialGradient(width * 0.5, height * 0.5, 40, width * 0.5, height * 0.5, Math.max(width, height) * 0.72);
  floor.addColorStop(0, '#1b2a42');
  floor.addColorStop(0.42, '#111827');
  floor.addColorStop(1, '#070b14');
  ctx.fillStyle = floor;
  ctx.fillRect(-20, -20, width + 40, height + 40);

  ctx.strokeStyle = 'rgba(148,163,184,.055)';
  ctx.lineWidth = 1;
  for (let x = 0; x < width; x += 72) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke();
  }
  for (let y = 0; y < height; y += 72) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke();
  }

  for (const ruin of ruins) {
    const centerDistance = Math.hypot(ruin.x - width / 2, ruin.y - height / 2);
    if (centerDistance < 130) continue;
    ctx.save();
    ctx.translate(ruin.x, ruin.y);
    ctx.rotate(ruin.rotation);
    ctx.globalAlpha = 0.48;
    ctx.fillStyle = '#26344b';
    ctx.strokeStyle = '#52627a';
    ctx.lineWidth = 2;
    if (ruin.kind === 0) {
      ctx.beginPath();
      ctx.moveTo(-ruin.size * 0.7, ruin.size * 0.35);
      ctx.lineTo(-ruin.size * 0.45, -ruin.size * 0.45);
      ctx.lineTo(ruin.size * 0.1, -ruin.size * 0.7);
      ctx.lineTo(ruin.size * 0.68, -ruin.size * 0.18);
      ctx.lineTo(ruin.size * 0.48, ruin.size * 0.55);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (ruin.kind === 1) {
      ctx.fillRect(-ruin.size * 0.45, -ruin.size * 0.22, ruin.size * 0.9, ruin.size * 0.44);
      ctx.strokeRect(-ruin.size * 0.45, -ruin.size * 0.22, ruin.size * 0.9, ruin.size * 0.44);
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, ruin.size * 0.32, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  const shrineX = width / 2;
  const shrineY = height / 2;
  const pulse = 1 + Math.sin(ambientTime * 3.2) * 0.08;

  ctx.save();
  ctx.translate(shrineX, shrineY);
  ctx.strokeStyle = 'rgba(251,191,36,.38)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 66 + Math.sin(ambientTime * 2) * 4, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(148,163,184,.3)';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.arc(0, 0, 49, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  const glow = ctx.createRadialGradient(shrineX, shrineY, 4, shrineX, shrineY, 92 * pulse);
  glow.addColorStop(0, 'rgba(255,248,180,.98)');
  glow.addColorStop(0.13, 'rgba(253,224,71,.95)');
  glow.addColorStop(0.38, 'rgba(251,146,60,.72)');
  glow.addColorStop(0.75, 'rgba(194,65,12,.18)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(shrineX, shrineY, 70 * pulse, 0, Math.PI * 2); ctx.fill();

  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.moveTo(shrineX - 38, shrineY + 22);
  ctx.lineTo(shrineX - 27, shrineY - 15);
  ctx.lineTo(shrineX + 27, shrineY - 15);
  ctx.lineTo(shrineX + 38, shrineY + 22);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = '#fde68a';
  ctx.beginPath();
  ctx.moveTo(shrineX, shrineY - 42);
  ctx.bezierCurveTo(shrineX + 32, shrineY - 20, shrineX + 18, shrineY + 17, shrineX, shrineY + 20);
  ctx.bezierCurveTo(shrineX - 18, shrineY + 17, shrineX - 32, shrineY - 20, shrineX, shrineY - 42);
  ctx.fill();
  ctx.fillStyle = '#fff7c2';
  ctx.beginPath();
  ctx.moveTo(shrineX, shrineY - 27);
  ctx.bezierCurveTo(shrineX + 14, shrineY - 11, shrineX + 7, shrineY + 10, shrineX, shrineY + 12);
  ctx.bezierCurveTo(shrineX - 7, shrineY + 10, shrineX - 14, shrineY - 11, shrineX, shrineY - 27);
  ctx.fill();

  ctx.save();
  ctx.translate(player.x, player.y);
  const movementAngle = Math.atan2(
    (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0) + touchMove.y,
    (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0) + touchMove.x,
  );
  ctx.rotate(Number.isFinite(movementAngle) ? movementAngle : 0);
  ctx.fillStyle = 'rgba(56,189,248,.2)';
  ctx.beginPath();
  ctx.arc(0, 0, 24 + Math.sin(ambientTime * 5) * 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#18324a';
  ctx.beginPath();
  ctx.moveTo(-13, 14);
  ctx.lineTo(-20, 31);
  ctx.lineTo(20, 31);
  ctx.lineTo(13, 14);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#dbeafe';
  ctx.beginPath();
  ctx.arc(0, -5, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7dd3fc';
  ctx.beginPath();
  ctx.moveTo(-14, 0);
  ctx.quadraticCurveTo(0, 10, 14, 0);
  ctx.lineTo(11, 20);
  ctx.quadraticCurveTo(0, 26, -11, 20);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#38bdf8';
  ctx.beginPath();
  ctx.arc(0, -13, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#bae6fd';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(8, 3);
  ctx.lineTo(28, -3);
  ctx.stroke();
  ctx.restore();

  for (const enemy of enemies) {
    ctx.save();
    ctx.translate(enemy.x, enemy.y);
    const wobble = Math.sin(ambientTime * 4 + enemy.seed) * 3;
    ctx.fillStyle = 'rgba(3,7,18,.42)';
    ctx.beginPath();
    ctx.ellipse(0, enemy.radius * 0.82, enemy.radius * 0.9, enemy.radius * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#7c3aed';
    ctx.lineWidth = Math.max(2, enemy.radius * 0.16);
    ctx.lineCap = 'round';
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(i * enemy.radius * 0.28, enemy.radius * 0.2);
      ctx.quadraticCurveTo(i * enemy.radius * 0.48 + wobble, enemy.radius * 0.8, i * enemy.radius * 0.32, enemy.radius * 1.35);
      ctx.stroke();
    }
    ctx.fillStyle = '#4c1d95';
    ctx.beginPath();
    ctx.moveTo(-enemy.radius * 0.9, enemy.radius * 0.45);
    ctx.quadraticCurveTo(-enemy.radius, -enemy.radius * 0.45, 0, -enemy.radius);
    ctx.quadraticCurveTo(enemy.radius, -enemy.radius * 0.45, enemy.radius * 0.9, enemy.radius * 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#c084fc';
    ctx.beginPath();
    ctx.arc(-enemy.radius * 0.28, -enemy.radius * 0.28, enemy.radius * 0.1, 0, Math.PI * 2);
    ctx.arc(enemy.radius * 0.28, -enemy.radius * 0.28, enemy.radius * 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ede9fe';
    ctx.beginPath();
    ctx.arc(-enemy.radius * 0.28, -enemy.radius * 0.28, 1.5, 0, Math.PI * 2);
    ctx.arc(enemy.radius * 0.28, -enemy.radius * 0.28, 1.5, 0, Math.PI * 2);
    ctx.fill();
    if (enemy.health < 18 + wave * 5) {
      const maxHealth = 18 + wave * 5 + 7;
      ctx.fillStyle = 'rgba(2,6,23,.78)';
      ctx.fillRect(-enemy.radius, enemy.radius * 1.05, enemy.radius * 2, 4);
      ctx.fillStyle = '#fb7185';
      ctx.fillRect(-enemy.radius, enemy.radius * 1.05, enemy.radius * 2 * clamp(enemy.health / maxHealth, 0, 1), 4);
    }
    ctx.restore();
  }

  for (const shot of shots) {
    const length = Math.hypot(shot.vx, shot.vy) || 1;
    ctx.strokeStyle = 'rgba(254,240,138,.35)';
    ctx.lineWidth = shot.radius;
    ctx.beginPath();
    ctx.moveTo(shot.x - shot.vx / length * 18, shot.y - shot.vy / length * 18);
    ctx.lineTo(shot.x, shot.y);
    ctx.stroke();
    ctx.shadowBlur = 14;
    ctx.shadowColor = '#fde047';
    ctx.fillStyle = '#fff7b2';
    ctx.beginPath();
    ctx.arc(shot.x, shot.y, shot.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  for (const particle of particles) {
    ctx.globalAlpha = clamp(particle.life * 1.5, 0, 1);
    ctx.fillStyle = particle.color;
    ctx.beginPath();
    ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  ctx.fillStyle = 'rgba(2,6,23,.28)';
  ctx.fillRect(0, 0, width, 18);
  ctx.restore();
}

function frame(time: number) {
  const dt = Math.min((time - lastTime) / 1000, 0.033);
  lastTime = time;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}

window.addEventListener('resize', resize);
window.addEventListener('keydown', (event) => {
  keys.add(event.key.toLowerCase());
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(event.key.toLowerCase())) event.preventDefault();
});
window.addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));
window.addEventListener('blur', () => keys.clear());

joystick.addEventListener('pointerdown', (event) => {
  joystick.setPointerCapture(event.pointerId);
  updateTouch(event);
});
joystick.addEventListener('pointermove', (event) => {
  if (joystick.hasPointerCapture(event.pointerId)) updateTouch(event);
});
joystick.addEventListener('pointerup', () => {
  touchMove.x = 0;
  touchMove.y = 0;
});

function updateTouch(event: PointerEvent) {
  const rect = joystick.getBoundingClientRect();
  touchMove.x = clamp((event.clientX - (rect.left + rect.width / 2)) / 40, -1, 1);
  touchMove.y = clamp((event.clientY - (rect.top + rect.height / 2)) / 40, -1, 1);
}

resize();
showTitle();
requestAnimationFrame(frame);
