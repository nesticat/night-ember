import './style.css';
import { applyUpgrade, BASE_SHRINE_HEALTH, clamp, DEFAULT_DIFFICULTY, DIFFICULTIES, getEnemySpawnInterval, getLightningTargetCount, getMaxShrineHealth, getPermanentSkillUpgradeCost, getShrineContactDamage, getShrineHealthUpgradeCost, getWeaponTuning, getUpgradeOptions, MAX_PERMANENT_SKILL_LEVELS, MAX_SHRINE_HEALTH_UPGRADES, MAX_SKILL_LEVEL, UPGRADE_CHOICE_COUNT, WAVE_DURATION, type DifficultyId, type Stats, type StatUpgradeLevels, type UpgradeId, type WeaponId, type WeaponLevels } from './game';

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
  { id: 'lightning', name: '연쇄 번개', description: '거리 제한 없이 적을 타고 번지는 공격' },
  { id: 'laser', name: '관통 레이저', description: '일직선의 적을 꿰뚫는 광선' },
  { id: 'explosion', name: '잿불 폭탄', description: '주변 적에게 폭발 피해' },
  { id: 'blackhole', name: '심연의 소용돌이', description: '명중 위치에 지속 피해 장판 생성' },
  { id: 'wave', name: '파동술', description: '전방의 넓은 범위를 한 번에 공격' },
];
const DIFFICULTY_OPTIONS: DifficultyId[] = ['low', 'medium', 'high'];
const PROFILE_SAVE_KEY = 'night-ember-profile';

const TECH_TREE: Array<{ name: string; stages: string[] }> = [
  { name: '불씨 탄환', stages: ['자동 조준 탄환 해금', '피해 +18% · 탄환 크기 증가 · 간격 -7%', '피해 +18% · 탄환 크기 증가 · 간격 -7%', '피해 +18% · 탄환 크기 증가 · 간격 -7%', '피해 +18% · 탄환 크기 증가 · 간격 -7%'] },
  { name: '연쇄 번개', stages: ['번개 공격 해금 · 최대 3명 타격', '피해 +22% · 연쇄 +1명 · 간격 -7%', '피해 +22% · 연쇄 +1명 · 간격 -7%', '피해 +22% · 연쇄 +1명 · 간격 -7%', '피해 +22% · 연쇄 +1명 · 간격 -7%'] },
  { name: '관통 레이저', stages: ['관통 광선 해금', '피해 +25% · 사거리 +45.5px · 간격 -7%', '피해 +25% · 사거리 +45.5px · 간격 -7%', '피해 +25% · 사거리 +45.5px · 간격 -7%', '피해 +25% · 사거리 +45.5px · 간격 -7%'] },
  { name: '잿불 폭탄', stages: ['광역 폭발 해금', '피해 +24% · 폭발 반경 +7px · 간격 -7%', '피해 +24% · 폭발 반경 +7px · 간격 -7%', '피해 +24% · 폭발 반경 +7px · 간격 -7%', '피해 +24% · 폭발 반경 +7px · 간격 -7%'] },
  { name: '심연의 소용돌이', stages: ['명중 지점에 2초 블랙홀 생성', '지속 피해 +22% · 반경 +8.4px · 지속시간 +0.1초 · 간격 -7%', '지속 피해 +22% · 반경 +8.4px · 지속시간 +0.1초 · 간격 -7%', '지속 피해 +22% · 반경 +8.4px · 지속시간 +0.1초 · 간격 -7%', '지속 피해 +22% · 반경 +8.4px · 지속시간 +0.1초 · 간격 -7%'] },
  { name: '파동술', stages: ['전방 넓은 범위 공격 해금', '피해 +20% · 사거리 +42px · 각도 +5° · 간격 -7%', '피해 +20% · 사거리 +42px · 각도 +5° · 간격 -7%', '피해 +20% · 사거리 +42px · 각도 +5° · 간격 -7%', '피해 +20% · 사거리 +42px · 각도 +5° · 간격 -7%'] },
  { name: '달궈진 불꽃', stages: ['공격 피해 ×1.25', '공격 피해 ×1.25', '공격 피해 ×1.25', '공격 피해 ×1.25', '공격 피해 ×1.25'] },
  { name: '빠른 손짓', stages: ['공격 간격 ×0.82', '공격 간격 ×0.82', '공격 간격 ×0.82', '공격 간격 ×0.82', '공격 간격 ×0.82'] },
  { name: '바람의 자취', stages: ['이동 속도 +18', '이동 속도 +18', '이동 속도 +18', '이동 속도 +18', '이동 속도 +18'] },
  { name: '확산 불씨', stages: ['발사체 크기 강화', '발사체 크기 강화', '발사체 크기 강화', '발사체 크기 강화', '발사체 크기 강화'] },
  { name: '폭풍의 도약', stages: ['번개 연쇄 타격 +1명', '번개 연쇄 타격 +1명', '번개 연쇄 타격 +1명', '번개 연쇄 타격 +1명', '번개 연쇄 타격 +1명'] },
  { name: '불씨 확산', stages: ['폭발 반경 +10.5px', '폭발 반경 +10.5px', '폭발 반경 +10.5px', '폭발 반경 +10.5px', '폭발 반경 +10.5px'] },
];

const WORLD_SCALE = 0.7;
const app = document.querySelector<HTMLDivElement>('#app')!;
app.innerHTML = `
  <main class="shell">
    <canvas class="canvas" aria-label="Night Ember game canvas"></canvas>
    <div class="hud">
      <div class="hud-group">
        <div class="hud-pill" id="health">진지 70/70</div>
        <div class="hud-pill" id="wave">웨이브 1</div>
        <div class="hud-pill" id="score">잔불 0</div>
        <div class="hud-pill" id="difficulty">난이도 하</div>
      </div>
      <div class="hud-tools">
        <div class="audio-controls">
          <button class="sound-toggle" id="audio-panel-toggle" aria-expanded="false" aria-controls="audio-panel">♫ 오디오</button>
          <section class="audio-panel" id="audio-panel" aria-label="오디오 볼륨" hidden>
            <label class="volume-label" for="sfx-volume"><span>효과음</span><output id="sfx-volume-value">80%</output></label>
            <input id="sfx-volume" type="range" min="0" max="100" step="1" value="80">
            <label class="volume-label" for="music-volume"><span>배경음악</span><output id="music-volume-value">60%</output></label>
            <input id="music-volume" type="range" min="0" max="100" step="1" value="60">
            <p class="audio-status" id="audio-status" role="status" aria-live="polite"></p>
          </section>
        </div>
        <div class="hud-pill" id="timer">00:10</div>
      </div>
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
const difficultyElement = document.querySelector<HTMLElement>('#difficulty')!;
const timerElement = document.querySelector<HTMLElement>('#timer')!;
const scoreElement = document.querySelector<HTMLElement>('#score')!;
const weaponsElement = document.querySelector<HTMLElement>('#weapons')!;
const skillListElement = document.querySelector<HTMLUListElement>('#skill-list')!;
const joystick = document.querySelector<HTMLElement>('.joystick')!;
const audioPanelToggle = document.querySelector<HTMLButtonElement>('#audio-panel-toggle')!;
const audioPanel = document.querySelector<HTMLElement>('#audio-panel')!;
const audioControls = document.querySelector<HTMLElement>('.audio-controls')!;
const sfxVolumeInput = document.querySelector<HTMLInputElement>('#sfx-volume')!;
const musicVolumeInput = document.querySelector<HTMLInputElement>('#music-volume')!;
const sfxVolumeOutput = document.querySelector<HTMLOutputElement>('#sfx-volume-value')!;
const musicVolumeOutput = document.querySelector<HTMLOutputElement>('#music-volume-value')!;
const audioStatus = document.querySelector<HTMLElement>('#audio-status')!;

let width = 0;
let height = 0;
let dpr = 1;
let lastTime = performance.now();
let running = false;
let paused = false;
let wave = 1;
let waveTime = WAVE_DURATION;
let shrineHealth = BASE_SHRINE_HEALTH;
let maxShrineHealth = BASE_SHRINE_HEALTH;
let score = 0;
let bankedEmbers = 0;
let shrineHealthUpgradeLevel = 0;
const permanentSkillLevels: WeaponLevels = { ember: 0, lightning: 0, laser: 0, explosion: 0, blackhole: 0, wave: 0 };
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
let audioContext: AudioContext | undefined;
let sfxVolume = loadVolumePreference('night-ember-sfx-volume', 80);
let musicVolume = loadVolumePreference('night-ember-music-volume', 60);
let sfxMasterGain: GainNode | undefined;
let musicMasterGain: GainNode | undefined;
let musicOscillators: OscillatorNode[] = [];
let musicNoteTimer: number | undefined;
let musicStopTimer: number | undefined;
let musicStep = 0;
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
let selectedDifficulty: DifficultyId = DEFAULT_DIFFICULTY;
let enemies: Enemy[] = [];
let shots: Shot[] = [];
let particles: Particle[] = [];
let effects: CombatEffect[] = [];
let blackholes: BlackHole[] = [];
const ruins: Ruin[] = [];

function seeded(index: number, salt = 0): number {
  const value = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453;
  return value - Math.floor(value);
}

for (let i = 0; i < 38; i++) {
  ruins.push({
    x: 0,
    y: 0,
    size: (16 + seeded(i, 1) * 38) * WORLD_SCALE,
    rotation: seeded(i, 2) * Math.PI,
    kind: Math.floor(seeded(i, 3) * 3),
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
    ruins[i].x = ((column + 0.5) / 7) * width + (seeded(i, 4) - 0.5) * 36;
    ruins[i].y = ((row + 0.5) / 6) * height + (seeded(i, 5) - 0.5) * 28;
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

function isDifficultyId(value: unknown): value is DifficultyId {
  return typeof value === 'string' && Object.hasOwn(DIFFICULTIES, value);
}

function showTitle() {
  const saved = localStorage.getItem('night-ember-save');
  const overlay = showOverlay(`
    <section class="panel title-panel">
      <img class="title-emblem" src="./night-ember-emblem.svg" alt="불빛의 심장 휘장">
      <h1>불빛의 심장</h1>
      <p class="title-intro">몰려오는 괴물을 처치하고 중앙의 불꽃을 지키세요.</p>
      <p class="shop-wallet">보유 잔불 <strong>${bankedEmbers}</strong></p>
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
      <section class="difficulty-picker" aria-labelledby="difficulty-title">
        <h2 id="difficulty-title">난이도 선택</h2>
        <div class="difficulty-grid">
          ${DIFFICULTY_OPTIONS.map((difficulty) => `
            <button class="difficulty-button${selectedDifficulty === difficulty ? ' selected' : ''}" data-difficulty="${difficulty}" aria-pressed="${selectedDifficulty === difficulty}">
              <strong>${DIFFICULTIES[difficulty].label}</strong>
              <span>${DIFFICULTIES[difficulty].description}</span>
            </button>
          `).join('')}
        </div>
      </section>
      <div class="main-actions">
        <button id="start">이 무기·난이도로 시작</button>
        ${saved ? '<button id="continue">이어하기</button>' : ''}
        <button id="tech-tree">기술 단계도</button>
        <button id="ash-shop">잔불 상점</button>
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
            <span>10초 웨이브를 버티면 5가지 강화 중 2개를 고릅니다. 번개·레이저·폭탄·블랙홀·파동을 해금할 수 있습니다.</span>
          </div>
          <div class="guide-item ember-note">
            <strong>잔불이란?</strong>
            <span>적 처치로 모은 잔불은 판이 끝난 뒤에도 남습니다. 상점에서 진지 최대 생명력과 기술 숙련도를 영구 강화할 수 있습니다.</span>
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
  for (const button of overlay.querySelectorAll<HTMLButtonElement>('[data-difficulty]')) {
    button.addEventListener('click', () => {
      const difficulty = button.dataset.difficulty;
      if (!isDifficultyId(difficulty)) return;
      selectedDifficulty = difficulty;
      for (const option of overlay.querySelectorAll<HTMLButtonElement>('[data-difficulty]')) {
        const selected = option === button;
        option.classList.toggle('selected', selected);
        option.setAttribute('aria-pressed', String(selected));
      }
    });
  }
  overlay.querySelector('#start')?.addEventListener('click', () => startGame(false, selectedStartingWeapon, selectedDifficulty));
  overlay.querySelector('#continue')?.addEventListener('click', () => startGame(true));
  overlay.querySelector('#tech-tree')?.addEventListener('click', showTechnologyMap);
  overlay.querySelector('#ash-shop')?.addEventListener('click', showAshShop);
}

function showAshShop() {
  const healthCost = getShrineHealthUpgradeCost(shrineHealthUpgradeLevel);
  const healthMaxed = shrineHealthUpgradeLevel >= MAX_SHRINE_HEALTH_UPGRADES;
  const overlay = showOverlay(`
    <section class="panel shop-panel">
      <h2>잔불 제단</h2>
      <p class="shop-wallet">보유 잔불 <strong>${bankedEmbers}</strong></p>
      <div class="shop-grid">
        <article class="shop-card">
          <h3>진지의 심장</h3>
          <p>최대 생명력 ${getMaxShrineHealth(shrineHealthUpgradeLevel)}${healthMaxed ? ' · 최대' : ` → ${getMaxShrineHealth(shrineHealthUpgradeLevel + 1)}`}</p>
          <span>모든 새 게임과 이어하기에 영구 적용됩니다.</span>
          <button class="shop-button" data-buy-health ${healthMaxed || bankedEmbers < healthCost ? 'disabled' : ''}>
            ${healthMaxed ? '최대 강화' : `강화 · 잔불 ${healthCost}`}
          </button>
        </article>
        ${STARTER_WEAPONS.map((weapon) => {
          const level = permanentSkillLevels[weapon.id];
          const maxed = level >= MAX_PERMANENT_SKILL_LEVELS;
          const cost = getPermanentSkillUpgradeCost(level);
          return `
            <article class="shop-card">
              <h3>${weapon.name}</h3>
              <p>영구 숙련 ${level}/${MAX_PERMANENT_SKILL_LEVELS}</p>
              <span>새 게임에서 선택하거나 웨이브 중 해금하면 Lv.${level + 1}로 시작합니다.</span>
              <button class="shop-button" data-buy-skill="${weapon.id}" ${maxed || bankedEmbers < cost ? 'disabled' : ''}>
                ${maxed ? '최대 숙련' : `숙련 강화 · 잔불 ${cost}`}
              </button>
            </article>
          `;
        }).join('')}
      </div>
      <div class="main-actions"><button id="back-to-title">돌아가기</button></div>
    </section>
  `);
  overlay.querySelector('[data-buy-health]')?.addEventListener('click', () => {
    if (shrineHealthUpgradeLevel >= MAX_SHRINE_HEALTH_UPGRADES || bankedEmbers < healthCost) return;
    bankedEmbers -= healthCost;
    shrineHealthUpgradeLevel += 1;
    saveProfile();
    showAshShop();
  });
  for (const button of overlay.querySelectorAll<HTMLButtonElement>('[data-buy-skill]')) {
    button.addEventListener('click', () => {
      const weaponId = button.dataset.buySkill;
      const weapon = STARTER_WEAPONS.find((candidate) => candidate.id === weaponId);
      if (!weapon) return;
      const level = permanentSkillLevels[weapon.id];
      const cost = getPermanentSkillUpgradeCost(level);
      if (level >= MAX_PERMANENT_SKILL_LEVELS || bankedEmbers < cost) return;
      bankedEmbers -= cost;
      permanentSkillLevels[weapon.id] += 1;
      saveProfile();
      showAshShop();
    });
  }
  overlay.querySelector('#back-to-title')?.addEventListener('click', showTitle);
}

function showTechnologyMap() {
  const overlay = showOverlay(`
    <section class="panel technology-panel">
      <h2>기술 단계도</h2>
      <p>각 기술은 최대 Lv.${MAX_SKILL_LEVEL}까지 강화할 수 있습니다. 상점의 영구 숙련도는 선택하거나 해금한 기술의 시작 레벨을 높입니다.</p>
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

function startGame(loadSave: boolean, startingWeapon = selectedStartingWeapon, difficulty = selectedDifficulty) {
  unlockAudio();
  Object.assign(stats, { damage: 1, fireRate: 1.1, speed: 175, firePower: 1 });
  Object.assign(statUpgradeLevels, { damage: 0, fireRate: 0, speed: 0, firePower: 0 });
  Object.assign(weaponLevels, { ember: 0, lightning: 0, laser: 0, explosion: 0, blackhole: 0, wave: 0 });
  maxShrineHealth = getMaxShrineHealth(shrineHealthUpgradeLevel);
  chainLevel = 0;
  blastRadiusLevel = 0;
  if (loadSave) {
    try {
      const save = JSON.parse(localStorage.getItem('night-ember-save') || '{}');
      wave = Math.max(1, Number(save.wave) || 1);
      score = Number(save.score) || 0;
      const savedHealth = Number(save.shrineHealth);
      shrineHealth = Number.isFinite(savedHealth) && savedHealth > 0 ? clamp(savedHealth, 1, maxShrineHealth) : maxShrineHealth;
      const savedWeapon = STARTER_WEAPONS.find((weapon) => weapon.id === save.startingWeapon);
      selectedStartingWeapon = savedWeapon?.id ?? 'ember';
      selectedDifficulty = isDifficultyId(save.difficulty) ? save.difficulty : DEFAULT_DIFFICULTY;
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
      shrineHealth = maxShrineHealth;
      selectedDifficulty = DEFAULT_DIFFICULTY;
    }
  } else {
    wave = 1;
    score = 0;
    shrineHealth = maxShrineHealth;
    selectedStartingWeapon = startingWeapon;
    selectedDifficulty = difficulty;
    weaponLevels[selectedStartingWeapon] = 1 + permanentSkillLevels[selectedStartingWeapon];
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
    difficulty: selectedDifficulty,
    stats,
    statUpgradeLevels,
    weaponLevels,
    chainLevel,
    blastRadiusLevel,
  }));
}

function saveProfile() {
  localStorage.setItem(PROFILE_SAVE_KEY, JSON.stringify({
    bankedEmbers,
    shrineHealthUpgradeLevel,
    permanentSkillLevels,
  }));
}

function loadProfile() {
  const raw = localStorage.getItem(PROFILE_SAVE_KEY);
  if (!raw) return;
  try {
    const profile = JSON.parse(raw);
    if (Number.isFinite(profile.bankedEmbers)) bankedEmbers = Math.max(0, Math.floor(profile.bankedEmbers));
    if (Number.isFinite(profile.shrineHealthUpgradeLevel)) {
      shrineHealthUpgradeLevel = Math.floor(clamp(profile.shrineHealthUpgradeLevel, 0, MAX_SHRINE_HEALTH_UPGRADES));
    }
    if (profile.permanentSkillLevels && typeof profile.permanentSkillLevels === 'object') {
      for (const weapon of STARTER_WEAPONS) {
        const level = profile.permanentSkillLevels[weapon.id];
        if (Number.isFinite(level)) {
          permanentSkillLevels[weapon.id] = Math.floor(clamp(level, 0, MAX_PERMANENT_SKILL_LEVELS));
        }
      }
    }
  } catch (error) {
    console.error('잔불 프로필을 불러오지 못했습니다.', error);
  }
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
  const difficultySettings = DIFFICULTIES[selectedDifficulty];
  const health = Math.round((18 + wave * 5 + Math.floor(Math.random() * 8)) * difficultySettings.enemyHealth);
  const speed = (38 + wave * 3 + Math.random() * 24) * difficultySettings.enemySpeed;
  enemies.push({ x, y, radius: (11 + Math.random() * 5) * WORLD_SCALE, health, speed, seed: Math.random() * 6.28 });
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

function unlockAudio() {
  audioContext ??= new AudioContext();
  if (!sfxMasterGain) {
    sfxMasterGain = audioContext.createGain();
    sfxMasterGain.connect(audioContext.destination);
  }
  sfxMasterGain.gain.value = sfxVolume / 100;
  if (audioContext.state === 'suspended') {
    void audioContext.resume().then(() => {
      if (musicVolume > 0) startBackgroundMusic();
    }).catch((error: unknown) => {
      const reason = error instanceof Error ? error.message : '브라우저 오디오 권한을 확인해 주세요.';
      audioStatus.textContent = `오디오를 시작할 수 없습니다: ${reason}`;
      audioPanel.hidden = false;
      audioPanelToggle.setAttribute('aria-expanded', 'true');
      console.error('Failed to resume audio context', error);
    });
  } else if (musicVolume > 0) {
    startBackgroundMusic();
  }
}

function updateVolumeReadouts() {
  sfxVolumeInput.value = String(sfxVolume);
  musicVolumeInput.value = String(musicVolume);
  sfxVolumeOutput.value = `${sfxVolume}%`;
  musicVolumeOutput.value = `${musicVolume}%`;
}

function setSfxVolume() {
  if (!audioContext || !sfxMasterGain) return;
  const now = audioContext.currentTime;
  sfxMasterGain.gain.cancelScheduledValues(now);
  sfxMasterGain.gain.setTargetAtTime(sfxVolume / 100, now, 0.035);
}

function trackMusicOscillator(oscillator: OscillatorNode) {
  musicOscillators.push(oscillator);
  oscillator.addEventListener('ended', () => {
    musicOscillators = musicOscillators.filter((active) => active !== oscillator);
  }, { once: true });
}

function playMusicNote(frequency: number, duration: number, type: OscillatorType, volume: number) {
  if (!audioContext || !musicMasterGain) return;
  const start = audioContext.currentTime;
  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  oscillator.type = type;
  oscillator.frequency.value = frequency;
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.9);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(gain);
  gain.connect(musicMasterGain);
  trackMusicOscillator(oscillator);
  oscillator.start(start);
  oscillator.stop(start + duration);
}

function scheduleMusicNote() {
  if (musicVolume === 0 || !audioContext || !musicMasterGain) {
    musicNoteTimer = undefined;
    return;
  }
  const phrase = [110, 146.83, 164.81, 220, 196, 164.81, 146.83, 130.81];
  const note = phrase[musicStep % phrase.length];
  playMusicNote(note, 3.8, 'sine', 0.085);
  if (musicStep % 4 === 0) playMusicNote(note * 2, 2.8, 'triangle', 0.028);
  musicStep += 1;
  musicNoteTimer = window.setTimeout(scheduleMusicNote, 3000);
}

function startBackgroundMusic() {
  if (!audioContext || musicVolume === 0) return;
  if (musicStopTimer !== undefined) {
    window.clearTimeout(musicStopTimer);
    musicStopTimer = undefined;
  }
  if (!musicMasterGain) {
    musicMasterGain = audioContext.createGain();
    musicMasterGain.gain.value = 0.0001;
    musicMasterGain.connect(audioContext.destination);
    for (const [frequency, volume] of [[55, 0.11], [82.41, 0.055], [110, 0.025]]) {
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value = frequency;
      gain.gain.value = volume;
      oscillator.connect(gain);
      gain.connect(musicMasterGain);
      trackMusicOscillator(oscillator);
      oscillator.start();
    }
  }
  const now = audioContext.currentTime;
  musicMasterGain.gain.cancelScheduledValues(now);
  musicMasterGain.gain.setTargetAtTime(0.32 * musicVolume / 100, now, 0.8);
  if (musicNoteTimer === undefined) scheduleMusicNote();
}

function stopBackgroundMusic() {
  if (!audioContext || !musicMasterGain) return;
  if (musicNoteTimer !== undefined) {
    window.clearTimeout(musicNoteTimer);
    musicNoteTimer = undefined;
  }
  const master = musicMasterGain;
  const now = audioContext.currentTime;
  master.gain.cancelScheduledValues(now);
  master.gain.setTargetAtTime(0.0001, now, 0.2);
  musicStopTimer = window.setTimeout(() => {
    if (musicVolume > 0 || musicMasterGain !== master) return;
    for (const oscillator of [...musicOscillators]) oscillator.stop();
    musicOscillators = [];
    master.disconnect();
    musicMasterGain = undefined;
    musicStopTimer = undefined;
  }, 1400);
}

function playSkillSound(skill: WeaponId) {
  if (sfxVolume === 0 || !audioContext || !sfxMasterGain || audioContext.state !== 'running') return;
  const presets: Record<WeaponId, { from: number; to: number; duration: number; type: OscillatorType; volume: number }> = {
    ember: { from: 620, to: 250, duration: 0.11, type: 'triangle', volume: 0.045 },
    lightning: { from: 980, to: 210, duration: 0.2, type: 'sawtooth', volume: 0.035 },
    laser: { from: 1750, to: 420, duration: 0.19, type: 'sine', volume: 0.04 },
    explosion: { from: 150, to: 48, duration: 0.28, type: 'triangle', volume: 0.075 },
    blackhole: { from: 230, to: 64, duration: 0.36, type: 'sine', volume: 0.055 },
    wave: { from: 170, to: 520, duration: 0.26, type: 'triangle', volume: 0.05 },
  };
  const preset = presets[skill];
  const start = audioContext.currentTime;
  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  oscillator.type = preset.type;
  oscillator.frequency.setValueAtTime(preset.from, start);
  oscillator.frequency.exponentialRampToValueAtTime(preset.to, start + preset.duration);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(preset.volume, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + preset.duration);
  oscillator.connect(gain);
  gain.connect(sfxMasterGain);
  oscillator.start(start);
  oscillator.stop(start + preset.duration);
}

function shoot() {
  const target = nearestEnemy(player);
  if (!target) return;
  playSkillSound('ember');
  const tuning = getWeaponTuning('ember', weaponLevels.ember, stats.fireRate);
  const dx = target.x - player.x;
  const dy = target.y - player.y;
  const length = Math.hypot(dx, dy) || 1;
  shots.push({
    x: player.x,
    y: player.y,
    vx: dx / length * 330,
    vy: dy / length * 330,
    radius: (4 + stats.firePower * 2 + tuning.projectileSizeBonus) * WORLD_SCALE,
    damage: stats.damage * 10 * tuning.damageMultiplier,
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
  playSkillSound('lightning');
  const tuning = getWeaponTuning('lightning', weaponLevels.lightning, stats.fireRate);
  const struck = new Set<Enemy>();
  const points: Point[] = [{ x: player.x, y: player.y }];
  let current = first;
  const maximumTargets = getLightningTargetCount(weaponLevels.lightning, chainLevel);
  let targetsHit = 0;
  const hitDamage = stats.damage * 13 * tuning.damageMultiplier;
  while (targetsHit < maximumTargets) {
    current.health -= hitDamage;
    struck.add(current);
    targetsHit += 1;
    points.push({ x: current.x, y: current.y });
    burst(current.x, current.y, '#67e8f9', 7, 75);
    if (current.health <= 0) {
      score += 1;
      burst(current.x, current.y, '#c084fc', 12, 95);
    }
    const next = nearestEnemy(current, struck);
    if (!next) break;
    current = next;
  }
  effects.push({ kind: 'lightning', points, life: 0.22, maxLife: 0.22 });
  enemies = enemies.filter((enemy) => enemy.health > 0);
}

function fireLaser() {
  const target = nearestEnemy(player);
  if (!target) return;
  playSkillSound('laser');
  const dx = target.x - player.x;
  const dy = target.y - player.y;
  const length = Math.hypot(dx, dy) || 1;
  const direction = { x: dx / length, y: dy / length };
  const tuning = getWeaponTuning('laser', weaponLevels.laser, stats.fireRate);
  const range = (540 + tuning.rangeBonus) * WORLD_SCALE;
  const end = { x: player.x + direction.x * range, y: player.y + direction.y * range };
  for (const enemy of enemies) {
    const projection = (enemy.x - player.x) * direction.x + (enemy.y - player.y) * direction.y;
    if (projection < 0 || projection > range) continue;
    const closestX = player.x + direction.x * projection;
    const closestY = player.y + direction.y * projection;
    if (Math.hypot(enemy.x - closestX, enemy.y - closestY) <= enemy.radius + 9 * WORLD_SCALE) {
      enemy.health -= stats.damage * 19 * tuning.damageMultiplier;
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
  const tuning = getWeaponTuning('explosion', weaponLevels.explosion, stats.fireRate);
  shots.push({
    x: player.x,
    y: player.y,
    vx: dx / length * 235,
    vy: dy / length * 235,
    radius: (9 + (stats.firePower - 1) * 2) * WORLD_SCALE,
    damage: stats.damage * 17 * tuning.damageMultiplier,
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
  const tuning = getWeaponTuning('blackhole', weaponLevels.blackhole, stats.fireRate);
  playSkillSound('blackhole');
  shots.push({
    x: player.x,
    y: player.y,
    vx: dx / length * 275,
    vy: dy / length * 275,
    radius: (8 + (stats.firePower - 1) * 2) * WORLD_SCALE,
    damage: stats.damage * 4 * tuning.damageMultiplier,
    life: 2,
    kind: 'blackhole',
    targetX: target.x,
    targetY: target.y,
  });
}

function createBlackHole(x: number, y: number) {
  const level = weaponLevels.blackhole;
  const tuning = getWeaponTuning('blackhole', level, stats.fireRate);
  blackholes.push({
    x,
    y,
    radius: (85 + tuning.radiusBonus) * WORLD_SCALE,
    life: 2 + tuning.durationBonus,
    tickClock: 0.12,
    damage: stats.damage * 6 * tuning.damageMultiplier,
  });
}

function fireWave() {
  const target = nearestEnemy(player);
  if (!target) return;
  playSkillSound('wave');
  const angle = Math.atan2(target.y - player.y, target.x - player.x);
  const level = weaponLevels.wave;
  const tuning = getWeaponTuning('wave', level, stats.fireRate);
  const range = (300 + tuning.rangeBonus) * WORLD_SCALE;
  const halfAngle = 0.85 + tuning.spreadBonus;
  const damage = stats.damage * 18 * tuning.damageMultiplier;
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
  playSkillSound('explosion');
  const explosionTuning = getWeaponTuning('explosion', Math.max(1, weaponLevels.explosion), stats.fireRate);
  const radius = (76 + blastRadiusLevel * 15 + explosionTuning.radiusBonus) * WORLD_SCALE;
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
  const options = getUpgradeOptions({ weaponLevels, statUpgradeLevels, chainLevel, blastRadiusLevel });
  const selectionLimit = Math.min(2, options.length);
  const overlay = showOverlay(`
    <section class="panel upgrade-panel">
      <h2>불꽃을 강화하세요</h2>
      <p>웨이브 ${wave} 종료 · ${options.length}개 중 ${selectionLimit}개를 선택하세요.</p>
      <p class="selection-count" id="selection-count" aria-live="polite">선택 ${0} / ${selectionLimit}</p>
      <div class="cards">
        ${options.map((option) => `
          <button class="upgrade-card upgrade-${option.id.toLowerCase()}" data-upgrade="${option.id}" aria-pressed="false">
            <strong>${option.name}</strong>
            <span>${option.description}</span>
          </button>
        `).join('')}
      </div>
      <div class="main-actions">
        <button id="apply-upgrades" disabled>강화 선택 완료 (${selectionLimit}개)</button>
      </div>
    </section>
  `);
  const selectedIds = new Set<UpgradeId>();
  const selectionCount = overlay.querySelector<HTMLElement>('#selection-count')!;
  const confirmButton = overlay.querySelector<HTMLButtonElement>('#apply-upgrades')!;
  const choiceButtons = Array.from(overlay.querySelectorAll<HTMLButtonElement>('[data-upgrade]'));
  const updateSelectionState = () => {
    selectionCount.textContent = `선택 ${selectedIds.size} / ${selectionLimit}`;
    confirmButton.disabled = selectedIds.size !== selectionLimit;
    for (const button of choiceButtons) {
      const selected = selectedIds.has(button.dataset.upgrade as UpgradeId);
      button.classList.toggle('selected', selected);
      button.setAttribute('aria-pressed', String(selected));
      button.disabled = selectedIds.size === selectionLimit && !selected;
    }
  };
  for (const button of choiceButtons) {
    button.addEventListener('click', () => {
      const id = button.dataset.upgrade as UpgradeId;
      if (selectedIds.has(id)) {
        selectedIds.delete(id);
      } else if (selectedIds.size < selectionLimit) {
        selectedIds.add(id);
      }
      updateSelectionState();
    });
  }
  confirmButton.addEventListener('click', () => {
    if (selectedIds.size !== selectionLimit) return;
    for (const id of selectedIds) {
      if (id === 'ember' || id === 'lightning' || id === 'laser' || id === 'explosion' || id === 'blackhole' || id === 'wave') {
        const nextLevel = weaponLevels[id] === 0 ? 1 + permanentSkillLevels[id] : weaponLevels[id] + 1;
        weaponLevels[id] = Math.min(MAX_SKILL_LEVEL, nextLevel);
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

function endGame() {
  running = false;
  const earnedEmbers = score;
  bankedEmbers += earnedEmbers;
  score = 0;
  localStorage.removeItem('night-ember-save');
  saveProfile();
  showOverlay(`
    <section class="panel">
      <h2>불꽃이 잠들었습니다</h2>
      <p>${wave}웨이브까지 버텼습니다. 이번 판 잔불 ${earnedEmbers}개를 정산해 보유 잔불은 ${bankedEmbers}개입니다.</p>
      <div class="main-actions">
        <button id="retry">다시 도전</button>
        <button id="shop">잔불 상점</button>
        <button id="menu">처음으로</button>
      </div>
    </section>
  `);
  document.querySelector('#retry')?.addEventListener('click', () => startGame(false));
  document.querySelector('#shop')?.addEventListener('click', showAshShop);
  document.querySelector('#menu')?.addEventListener('click', showTitle);
}

function updateHud() {
  healthElement.textContent = `진지 ${Math.ceil(shrineHealth)}/${maxShrineHealth}`;
  waveElement.textContent = `웨이브 ${wave}`;
  difficultyElement.textContent = `난이도 ${DIFFICULTIES[selectedDifficulty].label}`;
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
    shotClock = getWeaponTuning('ember', weaponLevels.ember, stats.fireRate).cooldown;
  }
  if (weaponLevels.lightning > 0 && lightningClock <= 0) {
    fireLightning();
    lightningClock = getWeaponTuning('lightning', weaponLevels.lightning, stats.fireRate).cooldown;
  }
  if (weaponLevels.laser > 0 && laserClock <= 0) {
    fireLaser();
    laserClock = getWeaponTuning('laser', weaponLevels.laser, stats.fireRate).cooldown;
  }
  if (weaponLevels.explosion > 0 && explosionClock <= 0) {
    launchBomb();
    explosionClock = getWeaponTuning('explosion', weaponLevels.explosion, stats.fireRate).cooldown;
  }
  if (weaponLevels.blackhole > 0 && blackholeClock <= 0) {
    launchBlackHoleOrb();
    blackholeClock = getWeaponTuning('blackhole', weaponLevels.blackhole, stats.fireRate).cooldown;
  }
  if (weaponLevels.wave > 0 && waveClock <= 0) {
    fireWave();
    waveClock = getWeaponTuning('wave', weaponLevels.wave, stats.fireRate).cooldown;
  }

  if (spawnClock <= 0) {
    spawnEnemy();
    spawnClock = getEnemySpawnInterval(wave, selectedDifficulty);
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
      shrineHealth -= getShrineContactDamage(enemy.radius, selectedDifficulty);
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
    return;
  }
  if (waveTime <= 0) {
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
  const floor = ctx.createRadialGradient(width * 0.46, height * 0.44, 8, width * 0.5, height * 0.5, Math.max(width, height) * 0.78);
  floor.addColorStop(0, '#28313a');
  floor.addColorStop(0.35, '#1a2229');
  floor.addColorStop(0.72, '#11171d');
  floor.addColorStop(1, '#080d12');
  ctx.fillStyle = floor;
  ctx.fillRect(-20, -20, width + 40, height + 40);

  const floorCenterX = width * 0.5;
  const floorCenterY = height * 0.5;
  ctx.save();
  ctx.translate(floorCenterX, floorCenterY);
  ctx.rotate(-0.12);
  ctx.strokeStyle = 'rgba(181,153,103,.075)';
  ctx.lineWidth = 1;
  for (const radius of [124, 188, 274, 382]) {
    for (let segment = 0; segment < 4; segment++) {
      const start = segment * Math.PI / 2 + 0.12;
      ctx.beginPath();
      ctx.arc(0, 0, radius, start, start + 0.82);
      ctx.stroke();
    }
  }
  ctx.strokeStyle = 'rgba(189,197,186,.045)';
  for (let index = 0; index < 18; index++) {
    const angle = index * Math.PI * 2 / 18 + 0.08;
    const inner = 192 + seeded(index, 6) * 28;
    const outer = 310 + seeded(index, 7) * 170;
    ctx.beginPath();
    ctx.moveTo(Math.cos(angle) * inner, Math.sin(angle) * inner);
    ctx.lineTo(Math.cos(angle + (seeded(index, 8) - 0.5) * 0.025) * outer, Math.sin(angle) * outer);
    ctx.stroke();
  }
  ctx.restore();

  for (let index = 0; index < 42; index++) {
    const x = seeded(index, 9) * width;
    const y = (seeded(index, 10) * height + ambientTime * (2 + seeded(index, 11) * 5)) % height;
    const radius = 0.5 + seeded(index, 12) * 1.1;
    ctx.fillStyle = `rgba(218,190,137,${0.08 + seeded(index, 13) * 0.12})`;
    ctx.beginPath();
    ctx.arc(x + Math.sin(ambientTime * 0.3 + index) * 7, y, radius, 0, Math.PI * 2);
    ctx.fill();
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
    ctx.globalAlpha = 0.34;
    ctx.strokeStyle = '#c4ad7e';
    ctx.lineWidth = Math.max(0.7, ruin.size * 0.035);
    ctx.beginPath();
    if (ruin.kind === 0) {
      ctx.moveTo(-ruin.size * 0.22, -ruin.size * 0.31);
      ctx.lineTo(-ruin.size * 0.06, -ruin.size * 0.02);
      ctx.lineTo(-ruin.size * 0.2, ruin.size * 0.16);
      ctx.lineTo(ruin.size * 0.08, ruin.size * 0.39);
    } else if (ruin.kind === 1) {
      ctx.moveTo(-ruin.size * 0.28, 0);
      ctx.lineTo(ruin.size * 0.24, 0);
      ctx.moveTo(-ruin.size * 0.13, -ruin.size * 0.1);
      ctx.lineTo(ruin.size * 0.14, -ruin.size * 0.1);
    } else {
      ctx.arc(0, 0, ruin.size * 0.16, 0.15, Math.PI * 1.45);
    }
    ctx.stroke();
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
  ctx.strokeStyle = 'rgba(194,154,91,.56)';
  ctx.lineWidth = 3 * WORLD_SCALE;
  ctx.beginPath();
  ctx.arc(0, 0, (68 + Math.sin(ambientTime * 2) * 2) * WORLD_SCALE, 0.18, Math.PI * 1.83);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(156,164,154,.25)';
  ctx.lineWidth = 12 * WORLD_SCALE;
  ctx.beginPath();
  ctx.arc(0, 0, 49 * WORLD_SCALE, 0.1, Math.PI * 1.93);
  ctx.stroke();
  for (let mark = 0; mark < 36; mark++) {
    const angle = mark * Math.PI * 2 / 36;
    const inner = (mark % 3 === 0 ? 56 : 60) * WORLD_SCALE;
    const outer = 66 * WORLD_SCALE;
    ctx.strokeStyle = mark % 3 === 0 ? 'rgba(235,192,117,.64)' : 'rgba(201,184,147,.25)';
    ctx.lineWidth = (mark % 3 === 0 ? 1.5 : 0.7) * WORLD_SCALE;
    ctx.beginPath();
    ctx.moveTo(Math.cos(angle) * inner, Math.sin(angle) * inner);
    ctx.lineTo(Math.cos(angle) * outer, Math.sin(angle) * outer);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(225,189,125,.3)';
  ctx.lineWidth = 1 * WORLD_SCALE;
  ctx.beginPath();
  ctx.arc(0, 0, 40 * WORLD_SCALE, 0.25, Math.PI * 1.75);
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
  ctx.fillStyle = '#202a30';
  ctx.beginPath();
  ctx.moveTo(-42, 20);
  ctx.lineTo(-36, -13);
  ctx.lineTo(-20, -25);
  ctx.lineTo(20, -25);
  ctx.lineTo(36, -13);
  ctx.lineTo(42, 20);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#8d8063';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(211,185,132,.36)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-28, 12); ctx.lineTo(-23, -10); ctx.lineTo(0, -18); ctx.lineTo(23, -10); ctx.lineTo(28, 12);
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
  const idle = Math.sin(ambientTime * 4) * 1.2;
  ctx.fillStyle = 'rgba(0,0,0,.4)';
  ctx.beginPath();
  ctx.ellipse(0, 19, 17, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(218,139,61,.12)';
  ctx.beginPath();
  ctx.arc(0, 1, 25 + Math.sin(ambientTime * 3) * 1.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#171d22';
  ctx.beginPath();
  ctx.moveTo(-8, -4);
  ctx.quadraticCurveTo(-14, 8, -19, 27 + idle);
  ctx.lineTo(-7, 22 + idle * 0.4);
  ctx.lineTo(0, 27 + idle);
  ctx.lineTo(8, 21 + idle * 0.4);
  ctx.lineTo(20, 27 + idle);
  ctx.quadraticCurveTo(14, 7, 8, -5);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#74664c';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#6f4930';
  ctx.beginPath();
  ctx.moveTo(-9, -6);
  ctx.quadraticCurveTo(-13, -20, 0, -23);
  ctx.quadraticCurveTo(13, -20, 10, -5);
  ctx.lineTo(6, 4);
  ctx.lineTo(-7, 4);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#b28a54';
  ctx.lineWidth = 1.3;
  ctx.stroke();
  ctx.fillStyle = '#171513';
  ctx.beginPath();
  ctx.ellipse(0, -10, 7.3, 8.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e5a84b';
  ctx.beginPath();
  ctx.ellipse(2, -10, 2.2, 4.1, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#d0b584';
  ctx.beginPath();
  ctx.moveTo(-9, 3); ctx.lineTo(-5, 16); ctx.lineTo(7, 16); ctx.lineTo(10, 3);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#b69b68';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(9, 2);
  ctx.lineTo(16, 5);
  ctx.lineTo(18, 12);
  ctx.stroke();
  ctx.fillStyle = '#38281b';
  ctx.fillRect(14, 10, 9, 12);
  ctx.strokeStyle = '#c99b54';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(14, 10, 9, 12);
  const lanternGlow = ctx.createRadialGradient(18.5, 15, 1, 18.5, 15, 18);
  lanternGlow.addColorStop(0, 'rgba(255,230,151,.95)');
  lanternGlow.addColorStop(0.22, 'rgba(235,151,64,.55)');
  lanternGlow.addColorStop(1, 'rgba(235,151,64,0)');
  ctx.fillStyle = lanternGlow;
  ctx.beginPath();
  ctx.arc(18.5, 15, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff0b1';
  ctx.beginPath();
  ctx.ellipse(18.5, 15.5, 2, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  for (const enemy of enemies) {
    ctx.save();
    ctx.translate(enemy.x, enemy.y);
    const wobble = Math.sin(ambientTime * 3.2 + enemy.seed) * 2;
    ctx.fillStyle = 'rgba(3,7,18,.42)';
    ctx.beginPath();
    ctx.ellipse(0, enemy.radius * 0.92, enemy.radius * 0.88, enemy.radius * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(137,91,67,.8)';
    ctx.lineWidth = Math.max(1.2, enemy.radius * 0.12);
    ctx.lineCap = 'round';
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(i * enemy.radius * 0.42, enemy.radius * 0.1);
      ctx.quadraticCurveTo(i * enemy.radius * 0.65 + wobble, enemy.radius * 0.75, i * enemy.radius * 0.4, enemy.radius * 1.28);
      ctx.stroke();
    }
    ctx.fillStyle = '#211b20';
    ctx.beginPath();
    ctx.moveTo(-enemy.radius * 0.88, enemy.radius * 0.38);
    ctx.quadraticCurveTo(-enemy.radius * 1.08, -enemy.radius * 0.18, -enemy.radius * 0.55, -enemy.radius * 0.72);
    ctx.lineTo(-enemy.radius * 0.12, -enemy.radius * 1.02);
    ctx.lineTo(enemy.radius * 0.18, -enemy.radius * 0.68);
    ctx.quadraticCurveTo(enemy.radius * 0.88, -enemy.radius * 0.76, enemy.radius * 0.95, 0);
    ctx.quadraticCurveTo(enemy.radius * 0.9, enemy.radius * 0.35, enemy.radius * 0.58, enemy.radius * 0.55);
    ctx.lineTo(enemy.radius * 0.34, enemy.radius * 0.33);
    ctx.lineTo(enemy.radius * 0.12, enemy.radius * 0.68);
    ctx.lineTo(-enemy.radius * 0.14, enemy.radius * 0.42);
    ctx.lineTo(-enemy.radius * 0.48, enemy.radius * 0.72);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#806b56';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(202,174,130,.42)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(-enemy.radius * 0.48, -enemy.radius * 0.56);
    ctx.lineTo(-enemy.radius * 0.16, -enemy.radius * 0.16);
    ctx.lineTo(enemy.radius * 0.12, -enemy.radius * 0.4);
    ctx.stroke();
    ctx.fillStyle = 'rgba(225,142,67,.75)';
    ctx.beginPath();
    ctx.moveTo(-enemy.radius * 0.43, -enemy.radius * 0.16);
    ctx.quadraticCurveTo(0, -enemy.radius * 0.42, enemy.radius * 0.46, -enemy.radius * 0.1);
    ctx.quadraticCurveTo(0, enemy.radius * 0.02, -enemy.radius * 0.43, -enemy.radius * 0.16);
    ctx.fill();
    ctx.fillStyle = '#f5d399';
    ctx.beginPath();
    ctx.ellipse(enemy.radius * 0.04, -enemy.radius * 0.17, enemy.radius * 0.09, enemy.radius * 0.15, 0, 0, Math.PI * 2);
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

audioPanelToggle.addEventListener('click', () => {
  audioPanel.hidden = !audioPanel.hidden;
  audioPanelToggle.setAttribute('aria-expanded', String(!audioPanel.hidden));
});

document.addEventListener('pointerdown', (event) => {
  if (event.target instanceof Node && !audioControls.contains(event.target)) {
    audioPanel.hidden = true;
    audioPanelToggle.setAttribute('aria-expanded', 'false');
  }
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    audioPanel.hidden = true;
    audioPanelToggle.setAttribute('aria-expanded', 'false');
  }
});

sfxVolumeInput.addEventListener('input', () => {
  sfxVolume = Number(sfxVolumeInput.value);
  localStorage.setItem('night-ember-sfx-volume', String(sfxVolume));
  updateVolumeReadouts();
  audioStatus.textContent = '';
  if (sfxMasterGain) setSfxVolume();
});

musicVolumeInput.addEventListener('input', () => {
  musicVolume = Number(musicVolumeInput.value);
  localStorage.setItem('night-ember-music-volume', String(musicVolume));
  updateVolumeReadouts();
  audioStatus.textContent = '';
  if (musicVolume === 0) stopBackgroundMusic();
  else if (audioContext?.state === 'running') startBackgroundMusic();
  else if (audioContext) unlockAudio();
});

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

function loadVolumePreference(key: string, defaultValue: number): number {
  const savedValue = localStorage.getItem(key);
  if (savedValue === null) return defaultValue;
  const parsedValue = Number(savedValue);
  return Number.isFinite(parsedValue) ? Math.round(clamp(parsedValue, 0, 100)) : defaultValue;
}

resize();
loadProfile();
updateVolumeReadouts();
showTitle();
requestAnimationFrame(frame);
