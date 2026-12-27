import './style.css';
import { applyUpgrade, clamp, getUpgradeOptions, type Stats, type UpgradeId } from './game';

type Point = { x: number; y: number };
type Enemy = Point & { radius: number; health: number; speed: number; seed: number };
type Shot = Point & { vx: number; vy: number; radius: number; damage: number; life: number };

const app = document.querySelector<HTMLDivElement>('#app')!;
app.innerHTML = `
  <main class="shell">
    <canvas class="canvas" aria-label="Night Ember game canvas"></canvas>
    <div class="hud">
      <div class="hud-group">
        <div class="hud-pill" id="health">진지 100</div>
        <div class="hud-pill" id="wave">웨이브 1</div>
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
const keys = new Set<string>();
const touchMove: Point = { x: 0, y: 0 };
const player = { x: 0, y: 0, radius: 16 };
const stats: Stats = { damage: 1, fireRate: 1.1, speed: 175, firePower: 1 };
let enemies: Enemy[] = [];
let shots: Shot[] = [];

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
    <section class="panel">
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
}

function update(dt: number) {
  if (!running || paused) return;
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
        if (enemy.health <= 0) score += 1;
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
    }
  }
  enemies = enemies.filter((enemy) => enemy.health > 0);

  if (screenShake > 0) screenShake = Math.max(0, screenShake - 30 * dt);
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
  ctx.fillStyle = '#090f1b';
  ctx.fillRect(-20, -20, width + 40, height + 40);

  ctx.strokeStyle = 'rgba(148,163,184,.08)';
  ctx.lineWidth = 1;
  for (let x = 0; x < width; x += 64) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke();
  }
  for (let y = 0; y < height; y += 64) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke();
  }

  const shrineX = width / 2;
  const shrineY = height / 2;
  const pulse = 1 + Math.sin(performance.now() * 0.004) * 0.08;
  const glow = ctx.createRadialGradient(shrineX, shrineY, 4, shrineX, shrineY, 70 * pulse);
  glow.addColorStop(0, 'rgba(253,224,71,.95)');
  glow.addColorStop(0.25, 'rgba(251,146,60,.7)');
  glow.addColorStop(1, 'rgba(251,146,60,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(shrineX, shrineY, 70 * pulse, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fde68a';
  ctx.beginPath(); ctx.arc(shrineX, shrineY, 18, 0, Math.PI * 2); ctx.fill();

  ctx.fillStyle = '#7dd3fc';
  ctx.beginPath(); ctx.arc(player.x, player.y, player.radius, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#e0f2fe';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(player.x, player.y, player.radius + 4, 0, Math.PI * 2); ctx.stroke();

  for (const enemy of enemies) {
    ctx.fillStyle = '#a855f7';
    ctx.beginPath();
    ctx.arc(enemy.x, enemy.y, enemy.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4c1d95';
    ctx.beginPath();
    ctx.arc(enemy.x - enemy.radius * 0.25, enemy.y - enemy.radius * 0.25, enemy.radius * 0.38, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = '#fef08a';
  for (const shot of shots) {
    ctx.beginPath();
    ctx.arc(shot.x, shot.y, shot.radius, 0, Math.PI * 2);
    ctx.fill();
  }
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
