export interface Stats {
  damage: number;
  fireRate: number;
  speed: number;
  firePower: number;
}

export type UpgradeId = 'damage' | 'fireRate' | 'speed' | 'firePower';

export interface Upgrade {
  id: UpgradeId;
  name: string;
  description: string;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function getUpgradeOptions(wave: number): Upgrade[] {
  const options: Upgrade[] = [
    { id: 'damage', name: '달궈진 불꽃', description: '공격 피해가 25% 증가합니다.' },
    { id: 'fireRate', name: '빠른 손짓', description: '공격 속도가 18% 증가합니다.' },
    { id: 'speed', name: '바람의 자취', description: '이동 속도가 18 증가합니다.' },
    { id: 'firePower', name: '확산 불씨', description: '발사체 크기와 위력이 증가합니다.' },
  ];
  const offset = (wave * 3) % options.length;
  return [options[offset], options[(offset + 1) % options.length], options[(offset + 3) % options.length]];
}

export function applyUpgrade(stats: Stats, id: UpgradeId): Stats {
  if (id === 'damage') return { ...stats, damage: stats.damage * 1.25 };
  if (id === 'fireRate') return { ...stats, fireRate: stats.fireRate * 0.82 };
  if (id === 'speed') return { ...stats, speed: stats.speed + 18 };
  return { ...stats, firePower: stats.firePower + 0.18 };
}
