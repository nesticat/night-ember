import { describe, expect, it } from 'vitest';
import { clamp, getUpgradeOptions, applyUpgrade } from './game';

describe('game helpers', () => {
  it('clamps values to bounds', () => {
    expect(clamp(-3, 0, 10)).toBe(0);
    expect(clamp(12, 0, 10)).toBe(10);
  });

  it('returns three upgrade options', () => {
    expect(getUpgradeOptions(1)).toHaveLength(3);
  });

  it('applies selected upgrades', () => {
    const stats = { damage: 1, fireRate: 1.8, speed: 175, firePower: 1 };
    const upgraded = applyUpgrade(stats, 'damage');
    expect(upgraded.damage).toBe(1.25);
  });
});
