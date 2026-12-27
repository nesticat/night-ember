import { describe, expect, it } from 'vitest';
import { clamp, getBasicShotCooldown, getWeaponCooldown, getWeaponTuning, getUpgradeOptions, WAVE_DURATION, MAX_SKILL_LEVEL, applyUpgrade, type UpgradeProgress, type WeaponId } from './game';

describe('game helpers', () => {
  it('clamps values to bounds', () => {
    expect(clamp(-3, 0, 10)).toBe(0);
    expect(clamp(12, 0, 10)).toBe(10);
  });

  it('starts every skill at a half-second cadence and improves cooldown at each level', () => {
    expect(getBasicShotCooldown(1.1)).toBe(0.5);
    expect(getBasicShotCooldown(1.1 * 0.82)).toBeCloseTo(0.41);
    const levelGrowth: Record<WeaponId, keyof ReturnType<typeof getWeaponTuning>> = {
      ember: 'projectileSizeBonus',
      lightning: 'extraTargets',
      laser: 'rangeBonus',
      explosion: 'radiusBonus',
      blackhole: 'durationBonus',
      wave: 'spreadBonus',
    };
    for (const weapon of Object.keys(levelGrowth) as WeaponId[]) {
      for (let level = 1; level < MAX_SKILL_LEVEL; level++) {
        const current = getWeaponTuning(weapon, level);
        const next = getWeaponTuning(weapon, level + 1);
        expect(next.cooldown).toBeLessThan(current.cooldown);
        expect(next.damageMultiplier).toBeGreaterThan(current.damageMultiplier);
        expect(next[levelGrowth[weapon]]).toBeGreaterThan(current[levelGrowth[weapon]]);
      }
    }
  });

  it('keeps every wave at ten seconds', () => {
    expect(WAVE_DURATION).toBe(10);
  });

  it('returns three upgrade options', () => {
    expect(getUpgradeOptions(1)).toHaveLength(3);
  });

  it('offers distinct weapon choices and describes unlocked upgrades', () => {
    const progress: UpgradeProgress = {
      weaponLevels: { ember: 1, lightning: 1, laser: 0, explosion: 0, blackhole: 0, wave: 0 },
      statUpgradeLevels: { damage: 0, fireRate: 0, speed: 0, firePower: 0 },
      chainLevel: 0,
      blastRadiusLevel: 0,
    };
    const options = getUpgradeOptions(4, progress);
    expect(new Set(options.map((option) => option.id)).size).toBe(3);
    const lightningUpgrade = Array.from({ length: 12 }, (_, index) => getUpgradeOptions(index + 1, progress))
      .flat()
      .find((option) => option.id === 'lightning');
    expect(lightningUpgrade?.name).toBe('연쇄 번개 강화');
    expect(getUpgradeOptions(1).map((option) => option.id)).toContain('ember');
    expect(getUpgradeOptions(1).map((option) => option.id)).toContain('lightning');
    expect(getUpgradeOptions(2).map((option) => option.id)).toContain('explosion');
    expect(getUpgradeOptions(2).map((option) => option.id)).toContain('laser');
    expect(getUpgradeOptions(2).map((option) => option.id)).toContain('blackhole');
    expect(getUpgradeOptions(3).map((option) => option.id)).toContain('wave');
    expect(getUpgradeOptions(3).map((option) => option.id)).toContain('chain');
  });

  it('stops offering skills at their cap and provides a continue choice when complete', () => {
    const progress: UpgradeProgress = {
      weaponLevels: { ember: MAX_SKILL_LEVEL, lightning: MAX_SKILL_LEVEL, laser: MAX_SKILL_LEVEL, explosion: MAX_SKILL_LEVEL, blackhole: MAX_SKILL_LEVEL, wave: MAX_SKILL_LEVEL },
      statUpgradeLevels: { damage: MAX_SKILL_LEVEL, fireRate: MAX_SKILL_LEVEL, speed: MAX_SKILL_LEVEL, firePower: MAX_SKILL_LEVEL },
      chainLevel: MAX_SKILL_LEVEL,
      blastRadiusLevel: MAX_SKILL_LEVEL,
    };
    expect(getUpgradeOptions(1, progress)).toEqual([
      { id: 'continue', name: '모든 기술 완성', description: '모든 기술이 최대 레벨입니다. 다음 웨이브로 진행합니다.' },
    ]);
  });

  it('applies selected upgrades', () => {
    const stats = { damage: 1, fireRate: 1.8, speed: 175, firePower: 1 };
    const upgraded = applyUpgrade(stats, 'damage');
    expect(upgraded.damage).toBe(1.25);
    expect(applyUpgrade(stats, 'firePower').firePower).toBeCloseTo(1.18);
  });
});
