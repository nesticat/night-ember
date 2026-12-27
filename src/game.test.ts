import { describe, expect, it } from 'vitest';
import { BASE_SHRINE_HEALTH, clamp, DEFAULT_DIFFICULTY, DIFFICULTIES, getBasicShotCooldown, getEnemySpawnInterval, getLightningTargetCount, getMaxShrineHealth, getPermanentSkillUpgradeCost, getShrineContactDamage, getShrineHealthUpgradeCost, getWeaponTuning, getUpgradeOptions, UPGRADE_CHOICE_COUNT, WAVE_DURATION, MAX_PERMANENT_SKILL_LEVELS, MAX_SHRINE_HEALTH_UPGRADES, MAX_SKILL_LEVEL, applyUpgrade, type UpgradeProgress, type WeaponId } from './game';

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

  it('adds one lightning target at each weapon level', () => {
    expect(getLightningTargetCount(1, 0)).toBe(3);
    for (let level = 1; level < MAX_SKILL_LEVEL; level++) {
      expect(getLightningTargetCount(level + 1, 0)).toBe(getLightningTargetCount(level, 0) + 1);
    }
    expect(getLightningTargetCount(5, 2)).toBe(9);
  });

  it('keeps every wave at ten seconds', () => {
    expect(WAVE_DURATION).toBe(10);
  });

  it('returns five distinct upgrade options', () => {
    const options = getUpgradeOptions();
    expect(UPGRADE_CHOICE_COUNT).toBe(5);
    expect(options).toHaveLength(5);
    expect(new Set(options.map((option) => option.id)).size).toBe(5);
  });

  it('randomizes which eligible upgrades appear among the five choices', () => {
    const firstEligible = getUpgradeOptions(undefined, UPGRADE_CHOICE_COUNT, () => 0);
    const lastEligible = getUpgradeOptions(undefined, UPGRADE_CHOICE_COUNT, () => 0.999);
    expect(firstEligible.map((option) => option.id)).not.toEqual(lastEligible.map((option) => option.id));
    expect(new Set(firstEligible.map((option) => option.id)).size).toBe(UPGRADE_CHOICE_COUNT);
    expect(new Set(lastEligible.map((option) => option.id)).size).toBe(UPGRADE_CHOICE_COUNT);
  });

  it('uses the existing balance as low difficulty and scales higher difficulties', () => {
    expect(DEFAULT_DIFFICULTY).toBe('low');
    expect(DIFFICULTIES.low.enemyHealth).toBe(1);
    expect(DIFFICULTIES.low.enemySpeed).toBe(1);
    expect(DIFFICULTIES.medium.enemyHealth).toBeGreaterThan(DIFFICULTIES.low.enemyHealth);
    expect(DIFFICULTIES.high.spawnInterval).toBeLessThan(DIFFICULTIES.medium.spawnInterval);
    expect(DIFFICULTIES.high.shrineDamage).toBeGreaterThan(DIFFICULTIES.medium.shrineDamage);
    expect(getEnemySpawnInterval(1, DEFAULT_DIFFICULTY)).toBeCloseTo((0.72 - 0.035) / 2);
    expect(getEnemySpawnInterval(1, 'high')).toBeLessThan(getEnemySpawnInterval(1, 'low'));
  });

  it('sets shrine health and permanent upgrade costs within their progression caps', () => {
    expect(BASE_SHRINE_HEALTH).toBe(70);
    expect(getMaxShrineHealth(0)).toBe(70);
    expect(getMaxShrineHealth(1)).toBe(80);
    expect(getMaxShrineHealth(MAX_SHRINE_HEALTH_UPGRADES)).toBe(150);
    expect(getMaxShrineHealth(MAX_SHRINE_HEALTH_UPGRADES + 1)).toBe(150);
    expect(getShrineHealthUpgradeCost(0)).toBe(20);
    expect(getShrineHealthUpgradeCost(MAX_SHRINE_HEALTH_UPGRADES)).toBe(140);
    expect(getPermanentSkillUpgradeCost(0)).toBe(15);
    expect(getPermanentSkillUpgradeCost(MAX_PERMANENT_SKILL_LEVELS)).toBe(95);
  });

  it('applies shrine contact damage once per collision with difficulty scaling', () => {
    expect(getShrineContactDamage(10, 'low')).toBe(7.5);
    expect(getShrineContactDamage(10, 'medium')).toBeGreaterThan(7.5);
    expect(getShrineContactDamage(10, 'high')).toBeGreaterThan(getShrineContactDamage(10, 'medium'));
  });

  it('offers distinct weapon choices and describes unlocked upgrades', () => {
    const progress: UpgradeProgress = {
      weaponLevels: { ember: 1, lightning: 1, laser: 0, explosion: 0, blackhole: 0, wave: 0 },
      statUpgradeLevels: { damage: 0, fireRate: 0, speed: 0, firePower: 0 },
      chainLevel: 0,
      blastRadiusLevel: 0,
    };
    const options = getUpgradeOptions(progress, 100);
    expect(new Set(options.map((option) => option.id)).size).toBe(options.length);
    const lightningUpgrade = options.find((option) => option.id === 'lightning');
    expect(lightningUpgrade?.name).toBe('연쇄 번개 강화');
    expect(getUpgradeOptions(undefined, 100).map((option) => option.id)).toContain('ember');
    expect(getUpgradeOptions(undefined, 100).map((option) => option.id)).toContain('lightning');
    expect(getUpgradeOptions(undefined, 100).map((option) => option.id)).toContain('explosion');
    expect(getUpgradeOptions(undefined, 100).map((option) => option.id)).toContain('laser');
    expect(getUpgradeOptions(undefined, 100).map((option) => option.id)).toContain('blackhole');
    expect(getUpgradeOptions(undefined, 100).map((option) => option.id)).toContain('wave');
    expect(getUpgradeOptions(undefined, 100).map((option) => option.id)).toContain('chain');
  });

  it('stops offering skills at their cap and provides a continue choice when complete', () => {
    const progress: UpgradeProgress = {
      weaponLevels: { ember: MAX_SKILL_LEVEL, lightning: MAX_SKILL_LEVEL, laser: MAX_SKILL_LEVEL, explosion: MAX_SKILL_LEVEL, blackhole: MAX_SKILL_LEVEL, wave: MAX_SKILL_LEVEL },
      statUpgradeLevels: { damage: MAX_SKILL_LEVEL, fireRate: MAX_SKILL_LEVEL, speed: MAX_SKILL_LEVEL, firePower: MAX_SKILL_LEVEL },
      chainLevel: MAX_SKILL_LEVEL,
      blastRadiusLevel: MAX_SKILL_LEVEL,
    };
    expect(getUpgradeOptions(progress)).toEqual([
      { id: 'continue', name: '모든 기술 완성', description: '모든 기술이 최대 레벨입니다. 다음 웨이브로 진행합니다.' },
    ]);
  });

  it('returns the remaining choices when fewer than five upgrades are available', () => {
    const progress: UpgradeProgress = {
      weaponLevels: { ember: MAX_SKILL_LEVEL - 1, lightning: MAX_SKILL_LEVEL, laser: MAX_SKILL_LEVEL, explosion: MAX_SKILL_LEVEL, blackhole: MAX_SKILL_LEVEL, wave: MAX_SKILL_LEVEL },
      statUpgradeLevels: { damage: MAX_SKILL_LEVEL, fireRate: MAX_SKILL_LEVEL, speed: MAX_SKILL_LEVEL, firePower: MAX_SKILL_LEVEL },
      chainLevel: MAX_SKILL_LEVEL,
      blastRadiusLevel: MAX_SKILL_LEVEL,
    };
    expect(getUpgradeOptions(progress).map((option) => option.id)).toEqual(['ember']);
  });

  it('applies selected upgrades', () => {
    const stats = { damage: 1, fireRate: 1.8, speed: 175, firePower: 1 };
    const upgraded = applyUpgrade(stats, 'damage');
    expect(upgraded.damage).toBe(1.25);
    expect(applyUpgrade(stats, 'firePower').firePower).toBeCloseTo(1.18);
  });
});
