import { describe, expect, it } from 'vitest';
import { clamp, getUpgradeOptions, applyUpgrade, type WeaponLevels } from './game';

describe('game helpers', () => {
  it('clamps values to bounds', () => {
    expect(clamp(-3, 0, 10)).toBe(0);
    expect(clamp(12, 0, 10)).toBe(10);
  });

  it('returns three upgrade options', () => {
    expect(getUpgradeOptions(1)).toHaveLength(3);
  });

  it('offers distinct weapon choices and describes unlocked upgrades', () => {
    const levels: WeaponLevels = { lightning: 1, laser: 0, explosion: 0 };
    const options = getUpgradeOptions(4, levels);
    expect(new Set(options.map((option) => option.id)).size).toBe(3);
    expect(getUpgradeOptions(1, levels).find((option) => option.id === 'lightning')?.name).toBe('연쇄 번개 강화');
    expect(getUpgradeOptions(1).map((option) => option.id)).toContain('laser');
    expect(getUpgradeOptions(2).map((option) => option.id)).toContain('explosion');
    expect(getUpgradeOptions(2).map((option) => option.id)).toContain('chain');
  });

  it('applies selected upgrades', () => {
    const stats = { damage: 1, fireRate: 1.8, speed: 175, firePower: 1 };
    const upgraded = applyUpgrade(stats, 'damage');
    expect(upgraded.damage).toBe(1.25);
  });
});
