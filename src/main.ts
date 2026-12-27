import './style.css';
import { applyUpgrade, clamp, getBasicShotCooldown, getUpgradeOptions, MAX_SKILL_LEVEL, WAVE_DURATION, type Stats, type StatUpgradeLevels, type UpgradeId, type WeaponId, type WeaponLevels } from './game';

type Point = { x: number; y: number };
type Enemy = Point & { radius: number; health: number; speed: number; seed: number };
type Shot = Point & { vx: number; vy: number; radius: number; damage: number; life: number; kind: 'ember' | 'bomb' | 'blackhole'; targetX: number; targetY: number };
type Particle = Point & { vx: number; vy: number; life: number; size: number; color: string };
type Ruin = Point & { size: number; rotation: number; kind: number };
type BlackHole = Point & { radius: number; life: number; tickClock: number; damage: number };
type CombatEffect =
  | { kind: 'lightning'; points: Point[]; life: number; maxLife: number }
  | { kind: 'laser'; from: Point; to: Point; life: number; maxLife: number }
  | { kind: 'explosion'; x: number; y: number; radius: number; life: number; maxLife: number }
  | { kind: 'wave'; from: Point; angle: number; range: number; halfAngle: number; life: number; maxLife: number };

const STARTER_WEAPONS: Array<{ id: WeaponId; name: string; description: string }> = [
  { id: 'ember', name: '불씨 탄환', description: '빠른 자동 조준 단일 공격' },
  { id: 'lightning', name: '연쇄 번개', description: '적을 타고 번지는 공격' },
  { id: 'laser', name: '관통 레이저', description: '일직선의 적을 꿰뚫는 광선' },
  { id: 'explosion', name: '잿불 폭탄', description: '주변 적에게 폭발 피해' },
  { id: 'blackhole', name: '심연의 소용돌이', description: '명중 위치에 지속 피해 장판 생성' },
  { id: 'wave', name: '파동술', description: '전방의 넓은 범위를 한 번에 공격' },
];

const TECH_TREE: Array<{ name: string; stages: string[] }> = [
  { name: '불씨 탄환', stages: ['자동 조준 탄환 해금', '탄환 피해 +15%', '탄환 피해 +15%', '탄환 피해 +15%', '탄환 피해 +15%'] },
  { name: '연쇄 번개', stages: ['번개 공격 해금 · 최대 3명 타격', '피해 +22% · 연쇄 +1명', '피해 +22% · 연쇄 +1명', '피해 +22% · 연쇄 +1명', '피해 +22% · 연쇄 +1명'] },
  { name: '관통 레이저', stages: ['관통 광선 해금', '피해 +25% · 사거리 +45.5px', '피해 +25% · 사거리 +45.5px', '피해 +25% · 사거리 +45.5px', '피해 +25% · 사거리 +45.5px'] },
  { name: '잿불 폭탄', stages: ['광역 폭발 해금', '피해 +24% · 반경 +7px', '피해 +24% · 반경 +7px', '피해 +24% · 반경 +7px', '피해 +24% · 반경 +7px'] },
  { name: '심연의 소용돌이', stages: ['명중 지점에 2초 블랙홀 생성', '지속 피해 +22% · 반경 +8.4px · 간격 -0.12초', '지속 피해 +22% · 반경 +8.4px · 간격 -0.12초', '지속 피해 +22% · 반경 +8.4px · 간격 -0.12초', '지속 피해 +22% · 반경 +8.4px · 간격 -0.12초'] },
  { name: '파동술', stages: ['전방 넓은 범위 공격 해금', '피해 +20% · 사거리 +42px · 반각 +5° · 간격 -0.22초', '피해 +20% · 사거리 +42px · 반각 +5° · 간격 -0.22초', '피해 +20% · 사거리 +42px · 반각 +5° · 간격 -0.22초', '피해 +20% · 사거리 +42px · 반각 +5° · 간격 -0.22초'] },
  { name: '달궈진 불꽃', stages: ['공격 피해 ×1.25', '공격 피해 ×1.25', '공격 피해 ×1.25', '공격 피해 ×1.25', '공격 피해 ×1.25'] },
  { name: '빠른 손짓', stages: ['공격 간격 ×0.82', '공격 간격 ×0.82', '공격 간격 ×0.82', '공격 간격 ×0.82', '공격 간격 ×0.82'] },
  { name: '바람의 자취', stages: ['이동 속도 +18', '이동 속도 +18', '이동 속도 +18', '이동 속도 +18', '이동 속도 +18'] },
  { name: '확산 불씨', stages: ['발사체 크기 강화', '발사체 크기 강화', '발사체 크기 강화', '발사체 크기 강화', '발사체 크기 강화'] },
  { name: '폭풍의 도약', stages: ['번개 연쇄 타격 +1명', '번개 연쇄 타격 +1명', '번개 연쇄 타격 +1명', '번개 연쇄 타격 +1명', '번개 연쇄 타격 +1명'] },
  { name: '불씨 확산', stages: ['폭발 반경 +10.5', '폭발 반경 +10.5', '폭발 반경 +10.5', '폭발 반경 +10.5', '폭발 반경 +10.5'] },
];

const WORLD_SCALE = 0.7;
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
    <div class="weapon-hud" id="weapons">기본 무기 · 불씨 탄환</div>
    <aside class="skill-panel" aria-label="보유 기술">
      <strong>보유 기술</strong>
      <ul id="skill-list"></ul>
    </aside>
    <div class="joystick" aria-label="터치 이동 조이스틱"></div>
  </main>
`;

const canvas = document.querySelector<HTMLCanvasElement>('canvas')!;
const ctx = canvas.getContext('2d')!;
const healthElement = document.querySelector<HTMLElement>('#health')!;
const waveElement = document.querySelector<HTMLElement>('#wave')!;
const timerElement = document.querySelector<HTMLElement>('#timer')!;
const scoreElement = document.querySelector<HTMLElement>('#score')!;
const weaponsElement = document.querySelector<HTMLElement>('#weapons')!;
const skillListElement = document.querySelector<HTMLUListElement>('#skill-list')!;
const joystick = document.querySelector<HTMLElement>('.joystick')!;

let width = 0;
let height = 0;
let dpr = 1;
let lastTime = performance.now();
let running = false;
let paused = false;
let wave = 1;
let waveTime = WAVE_DURATION;
let shrineHealth = 100;
let score = 0;
let spawnClock = 0;
let shotClock = 0;
let lightningClock = 0;
let laserClock = 0;
let explosionClock = 0;
let blackholeClock = 0;
let waveClock = 0;
let screenShake = 0;
let saveClock = 0;
let ambientTime = 0;
const keys = new Set<string>();
const touchMove: Point = { x: 0, y: 0 };
const player = { x: 0, y: 0, radius: 16 * WORLD_SCALE };
const stats: Stats = { damage: 1, fireRate: 1.1, speed: 175, firePower: 1 };
const statUpgradeLevels: StatUpgradeLevels = { damage: 0, fireRate: 0, speed: 0, firePower: 0 };
const weaponLevels: WeaponLevels = { ember: 0, lightning: 0, laser: 0, explosion: 0, blackhole: 0, wave: 0 };
let chainLevel = 0;
let blastRadiusLevel = 0;
let lastSkillMarkup = '';
let selectedStartingWeapon: WeaponId = 'ember';
let enemies: Enemy[] = [];
let shots: Shot[] = [];
let particles: Particle[] = [];
let effects: CombatEffect[] = [];
let blackholes: BlackHole[] = [];
const ruins: Ruin[] = [];

for (let i = 0; i < 38; i++) {
  ruins.push({
    x: 0,
    y: 0,
    size: (16 + Math.random() * 38) * WORLD_SCALE,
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
    ruins[i].x = ((column + 0.5) / 7) * width + Math.sin(i * 7.4) * 18;
    ruins[i].y = ((row + 0.5) / 6) * height + Math.cos(i * 4.1) * 14;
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
      <p class="title-intro">몰려오는 괴물을 처치하고 중앙의 불꽃을 지키세요.</p>
      <section class="starter-picker" aria-labelledby="starter-title">
        <h2 id="starter-title">시작 무기 선택</h2>
        <div class="starter-grid">
          ${STARTER_WEAPONS.map((weapon) => `
            <button class="starter-button${selectedStartingWeapon === weapon.id ? ' selected' : ''}" data-starter="${weapon.id}" aria-pressed="${selectedStartingWeapon === weapon.id}">
              <strong>${weapon.name}</strong>
              <span>${weapon.description}</span>
            </button>
          `).join('')}
        </div>
      </section>
      <div class="main-actions">
        <button id="start">이 무기로 시작</button>
        ${saved ? '<button id="continue">이어하기</button>' : ''}
        <button id="tech-tree">기술 단계도</button>
      </div>
      <section class="guide" aria-labelledby="guide-title">
        <h2 id="guide-title">처음이라면</h2>
        <div class="guide-grid">
          <div class="guide-item">
            <strong>이동</strong>
            <span>PC는 WASD·방향키, 모바일은 화면 왼쪽 조이스틱으로 움직입니다.</span>
          </div>
          <div class="guide-item">
            <strong>자동 전투</strong>
            <span>선택한 시작 무기가 자동 공격합니다. 적을 처치하면 잔불이 늘어납니다.</span>
          </div>
          <div class="guide-item">
            <strong>웨이브 강화</strong>
            <span>10초 웨이브를 버티면 3가지 강화 중 하나를 고릅니다. 번개·레이저·폭탄·블랙홀·파동을 해금할 수 있습니다.</span>
          </div>
          <div class="guide-item ember-note">
            <strong>잔불이란?</strong>
            <span>현재는 처치 수를 나타내는 기록입니다. 상점이나 강화 구매에는 아직 사용할 수 없습니다.</span>
          </div>
        </div>
      </section>
    </section>
  `);
  for (const button of overlay.querySelectorAll<HTMLButtonElement>('[data-starter]')) {
    button.addEventListener('click', () => {
      const weapon = button.dataset.starter as WeaponId;
      selectedStartingWeapon = weapon;
      for (const option of overlay.querySelectorAll<HTMLButtonElement>('[data-starter]')) {
        const selected = option === button;
        option.classList.toggle('selected', selected);
        option.setAttribute('aria-pressed', String(selected));
      }
    });
  }
  overlay.querySelector('#start')?.addEventListener('click', () => startGame(false, selectedStartingWeapon));
  overlay.querySelector('#continue')?.addEventListener('click', () => startGame(true));
  overlay.querySelector('#tech-tree')?.addEventListener('click', showTechnologyMap);
}

function showTechnologyMap() {
  const overlay = showOverlay(`
    <section class="panel technology-panel">
      <h2>기술 단계도</h2>
      <p>각 기술은 최대 Lv.${MAX_SKILL_LEVEL}까지 강화할 수 있습니다. 시작 무기는 선택한 기술 Lv.1로 출발합니다.</p>
      <div class="technology-grid">
        ${TECH_TREE.map((technology) => `
          <article class="technology-card">
            <h3>${technology.name}</h3>
            <ol>
              ${technology.stages.map((stage, index) => `<li><b>Lv.${index + 1}</b><span>${stage}</span></li>`).join('')}
            </ol>
          </article>
        `).join('')}
      </div>
      <div class="main-actions"><button id="back-to-title">돌아가기</button></div>
    </section>
  `);
  overlay.querySelector('#back-to-title')?.addEventListener('click', showTitle);
}

function startGame(loadSave: boolean, startingWeapon = selectedStartingWeapon) {
  Object.assign(stats, { damage: 1, fireRate: 1.1, speed: 175, firePower: 1 });
  Object.assign(statUpgradeLevels, { damage: 0, fireRate: 0, speed: 0, firePower: 0 });
  Object.assign(weaponLevels, { ember: 0, lightning: 0, laser: 0, explosion: 0, blackhole: 0, wave: 0 });
  chainLevel = 0;
  blastRadiusLevel = 0;
  if (loadSave) {
    try {
      const save = JSON.parse(localStorage.getItem('night-ember-save') || '{}');
      wave = Math.max(1, Number(save.wave) || 1);
      score = Number(save.score) || 0;
      shrineHealth = Number(save.shrineHealth) || 100;
      const savedWeapon = STARTER_WEAPONS.find((weapon) => weapon.id === save.startingWeapon);
      selectedStartingWeapon = savedWeapon?.id ?? 'ember';
      if (save.stats && typeof save.stats === 'object') {
        for (const key of ['damage', 'fireRate', 'speed', 'firePower'] as const) {
          if (Number.isFinite(save.stats[key]) && save.stats[key] > 0) stats[key] = save.stats[key];
        }
        if (save.statUpgradeLevels && typeof save.statUpgradeLevels === 'object') {
          for (const key of ['damage', 'fireRate', 'speed', 'firePower'] as const) {
            if (Number.isFinite(save.statUpgradeLevels[key])) statUpgradeLevels[key] = Math.max(0, save.statUpgradeLevels[key]);
          }
        }
      }
      if (save.weaponLevels && typeof save.weaponLevels === 'object') {
        for (const key of ['ember', 'lightning', 'laser', 'explosion', 'blackhole', 'wave'] as const) {
          if (Number.isFinite(save.weaponLevels[key])) weaponLevels[key] = Math.max(0, save.weaponLevels[key]);
        }
        if (!Number.isFinite(save.weaponLevels.ember)) weaponLevels.ember = 1;
      } else {
        weaponLevels.ember = 1;
      }
      chainLevel = Number.isFinite(save.chainLevel) ? Math.max(0, save.chainLevel) : 0;
      blastRadiusLevel = Number.isFinite(save.blastRadiusLevel) ? Math.max(0, save.blastRadiusLevel) : 0;
    } catch {
      wave = 1;
      score = 0;
      shrineHealth = 100;
    }
  } else {
    wave = 1;
    score = 0;
    shrineHealth = 100;
    selectedStartingWeapon = startingWeapon;
    weaponLevels[selectedStartingWeapon] = 1;
  }
  waveTime = WAVE_DURATION;
  enemies = [];
  shots = [];
  particles = [];
  effects = [];
  blackholes = [];
  shotClock = lightningClock = laserClock = explosionClock = blackholeClock = waveClock = 0;
  player.x = width / 2;
  player.y = height * 0.72;
  document.querySelector('.overlay')?.remove();
  running = true;
  paused = false;
  updateHud();
}

function saveGame() {
  localStorage.setItem('night-ember-save', JSON.stringify({
    wave,
    score,
    shrineHealth,
    startingWeapon: selectedStartingWeapon,
    stats,
    statUpgradeLevels,
    weaponLevels,
    chainLevel,
    blastRadiusLevel,
  }));
}

function spawnEnemy() {
  const margin = 42;
  const side = Math.floor(Math.random() * 4);
  let x = 0;
  let y = 0;
  if (side === 0) { x = Math.random() * width; y = -margin; }
  if (side === 1) { x = width + margin; y = Math.random() * height; }
  if (side === 2) { x = Math.random() * width; y = height + margin; }
  if (side === 3) { x = -margin; y = Math.random() * height; }
  const health = 18 + wave * 5 + Math.floor(Math.random() * 8);
  enemies.push({ x, y, radius: (11 + Math.random() * 5) * WORLD_SCALE, health, speed: 38 + wave * 3 + Math.random() * 24, seed: Math.random() * 6.28 });
}

function burst(x: number, y: number, color: string, amount: number, speed = 80) {
  for (let i = 0; i < amount; i++) {
    const angle = Math.random() * Math.PI * 2;
    const velocity = speed * WORLD_SCALE * (0.35 + Math.random() * 0.65);
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * velocity,
      vy: Math.sin(angle) * velocity,
      life: 0.35 + Math.random() * 0.55,
      size: (1.5 + Math.random() * 3.5) * WORLD_SCALE,
      color,
    });
  }
}

function shoot() {
  const target = nearestEnemy(player);
  if (!target) return;
  const dx = target.x - player.x;
  const dy = target.y - player.y;
  const length = Math.hypot(dx, dy) || 1;
  shots.push({
    x: player.x,
    y: player.y,
    vx: dx / length * 330,
    vy: dy / length * 330,
    radius: (4 + stats.firePower * 2 + (weaponLevels.ember - 1) * 0.45) * WORLD_SCALE,
    damage: stats.damage * 10 * (1 + (weaponLevels.ember - 1) * 0.15),
    life: 1.8,
    kind: 'ember',
    targetX: target.x,
    targetY: target.y,
  });
}

function nearestEnemy(from: Point, excluded: Set<Enemy> = new Set()): Enemy | undefined {
  let nearest: Enemy | undefined;
  let nearestDistance = Infinity;
  for (const enemy of enemies) {
    if (excluded.has(enemy)) continue;
    const dx = enemy.x - from.x;
    const dy = enemy.y - from.y;
    const distance = dx * dx + dy * dy;
    if (distance < nearestDistance) {
      nearest = enemy;
      nearestDistance = distance;
    }
  }
  return nearest;
}

function fireLightning() {
  const first = nearestEnemy(player);
  if (!first) return;
  const struck = new Set<Enemy>();
  const points: Point[] = [{ x: player.x, y: player.y }];
  let current = first;
  let jumps = 3 + chainLevel + Math.max(0, weaponLevels.lightning - 1);
  const hitDamage = stats.damage * 13 * (1 + Math.max(0, weaponLevels.lightning - 1) * 0.22);
  while (jumps > 0 && current) {
    current.health -= hitDamage;
    struck.add(current);
    points.push({ x: current.x, y: current.y });
    burst(current.x, current.y, '#67e8f9', 7, 75);
    if (current.health <= 0) {
      score += 1;
      burst(current.x, current.y, '#c084fc', 12, 95);
    }
    const next = nearestEnemy(current, struck);
    if (!next || Math.hypot(next.x - current.x, next.y - current.y) > 145 * WORLD_SCALE) break;
    current = next;
    jumps -= 1;
  }
  effects.push({ kind: 'lightning', points, life: 0.22, maxLife: 0.22 });
  enemies = enemies.filter((enemy) => enemy.health > 0);
}

function fireLaser() {
  const target = nearestEnemy(player);
  if (!target) return;
  const dx = target.x - player.x;
  const dy = target.y - player.y;
  const length = Math.hypot(dx, dy) || 1;
  const direction = { x: dx / length, y: dy / length };
  const range = (540 + Math.max(0, weaponLevels.laser - 1) * 65) * WORLD_SCALE;
  const end = { x: player.x + direction.x * range, y: player.y + direction.y * range };
  for (const enemy of enemies) {
    const projection = (enemy.x - player.x) * direction.x + (enemy.y - player.y) * direction.y;
    if (projection < 0 || projection > range) continue;
    const closestX = player.x + direction.x * projection;
    const closestY = player.y + direction.y * projection;
    if (Math.hypot(enemy.x - closestX, enemy.y - closestY) <= enemy.radius + 9 * WORLD_SCALE) {
      enemy.health -= stats.damage * 19 * (1 + Math.max(0, weaponLevels.laser - 1) * 0.25);
      burst(enemy.x, enemy.y, '#f0abfc', 6, 62);
      if (enemy.health <= 0) {
        score += 1;
        burst(enemy.x, enemy.y, '#c084fc', 12, 95);
      }
    }
  }
  effects.push({ kind: 'laser', from: { x: player.x, y: player.y }, to: end, life: 0.18, maxLife: 0.18 });
  enemies = enemies.filter((enemy) => enemy.health > 0);
}

function launchBomb() {
  const target = nearestEnemy(player);
  if (!target) return;
  const dx = target.x - player.x;
  const dy = target.y - player.y;
  const length = Math.hypot(dx, dy) || 1;
  shots.push({
    x: player.x,
    y: player.y,
    vx: dx / length * 235,
    vy: dy / length * 235,
    radius: 9 * WORLD_SCALE,
    damage: stats.damage * 17 * (1 + Math.max(0, weaponLevels.explosion - 1) * 0.24),
    life: 2.4,
    kind: 'bomb',
    targetX: target.x,
    targetY: target.y,
  });
}

function launchBlackHoleOrb() {
  const target = nearestEnemy(player);
  if (!target) return;
  const dx = target.x - player.x;
  const dy = target.y - player.y;
  const length = Math.hypot(dx, dy) || 1;
  shots.push({
    x: player.x,
    y: player.y,
    vx: dx / length * 275,
    vy: dy / length * 275,
    radius: 8 * WORLD_SCALE,
    damage: stats.damage * 4 * (1 + (weaponLevels.blackhole - 1) * 0.22),
    life: 2,
    kind: 'blackhole',
    targetX: target.x,
    targetY: target.y,
  });
}

function createBlackHole(x: number, y: number) {
  const level = weaponLevels.blackhole;
  blackholes.push({
    x,
    y,
    radius: (85 + (level - 1) * 12) * WORLD_SCALE,
    life: 2,
    tickClock: 0.12,
    damage: stats.damage * 6 * (1 + (level - 1) * 0.22),
  });
}

function fireWave() {
  const target = nearestEnemy(player);
  if (!target) return;
  const angle = Math.atan2(target.y - player.y, target.x - player.x);
  const level = weaponLevels.wave;
  const range = (300 + (level - 1) * 60) * WORLD_SCALE;
  const halfAngle = 0.85 + (level - 1) * (5 * Math.PI / 180);
  const damage = stats.damage * 18 * (1 + (level - 1) * 0.2);
  for (const enemy of enemies) {
    if (enemy.health <= 0) continue;
    const dx = enemy.x - player.x;
    const dy = enemy.y - player.y;
    const distance = Math.hypot(dx, dy);
    const enemyAngle = Math.atan2(dy, dx);
    const angleDifference = Math.atan2(Math.sin(enemyAngle - angle), Math.cos(enemyAngle - angle));
    if (distance <= range + enemy.radius && Math.abs(angleDifference) <= halfAngle) {
      enemy.health -= damage;
      burst(enemy.x, enemy.y, '#67e8f9', 10, 95);
      if (enemy.health <= 0) {
        score += 1;
        burst(enemy.x, enemy.y, '#c084fc', 12, 95);
      }
    }
  }
  effects.push({ kind: 'wave', from: { x: player.x, y: player.y }, angle, range, halfAngle, life: 0.32, maxLife: 0.32 });
  screenShake = Math.max(screenShake, 3);
  enemies = enemies.filter((enemy) => enemy.health > 0);
}

function explode(x: number, y: number, damage: number) {
  const radius = (76 + blastRadiusLevel * 15 + Math.max(0, weaponLevels.explosion - 1) * 10) * WORLD_SCALE;
  for (const enemy of enemies) {
    if (Math.hypot(enemy.x - x, enemy.y - y) <= radius + enemy.radius) {
      enemy.health -= damage;
      burst(enemy.x, enemy.y, '#fb923c', 8, 82);
      if (enemy.health <= 0) {
        score += 1;
        burst(enemy.x, enemy.y, '#c084fc', 12, 95);
      }
    }
  }
  effects.push({ kind: 'explosion', x, y, radius, life: 0.32, maxLife: 0.32 });
  screenShake = Math.max(screenShake, 4);
  burst(x, y, '#fbbf24', 22, 145);
  enemies = enemies.filter((enemy) => enemy.health > 0);
}

function showUpgrade() {
  paused = true;
  const options = getUpgradeOptions(wave, { weaponLevels, statUpgradeLevels, chainLevel, blastRadiusLevel });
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
      const id = button.dataset.upgrade as UpgradeId;
      if (id === 'ember' || id === 'lightning' || id === 'laser' || id === 'explosion' || id === 'blackhole' || id === 'wave') {
        weaponLevels[id] = Math.min(MAX_SKILL_LEVEL, weaponLevels[id] + 1);
      } else if (id === 'chain') {
        chainLevel = Math.min(MAX_SKILL_LEVEL, chainLevel + 1);
      } else if (id === 'blastRadius') {
        blastRadiusLevel = Math.min(MAX_SKILL_LEVEL, blastRadiusLevel + 1);
      } else if (id === 'continue') {
        wave += 1;
      } else {
        Object.assign(stats, applyUpgrade(stats, id));
        statUpgradeLevels[id] = Math.min(MAX_SKILL_LEVEL, statUpgradeLevels[id] + 1);
      }
      waveTime = WAVE_DURATION;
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
  const activeWeapons = [
    weaponLevels.ember > 0 ? `불씨 탄환 ${weaponLevels.ember}` : '',
    weaponLevels.lightning > 0 ? `연쇄 번개 ${weaponLevels.lightning}` : '',
    weaponLevels.laser > 0 ? `레이저 ${weaponLevels.laser}` : '',
    weaponLevels.explosion > 0 ? `폭탄 ${weaponLevels.explosion}` : '',
    weaponLevels.blackhole > 0 ? `블랙홀 ${weaponLevels.blackhole}` : '',
    weaponLevels.wave > 0 ? `파동술 ${weaponLevels.wave}` : '',
  ].filter(Boolean);
  weaponsElement.textContent = activeWeapons.join('  ·  ');

  const skills: Array<[string, number]> = [];
  if (weaponLevels.ember > 0) skills.push(['불씨 탄환', weaponLevels.ember]);
  if (weaponLevels.lightning > 0) skills.push(['연쇄 번개', weaponLevels.lightning]);
  if (weaponLevels.laser > 0) skills.push(['관통 레이저', weaponLevels.laser]);
  if (weaponLevels.explosion > 0) skills.push(['잿불 폭탄', weaponLevels.explosion]);
  if (weaponLevels.blackhole > 0) skills.push(['심연의 소용돌이', weaponLevels.blackhole]);
  if (weaponLevels.wave > 0) skills.push(['파동술', weaponLevels.wave]);
  if (chainLevel > 0) skills.push(['번개 도약', chainLevel]);
  if (blastRadiusLevel > 0) skills.push(['폭발 범위', blastRadiusLevel]);
  if (statUpgradeLevels.damage > 0) skills.push(['공격력 강화', statUpgradeLevels.damage]);
  if (statUpgradeLevels.fireRate > 0) skills.push(['연사 강화', statUpgradeLevels.fireRate]);
  if (statUpgradeLevels.speed > 0) skills.push(['이동 강화', statUpgradeLevels.speed]);
  if (statUpgradeLevels.firePower > 0) skills.push(['불씨 강화', statUpgradeLevels.firePower]);
  const skillMarkup = skills.map(([name, level]) => `<li><span>${name}</span><b>Lv.${level}</b></li>`).join('');
  if (skillMarkup !== lastSkillMarkup) {
    skillListElement.innerHTML = skillMarkup;
    lastSkillMarkup = skillMarkup;
  }
}

function update(dt: number) {
  if (!running || paused) return;
  ambientTime += dt;
  waveTime -= dt;
  spawnClock -= dt;
  shotClock -= dt;
  lightningClock -= dt;
  laserClock -= dt;
  explosionClock -= dt;
  blackholeClock -= dt;
  waveClock -= dt;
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

  if (weaponLevels.ember > 0 && shotClock <= 0) {
    shoot();
    shotClock = getBasicShotCooldown(stats.fireRate);
  }
  if (weaponLevels.lightning > 0 && lightningClock <= 0) {
    fireLightning();
    lightningClock = Math.max(0.9, 1.8 - weaponLevels.lightning * 0.13) * stats.fireRate;
  }
  if (weaponLevels.laser > 0 && laserClock <= 0) {
    fireLaser();
    laserClock = Math.max(0.8, 2.5 - weaponLevels.laser * 0.18) * stats.fireRate;
  }
  if (weaponLevels.explosion > 0 && explosionClock <= 0) {
    launchBomb();
    explosionClock = Math.max(1.1, 3.2 - weaponLevels.explosion * 0.2) * stats.fireRate;
  }
  if (weaponLevels.blackhole > 0 && blackholeClock <= 0) {
    launchBlackHoleOrb();
    blackholeClock = Math.max(0.9, 1.9 - weaponLevels.blackhole * 0.12) * stats.fireRate;
  }
  if (weaponLevels.wave > 0 && waveClock <= 0) {
    fireWave();
    waveClock = Math.max(1.4, 3.4 - weaponLevels.wave * 0.22) * stats.fireRate;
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
  const activeShots: Shot[] = [];
  for (const shot of shots) {
    if (shot.kind === 'bomb' && (Math.hypot(shot.x - shot.targetX, shot.y - shot.targetY) < 14 || shot.life <= 0)) {
      explode(shot.x, shot.y, shot.damage);
      continue;
    }
    if (shot.life > 0 && shot.x > -40 && shot.x < width + 40 && shot.y > -40 && shot.y < height + 40) activeShots.push(shot);
  }
  shots = activeShots;

  const shrineX = width / 2;
  const shrineY = height / 2;
  for (const enemy of enemies) {
    const ex = shrineX - enemy.x;
    const ey = shrineY - enemy.y;
    const distance = Math.hypot(ex, ey) || 1;
    enemy.x += ex / distance * enemy.speed * dt;
    enemy.y += ey / distance * enemy.speed * dt;
  }

  for (const shot of shots) {
    if (shot.kind === 'bomb') continue;
    for (const enemy of enemies) {
      if (enemy.health <= 0) continue;
      const dxShot = enemy.x - shot.x;
      const dyShot = enemy.y - shot.y;
      if (Math.hypot(dxShot, dyShot) < enemy.radius + shot.radius) {
        enemy.health -= shot.damage;
        shot.life = 0;
        if (shot.kind === 'blackhole') {
          createBlackHole(enemy.x, enemy.y);
          burst(enemy.x, enemy.y, '#a78bfa', 10, 70);
        } else {
          burst(shot.x, shot.y, '#fde68a', 5, 55);
        }
        if (enemy.health <= 0) {
          score += 1;
          burst(enemy.x, enemy.y, '#c084fc', 12, 95);
        }
        break;
      }
    }
  }
  enemies = enemies.filter((enemy) => enemy.health > 0);

  for (const hole of blackholes) {
    hole.life -= dt;
    hole.tickClock -= dt;
    if (hole.tickClock <= 0) {
      hole.tickClock += 0.32;
      for (const enemy of enemies) {
        if (enemy.health <= 0) continue;
        if (Math.hypot(enemy.x - hole.x, enemy.y - hole.y) <= hole.radius + enemy.radius) {
          enemy.health -= hole.damage;
          burst(enemy.x, enemy.y, '#a78bfa', 3, 32);
          if (enemy.health <= 0) {
            score += 1;
            burst(enemy.x, enemy.y, '#c084fc', 12, 95);
          }
        }
      }
    }
  }
  blackholes = blackholes.filter((hole) => hole.life > 0);
  enemies = enemies.filter((enemy) => enemy.health > 0);

  for (const enemy of enemies) {
    const dxShrine = shrineX - enemy.x;
    const dyShrine = shrineY - enemy.y;
    if (Math.hypot(dxShrine, dyShrine) < 58 * WORLD_SCALE + enemy.radius) {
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
  for (const effect of effects) effect.life -= dt;
  effects = effects.filter((effect) => effect.life > 0);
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
  for (let x = 0; x < width; x += 51) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke();
  }
  for (let y = 0; y < height; y += 51) {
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

  for (const hole of blackholes) {
    const pulse = 0.94 + Math.sin(ambientTime * 8 + hole.x) * 0.06;
    const glow = ctx.createRadialGradient(hole.x, hole.y, 1, hole.x, hole.y, hole.radius * pulse);
    glow.addColorStop(0, 'rgba(2,3,12,.98)');
    glow.addColorStop(0.25, 'rgba(17,10,42,.96)');
    glow.addColorStop(0.55, 'rgba(109,40,217,.48)');
    glow.addColorStop(1, 'rgba(76,29,149,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(hole.x, hole.y, hole.radius * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.translate(hole.x, hole.y);
    ctx.rotate(ambientTime * 2.8);
    ctx.strokeStyle = 'rgba(196,181,253,.8)';
    ctx.lineWidth = 2 * WORLD_SCALE;
    ctx.beginPath();
    ctx.ellipse(0, 0, hole.radius * 0.7, hole.radius * 0.2, 0, 0.15, Math.PI * 1.8);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(103,232,249,.65)';
    ctx.beginPath();
    ctx.ellipse(0, 0, hole.radius * 0.48, hole.radius * 0.14, 0, Math.PI, Math.PI * 2.75);
    ctx.stroke();
    ctx.restore();
  }

  const shrineX = width / 2;
  const shrineY = height / 2;
  const pulse = 1 + Math.sin(ambientTime * 3.2) * 0.08;

  ctx.save();
  ctx.translate(shrineX, shrineY);
  ctx.strokeStyle = 'rgba(251,191,36,.38)';
  ctx.lineWidth = 3 * WORLD_SCALE;
  ctx.beginPath();
  ctx.arc(0, 0, (66 + Math.sin(ambientTime * 2) * 4) * WORLD_SCALE, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(148,163,184,.3)';
  ctx.lineWidth = 9 * WORLD_SCALE;
  ctx.beginPath();
  ctx.arc(0, 0, 49 * WORLD_SCALE, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  const glow = ctx.createRadialGradient(shrineX, shrineY, 4 * WORLD_SCALE, shrineX, shrineY, 92 * WORLD_SCALE * pulse);
  glow.addColorStop(0, 'rgba(255,248,180,.98)');
  glow.addColorStop(0.13, 'rgba(253,224,71,.95)');
  glow.addColorStop(0.38, 'rgba(251,146,60,.72)');
  glow.addColorStop(0.75, 'rgba(194,65,12,.18)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(shrineX, shrineY, 70 * WORLD_SCALE * pulse, 0, Math.PI * 2); ctx.fill();

  ctx.save();
  ctx.translate(shrineX, shrineY);
  ctx.scale(WORLD_SCALE, WORLD_SCALE);
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.moveTo(-38, 22);
  ctx.lineTo(-27, -15);
  ctx.lineTo(27, -15);
  ctx.lineTo(38, 22);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = '#fde68a';
  ctx.beginPath();
  ctx.moveTo(0, -42);
  ctx.bezierCurveTo(32, -20, 18, 17, 0, 20);
  ctx.bezierCurveTo(-18, 17, -32, -20, 0, -42);
  ctx.fill();
  ctx.fillStyle = '#fff7c2';
  ctx.beginPath();
  ctx.moveTo(0, -27);
  ctx.bezierCurveTo(14, -11, 7, 10, 0, 12);
  ctx.bezierCurveTo(-7, 10, -14, -11, 0, -27);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(player.x, player.y);
  ctx.scale(WORLD_SCALE, WORLD_SCALE);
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
    ctx.arc(-enemy.radius * 0.28, -enemy.radius * 0.28, 1.5 * WORLD_SCALE, 0, Math.PI * 2);
    ctx.arc(enemy.radius * 0.28, -enemy.radius * 0.28, 1.5 * WORLD_SCALE, 0, Math.PI * 2);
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
    const shotColor = shot.kind === 'bomb' ? '#fb923c' : shot.kind === 'blackhole' ? '#c4b5fd' : '#fde047';
    ctx.strokeStyle = shot.kind === 'bomb' ? 'rgba(251,146,60,.55)' : shot.kind === 'blackhole' ? 'rgba(167,139,250,.55)' : 'rgba(254,240,138,.35)';
    ctx.lineWidth = shot.radius;
    ctx.beginPath();
    ctx.moveTo(shot.x - shot.vx / length * 18 * WORLD_SCALE, shot.y - shot.vy / length * 18 * WORLD_SCALE);
    ctx.lineTo(shot.x, shot.y);
    ctx.stroke();
    ctx.shadowBlur = 14 * WORLD_SCALE;
    ctx.shadowColor = shotColor;
    ctx.fillStyle = shot.kind === 'blackhole' ? '#17102c' : shot.kind === 'bomb' ? '#fb923c' : '#fff7b2';
    ctx.beginPath();
    ctx.arc(shot.x, shot.y, shot.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  for (const effect of effects) {
    const alpha = clamp(effect.life / effect.maxLife, 0, 1);
    ctx.save();
    ctx.globalAlpha = alpha;
    if (effect.kind === 'lightning') {
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let i = 1; i < effect.points.length; i++) {
        const from = effect.points[i - 1];
        const to = effect.points[i];
        const dx = to.x - from.x;
        const dy = to.y - from.y;
        const length = Math.hypot(dx, dy) || 1;
        const segments = Math.max(3, Math.floor(length / 16));
        ctx.shadowBlur = 16 * WORLD_SCALE;
        ctx.shadowColor = '#22d3ee';
        ctx.strokeStyle = 'rgba(34,211,238,.45)';
        ctx.lineWidth = 8 * WORLD_SCALE;
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        for (let step = 1; step < segments; step++) {
          const progress = step / segments;
          const offset = Math.sin(step * 13 + ambientTime * 90 + i) * 9 * WORLD_SCALE;
          ctx.lineTo(from.x + dx * progress - dy / length * offset, from.y + dy * progress + dx / length * offset);
        }
        ctx.lineTo(to.x, to.y);
        ctx.stroke();
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = 2.5 * WORLD_SCALE;
        ctx.stroke();
      }
      ctx.shadowBlur = 0;
    } else if (effect.kind === 'laser') {
      ctx.lineCap = 'round';
      ctx.shadowBlur = 20 * WORLD_SCALE;
      ctx.shadowColor = '#e879f9';
      ctx.strokeStyle = 'rgba(232,121,249,.42)';
      ctx.lineWidth = 18 * WORLD_SCALE;
      ctx.beginPath();
      ctx.moveTo(effect.from.x, effect.from.y);
      ctx.lineTo(effect.to.x, effect.to.y);
      ctx.stroke();
      ctx.strokeStyle = '#fdf4ff';
      ctx.lineWidth = 4 * WORLD_SCALE;
      ctx.stroke();
      ctx.shadowBlur = 0;
    } else if (effect.kind === 'wave') {
      const progress = 1 - alpha;
      const waveRadius = effect.range * (0.25 + progress * 0.75);
      ctx.translate(effect.from.x, effect.from.y);
      ctx.fillStyle = 'rgba(103,232,249,.24)';
      ctx.strokeStyle = '#a5f3fc';
      ctx.lineWidth = 4 * WORLD_SCALE;
      ctx.shadowBlur = 18 * WORLD_SCALE;
      ctx.shadowColor = '#22d3ee';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, waveRadius, effect.angle - effect.halfAngle, effect.angle + effect.halfAngle);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 0, waveRadius, effect.angle - effect.halfAngle, effect.angle + effect.halfAngle);
      ctx.stroke();
      ctx.shadowBlur = 0;
    } else {
      const progress = 1 - alpha;
      const ringRadius = effect.radius * progress;
      ctx.strokeStyle = '#fdba74';
      ctx.lineWidth = (16 - progress * 10) * WORLD_SCALE;
      ctx.shadowBlur = 18 * WORLD_SCALE;
      ctx.shadowColor = '#fb923c';
      ctx.beginPath();
      ctx.arc(effect.x, effect.y, ringRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = `rgba(251,146,60,${alpha * 0.18})`;
      ctx.beginPath();
      ctx.arc(effect.x, effect.y, ringRadius * 0.82, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
    ctx.restore();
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
