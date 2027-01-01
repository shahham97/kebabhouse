import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SPEND_REWARD_CONFIG,
  evaluateSpendRewardProgress,
  parseSpendRewardConfig,
  resolveSpendRewardStatus,
} from '@/lib/spend-reward';

describe('spend-reward engine', () => {
  it('defaults to DISABLED so live site behavior is untouched until configured', () => {
    const cfg = parseSpendRewardConfig(undefined);
    expect(cfg).toEqual(DEFAULT_SPEND_REWARD_CONFIG);
    expect(resolveSpendRewardStatus(cfg)).toBe('DISABLED');
    expect(evaluateSpendRewardProgress(cfg, 10000).active).toBe(false);
  });

  it('evaluates COMING_SOON, LIVE, and EXPIRED schedule windows accurately', () => {
    const now = new Date('2027-01-01T12:00:00Z');
    const base = {
      enabled: true,
      rewardVariantId: 'var-garlic-bread',
      minSpendCents: 5000,
    };

    expect(
      resolveSpendRewardStatus(
        {
          ...base,
          startsAt: '2027-01-01T13:00:00Z',
          endsAt: '2027-01-02T13:00:00Z',
        },
        now
      )
    ).toBe('COMING_SOON');

    expect(
      resolveSpendRewardStatus(
        {
          ...base,
          startsAt: '2027-01-01T11:00:00Z',
          endsAt: '2027-01-02T11:00:00Z',
        },
        now
      )
    ).toBe('LIVE');

    expect(
      resolveSpendRewardStatus(
        {
          ...base,
          startsAt: '2026-12-30T00:00:00Z',
          endsAt: '2027-01-01T11:59:59Z',
        },
        now
      )
    ).toBe('EXPIRED');
  });

  it('tracks threshold progress and unlocks exactly at minSpendCents', () => {
    const cfg = parseSpendRewardConfig({
      enabled: true,
      rewardVariantId: 'var-garlic-bread',
      minSpendCents: 5000,
      claimMode: 'AUTO_ADD',
      title: 'Spend $50 & Get Free Garlic Bread',
    });

    const below = evaluateSpendRewardProgress(cfg, 3000);
    expect(below.active).toBe(true);
    expect(below.qualified).toBe(false);
    expect(below.remainingCents).toBe(2000);
    expect(below.progressPct).toBe(60);

    const exact = evaluateSpendRewardProgress(cfg, 5000);
    expect(exact.active).toBe(true);
    expect(exact.qualified).toBe(true);
    expect(exact.remainingCents).toBe(0);
    expect(exact.progressPct).toBe(100);
  });
});
