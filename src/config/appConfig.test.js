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
  loginBranding,
  dayRestriction,
  diaryDays,
  redirectAfterDay,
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

  // #358
  describe('loginBranding', () => {
    const login = (value) => {
      globalThis.GLOBALS = { DATA: { general: { login: value } } };
    };
    const logo = 'https://example.org/logo.png';

    it('is null when the config names none, or an empty login', () => {
      expect(loginBranding()).toBeNull();
      login({});
      expect(loginBranding()).toBeNull();
      login('logo');
      expect(loginBranding()).toBeNull();
    });

    it('returns the welcome text alone', () => {
      login({ welcome_text: 'Welcome to the study.' });
      expect(loginBranding()).toEqual({ welcomeText: 'Welcome to the study.', logo: null });
    });

    it('returns the logo with its alt text', () => {
      login({ logo, logo_alt: ' Study logo ' });
      expect(loginBranding()).toEqual({
        welcomeText: null,
        logo: { src: logo, alt: 'Study logo' },
      });
    });

    it('returns both', () => {
      login({ welcome_text: 'Hello', logo, logo_alt: 'Logo' });
      expect(loginBranding()).toEqual({ welcomeText: 'Hello', logo: { src: logo, alt: 'Logo' } });
    });

    it.each([
      ['no alt text', { logo }],
      ['blank alt text', { logo, logo_alt: '  ' }],
      ['an http address', { logo: 'http://example.org/l.png', logo_alt: 'Logo' }],
      ['a script address', { logo: 'javascript:alert(1)', logo_alt: 'Logo' }],
      ['a non-string', { logo: 5, logo_alt: 'Logo' }],
    ])('drops the logo with %s, keeping the text', (_, extra) => {
      login({ welcome_text: 'Hello', ...extra });
      expect(loginBranding()).toEqual({ welcomeText: 'Hello', logo: null });
    });

    it('is null when only an unusable logo is set', () => {
      login({ logo: 'javascript:alert(1)', logo_alt: 'Logo' });
      expect(loginBranding()).toBeNull();
      login({ welcome_text: '   ' });
      expect(loginBranding()).toBeNull();
    });

    it('does not turn the welcome text into markup', () => {
      login({ welcome_text: '<img src=x onerror=alert(1)>' });
      expect(loginBranding().welcomeText).toBe('<img src=x onerror=alert(1)>');
    });
  });

  // #528 (ADR 0013)
  describe('diaryDays and redirectAfterDay', () => {
    const withGeneral = (extra) => {
      globalThis.GLOBALS = {
        DATA: { ...realGlobals.DATA, general: { ...realGlobals.DATA.general, ...extra } },
      };
    };

    it('default to 2 days, and the committed config asks for the built-in thank-you page', () => {
      expect(diaryDays()).toBe(2);
      expect(redirectAfterDay()).toBe('thank_you_page');
    });

    it('have no destination when the study does not set one', () => {
      withGeneral({ redirect_after_day: undefined });
      expect(redirectAfterDay()).toBeNull();
    });

    it('read the days the study asks for', () => {
      withGeneral({ diary_days: 5 });
      expect(diaryDays()).toBe(5);
    });

    it.each([0, -1, 2.5, '5', null, NaN])('fall back to 2 days for %j', (value) => {
      withGeneral({ diary_days: value });
      expect(diaryDays()).toBe(2);
    });

    it.each(['thank_you_page', 'url', 'questionnaire'])('read the destination %s', (value) => {
      withGeneral({ redirect_after_day: value });
      expect(redirectAfterDay()).toBe(value);
    });

    it.each(['', 'somewhere', 5, null])('treat %j as no destination setting', (value) => {
      withGeneral({ redirect_after_day: value });
      expect(redirectAfterDay()).toBeNull();
    });

    it('tolerate a missing GLOBALS', () => {
      globalThis.GLOBALS = undefined;
      expect(diaryDays()).toBe(2);
      expect(redirectAfterDay()).toBeNull();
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
