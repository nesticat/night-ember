export interface Stats {
  damage: number;
  fireRate: number;
  speed: number;
  firePower: number;
}

export type StatUpgradeId = 'damage' | 'fireRate' | 'speed' | 'firePower';
export type WeaponId = 'ember' | 'lightning' | 'laser' | 'explosion' | 'blackhole' | 'wave';
export type DifficultyId = 'low' | 'medium' | 'high';
export type UpgradeId = StatUpgradeId | WeaponId | 'chain' | 'blastRadius' | 'continue';
export type WeaponLevels = Record<WeaponId, number>;
export type StatUpgradeLevels = Record<StatUpgradeId, number>;

export const WAVE_DURATION = 10;
export const MAX_SKILL_LEVEL = 5;
export const UPGRADE_CHOICE_COUNT = 5;
export const BASE_SHRINE_HEALTH = 70;
export const MAX_SHRINE_HEALTH_UPGRADES = 8;
export const MAX_PERMANENT_SKILL_LEVELS = MAX_SKILL_LEVEL - 1;
export const DEFAULT_DIFFICULTY: DifficultyId = 'low';
export const DIFFICULTIES: Record<DifficultyId, {
  label: string;
  description: string;
  enemyHealth: number;
  enemySpeed: number;
  spawnInterval: number;
  shrineDamage: number;
}> = {
  low: { label: '하', description: '기존 적 능력치 · 출현 수 2배', enemyHealth: 1, enemySpeed: 1, spawnInterval: 1, shrineDamage: 1 },
  medium: { label: '중', description: '적 체력·속도·출현 빈도 증가', enemyHealth: 1.3, enemySpeed: 1.12, spawnInterval: 0.9, shrineDamage: 1.2 },
  high: { label: '상', description: '강한 적이 더 자주 몰려옵니다', enemyHealth: 1.65, enemySpeed: 1.25, spawnInterval: 0.78, shrineDamage: 1.45 },
};

export interface UpgradeProgress {
  weaponLevels: WeaponLevels;
  statUpgradeLevels: StatUpgradeLevels;
  chainLevel: number;
  blastRadiusLevel: number;
}

export interface Upgrade {
  id: UpgradeId;
  name: string;
  description: string;
}

export interface WeaponTuning {
  cooldown: number;
  damageMultiplier: number;
  projectileSizeBonus: number;
  extraTargets: number;
  rangeBonus: number;
  radiusBonus: number;
  durationBonus: number;
  spreadBonus: number;
}

const WEAPON_GROWTH: Record<WeaponId, Omit<WeaponTuning, 'cooldown' | 'damageMultiplier'> & { damagePerLevel: number }> = {
  ember: { damagePerLevel: 0.18, projectileSizeBonus: 0.8, extraTargets: 0, rangeBonus: 0, radiusBonus: 0, durationBonus: 0, spreadBonus: 0 },
  lightning: { damagePerLevel: 0.22, projectileSizeBonus: 0, extraTargets: 1, rangeBonus: 0, radiusBonus: 0, durationBonus: 0, spreadBonus: 0 },
  laser: { damagePerLevel: 0.25, projectileSizeBonus: 0, extraTargets: 0, rangeBonus: 65, radiusBonus: 0, durationBonus: 0, spreadBonus: 0 },
  explosion: { damagePerLevel: 0.24, projectileSizeBonus: 0, extraTargets: 0, rangeBonus: 0, radiusBonus: 10, durationBonus: 0, spreadBonus: 0 },
  blackhole: { damagePerLevel: 0.22, projectileSizeBonus: 0, extraTargets: 0, rangeBonus: 0, radiusBonus: 12, durationBonus: 0.1, spreadBonus: 0 },
  wave: { damagePerLevel: 0.2, projectileSizeBonus: 0, extraTargets: 0, rangeBonus: 60, radiusBonus: 0, durationBonus: 0, spreadBonus: 5 * Math.PI / 180 },
};

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function getBasicShotCooldown(fireRate: number): number {
  return getWeaponCooldown(1, fireRate);
}

export function getWeaponCooldown(level: number, fireRate = 1.1): number {
  const clampedLevel = Math.floor(clamp(level, 1, MAX_SKILL_LEVEL));
  return 0.5 * (fireRate / 1.1) * 0.93 ** (clampedLevel - 1);
}

export function getWeaponTuning(id: WeaponId, level: number, fireRate = 1.1): WeaponTuning {
  const steps = Math.floor(clamp(level, 1, MAX_SKILL_LEVEL)) - 1;
  const growth = WEAPON_GROWTH[id];
  return {
    cooldown: getWeaponCooldown(level, fireRate),
    damageMultiplier: 1 + steps * growth.damagePerLevel,
    projectileSizeBonus: steps * growth.projectileSizeBonus,
    extraTargets: steps * growth.extraTargets,
    rangeBonus: steps * growth.rangeBonus,
    radiusBonus: steps * growth.radiusBonus,
    durationBonus: steps * growth.durationBonus,
    spreadBonus: steps * growth.spreadBonus,
  };
}

export function getLightningTargetCount(weaponLevel: number, chainLevel: number): number {
  const extraChainTargets = Math.floor(clamp(chainLevel, 0, MAX_SKILL_LEVEL));
  return 3 + extraChainTargets + getWeaponTuning('lightning', weaponLevel).extraTargets;
}

export function getMaxShrineHealth(upgradeLevel: number): number {
  const upgrades = Math.floor(clamp(upgradeLevel, 0, MAX_SHRINE_HEALTH_UPGRADES));
  return BASE_SHRINE_HEALTH + upgrades * 10;
}

export function getShrineHealthUpgradeCost(upgradeLevel: number): number {
  return 20 + Math.floor(clamp(upgradeLevel, 0, MAX_SHRINE_HEALTH_UPGRADES)) * 15;
}

export function getPermanentSkillUpgradeCost(skillLevel: number): number {
  return 15 + Math.floor(clamp(skillLevel, 0, MAX_PERMANENT_SKILL_LEVELS)) * 20;
}

export function getShrineContactDamage(enemyRadius: number, difficulty: DifficultyId): number {
  return enemyRadius * 0.75 * DIFFICULTIES[difficulty].shrineDamage;
}

export function getEnemySpawnInterval(wave: number, difficulty: DifficultyId): number {
  return Math.max(0.08, (0.72 - wave * 0.035) * 0.5 * DIFFICULTIES[difficulty].spawnInterval);
}

export function getUpgradeOptions(progress: UpgradeProgress = {
  weaponLevels: { ember: 0, lightning: 0, laser: 0, explosion: 0, blackhole: 0, wave: 0 },
  statUpgradeLevels: { damage: 0, fireRate: 0, speed: 0, firePower: 0 },
  chainLevel: 0,
  blastRadiusLevel: 0,
}, choiceCount = UPGRADE_CHOICE_COUNT, random: () => number = Math.random): Upgrade[] {
  const options: Upgrade[] = [
    { id: 'damage', name: '달궈진 불꽃', description: '공격 피해가 25% 증가합니다.' },
    { id: 'fireRate', name: '빠른 손짓', description: '공격 속도가 18% 증가합니다.' },
    { id: 'speed', name: '바람의 자취', description: '이동 속도가 18 증가합니다.' },
    { id: 'firePower', name: '확산 불씨', description: '발사체 크기가 증가합니다.' },
    { id: 'ember', name: progress.weaponLevels.ember ? '불씨 탄환 강화' : '불씨 탄환', description: progress.weaponLevels.ember ? '탄환 피해와 크기가 증가하고 공격 간격이 짧아집니다.' : '자동 조준하는 기본 탄환을 해금합니다.' },
    { id: 'lightning', name: progress.weaponLevels.lightning ? '연쇄 번개 강화' : '폭풍의 사슬', description: progress.weaponLevels.lightning ? '번개 피해와 연쇄 타격 수가 증가합니다.' : '거리 제한 없이 적을 타격하고 가장 가까운 적에게 번집니다.' },
    { id: 'laser', name: progress.weaponLevels.laser ? '심판 광선 강화' : '새벽의 광선', description: progress.weaponLevels.laser ? '레이저 피해와 사거리가 증가합니다.' : '일직선의 적을 관통하는 레이저를 해금합니다.' },
    { id: 'explosion', name: progress.weaponLevels.explosion ? '잿불 폭발 강화' : '잿불 폭탄', description: progress.weaponLevels.explosion ? '폭발 피해와 범위가 증가합니다.' : '주변 적에게 피해를 주는 폭탄을 해금합니다.' },
    { id: 'blackhole', name: progress.weaponLevels.blackhole ? '심연의 소용돌이 강화' : '심연의 소용돌이', description: progress.weaponLevels.blackhole ? '블랙홀의 피해·범위·발동 간격이 강화됩니다.' : '명중 위치에 2초간 적을 태우는 블랙홀을 만듭니다.' },
    { id: 'wave', name: progress.weaponLevels.wave ? '파동술 강화' : '파동술', description: progress.weaponLevels.wave ? '파동의 피해·범위·발동 간격이 강화됩니다.' : '전방 넓은 범위의 적을 한 번에 공격합니다.' },
    { id: 'chain', name: '폭풍의 도약', description: '번개가 한 번 더 연쇄됩니다.' },
    { id: 'blastRadius', name: '불씨 확산', description: '폭발 반경이 10.5만큼 증가합니다.' },
  ];
  const available = options.filter((option) => {
    if (option.id === 'ember' || option.id === 'lightning' || option.id === 'laser' || option.id === 'explosion' || option.id === 'blackhole' || option.id === 'wave') {
      return progress.weaponLevels[option.id] < MAX_SKILL_LEVEL;
    }
    if (option.id === 'damage' || option.id === 'fireRate' || option.id === 'speed' || option.id === 'firePower') {
      return progress.statUpgradeLevels[option.id] < MAX_SKILL_LEVEL;
    }
    if (option.id === 'chain') return progress.chainLevel < MAX_SKILL_LEVEL;
    return progress.blastRadiusLevel < MAX_SKILL_LEVEL;
  });
  if (available.length === 0) {
    return [{ id: 'continue', name: '모든 기술 완성', description: '모든 기술이 최대 레벨입니다. 다음 웨이브로 진행합니다.' }];
  }
  if (available.length <= choiceCount) return available;
  const shuffled = [...available];
  for (let index = 0; index < choiceCount; index++) {
    const swapIndex = index + Math.floor(random() * (shuffled.length - index));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }
  return shuffled.slice(0, choiceCount);
}

export function applyUpgrade(stats: Stats, id: StatUpgradeId): Stats {
  if (id === 'damage') return { ...stats, damage: stats.damage * 1.25 };
  if (id === 'fireRate') return { ...stats, fireRate: stats.fireRate * 0.82 };
  if (id === 'speed') return { ...stats, speed: stats.speed + 18 };
  return { ...stats, firePower: stats.firePower + 0.18 };
}
