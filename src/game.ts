export interface Stats {
  damage: number;
  fireRate: number;
  speed: number;
  firePower: number;
}

export type StatUpgradeId = 'damage' | 'fireRate' | 'speed' | 'firePower';
export type UpgradeId = StatUpgradeId | 'lightning' | 'laser' | 'explosion' | 'chain' | 'blastRadius';
export type WeaponLevels = Pick<Record<UpgradeId, number>, 'lightning' | 'laser' | 'explosion'>;
export type StatUpgradeLevels = Record<StatUpgradeId, number>;

export const WAVE_DURATION = 10;

export interface Upgrade {
  id: UpgradeId;
  name: string;
  description: string;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function getBasicShotCooldown(fireRate: number): number {
  return fireRate / 2;
}

export function getUpgradeOptions(wave: number, levels: WeaponLevels = { lightning: 0, laser: 0, explosion: 0 }): Upgrade[] {
  const options: Upgrade[] = [
    { id: 'damage', name: '달궈진 불꽃', description: '공격 피해가 25% 증가합니다.' },
    { id: 'fireRate', name: '빠른 손짓', description: '공격 속도가 18% 증가합니다.' },
    { id: 'speed', name: '바람의 자취', description: '이동 속도가 18 증가합니다.' },
    { id: 'firePower', name: '확산 불씨', description: '발사체 크기와 위력이 증가합니다.' },
    { id: 'lightning', name: levels.lightning ? '연쇄 번개 강화' : '폭풍의 사슬', description: levels.lightning ? '번개 피해와 연쇄 범위가 증가합니다.' : '적을 타격하고 가까운 적에게 최대 4회 번집니다.' },
    { id: 'laser', name: levels.laser ? '심판 광선 강화' : '새벽의 광선', description: levels.laser ? '레이저 피해와 사거리가 증가합니다.' : '가장 가까운 적을 관통하는 레이저를 발사합니다.' },
    { id: 'explosion', name: levels.explosion ? '잿불 폭발 강화' : '잿불 폭탄', description: levels.explosion ? '폭발 피해와 범위가 증가합니다.' : '폭탄을 던져 주변 적에게 광역 피해를 줍니다.' },
    { id: 'chain', name: '폭풍의 도약', description: '번개가 한 번 더 연쇄됩니다.' },
    { id: 'blastRadius', name: '불씨 확산', description: '폭발 범위가 20% 넓어집니다.' },
  ];
  const offset = (wave * 3) % options.length;
  return [options[offset], options[(offset + 1) % options.length], options[(offset + 2) % options.length]];
}

export function applyUpgrade(stats: Stats, id: StatUpgradeId): Stats {
  if (id === 'damage') return { ...stats, damage: stats.damage * 1.25 };
  if (id === 'fireRate') return { ...stats, fireRate: stats.fireRate * 0.82 };
  if (id === 'speed') return { ...stats, speed: stats.speed + 18 };
  return { ...stats, firePower: stats.firePower + 0.18 };
}
