import { describe, it, expect, afterEach } from 'vitest';
import {
  studyConfig,
  dimensions,
  dimension,
  dayBoundary,
  onboardingSteps,
  language,
  primaryRedirectUrl,
  experimentID,
  accounts,
  questionnaire,
  dayRestriction,
} from './appConfig';

// vitest.setup.js provides the real config/config.json as GLOBALS; these
// tests swap it per-assertion to prove every getter reads lazily, per call
const realGlobals = globalThis.GLOBALS;
afterEach(() => {
  globalThis.GLOBALS = realGlobals;
});

describe('appConfig', () => {
  it('returns the live config values', () => {
    expect(studyConfig()).toBe(realGlobals.DATA);
    expect(dimensions()).toBe(realGlobals.DATA.timeline);
    expect(dimension(0)).toBe(realGlobals.DATA.timeline[0]);
    expect(dayBoundary()).toBe(realGlobals.DATA.day_boundary);
    expect(onboardingSteps()).toBe(realGlobals.DATA.instructions);
    expect(language()).toBe(realGlobals.DATA.general.language);
    expect(primaryRedirectUrl()).toBe(realGlobals.DATA.general.primary_redirect_url);
  });

  it('reads per call, not at module evaluation', () => {
    globalThis.GLOBALS = { DATA: { day_boundary: '05:30' } };
    expect(dayBoundary()).toBe('05:30');
  });

  it('tolerates a missing GLOBALS without throwing', () => {
    globalThis.GLOBALS = undefined;
    expect(studyConfig()).toBeUndefined();
    expect(dimensions()).toEqual([]);
    expect(dimension(0)).toBeUndefined();
    expect(dayBoundary()).toBeUndefined();
    expect(onboardingSteps()).toEqual([]);
    expect(language()).toBeUndefined();
    expect(primaryRedirectUrl()).toBeUndefined();
    expect(experimentID()).toBeUndefined();
    expect(accounts()).toEqual({ enabled: false, backendUrl: '' });
  });

  it('experimentID() reads the study id from the live config', () => {
    globalThis.GLOBALS = { DATA: { general: { experimentID: 'mumtime' } } };
    expect(experimentID()).toBe('mumtime');
  });

  it('accounts() mirrors getAccounts over the live config', () => {
    globalThis.GLOBALS = {
      DATA: { general: { server_accounts: true, backend_url: 'https://api.example.org/' } },
    };
    expect(accounts()).toEqual({ enabled: true, backendUrl: 'https://api.example.org' });
  });

  describe('questionnaire (ADR 0012)', () => {
    const general = (extra) => {
      globalThis.GLOBALS = { DATA: { general: extra } };
    };
    const on = { server_accounts: true, backend_url: 'https://api.example.org' };

    it('is null when the config names none', () => {
      expect(questionnaire()).toBeNull();
      general(on);
      expect(questionnaire()).toBeNull();
    });

    it('is its url when accounts are on', () => {
      general({ ...on, questionnaire: { url: 'https://q.example.org/' } });
      expect(questionnaire()).toEqual({ url: 'https://q.example.org/' });
    });

    it.each([
      ['accounts off', { questionnaire: { url: 'https://q.example.org/' } }],
      ['no url', { ...on, questionnaire: {} }],
      ['an empty url', { ...on, questionnaire: { url: '' } }],
    ])('is null with %s', (_, extra) => {
      general(extra);
      expect(questionnaire()).toBeNull();
    });
  });

  // epic #294
  describe('dayRestriction', () => {
    const withRestriction = (restriction) => {
      globalThis.GLOBALS = {
        DATA: { ...realGlobals.DATA, general: { ...realGlobals.DATA.general, ...restriction } },
      };
    };

    it('is null when the config has none, which is the committed config', () => {
      expect(dayRestriction()).toBeNull();
    });

    it('is null for mode any, so any and absent cannot be told apart by callers', () => {
      withRestriction({ day_restriction: { mode: 'any' } });
      expect(dayRestriction()).toBeNull();
    });

    it.each([
      [{ mode: 'fixed', fixed_days: ['2026-03-10', '2026-03-14'] }],
      [{ mode: 'weekday_weekend', cutoff_date: '2026-04-30' }],
    ])('is the restriction itself for %j', (restriction) => {
      withRestriction({ day_restriction: restriction });
      expect(dayRestriction()).toBe(restriction);
    });

    it('tolerates a missing GLOBALS', () => {
      globalThis.GLOBALS = undefined;
      expect(dayRestriction()).toBeNull();
    });
  });
});
