import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import path from 'path';
import { describe, it, expect } from 'vitest';
import { createConfigValidator } from '../scripts/lib/validateConfig';
import { isAcceptedLogo } from '../src/config/appConfig';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const schema = JSON.parse(readFileSync(path.join(__dirname, 'config.schema.json'), 'utf8'));
const data = JSON.parse(readFileSync(path.join(__dirname, 'config.json'), 'utf8'));

// the same check the build runs on every config, including a deploy's
// injected one (scripts/generate_no_js.js)
describe('config/config.json schema', () => {
  it('validates against config.schema.json', () => {
    const problems = createConfigValidator(schema)(data);

    expect(problems).toEqual([]);
  });
});

// #185: the optional per-rule validation setting
describe('config validation setting', () => {
  const validate = createConfigValidator(schema);
  const withValidation = (validation) => ({ ...data, validation });

  it('is optional: a config without it is valid', () => {
    const withoutIt = { ...data };
    delete withoutIt.validation;

    expect(validate(withoutIt)).toEqual([]);
  });

  it('accepts every rule at any level', () => {
    const config = withValidation({
      'no-gaps-in-primary': 'hard',
      'primary-secondary-differ': 'hard',
      'minimum-sleep': 'soft',
      'eating-or-drinking': 'off',
    });

    expect(validate(config)).toEqual([]);
  });

  it('accepts an empty object, and a subset of the rules', () => {
    expect(validate(withValidation({}))).toEqual([]);
    expect(validate(withValidation({ 'minimum-sleep': 'soft' }))).toEqual([]);
  });

  it('rejects an unknown rule id, naming it', () => {
    const problems = validate(withValidation({ 'minimum-sleeep': 'soft' }));

    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('validation');
    expect(problems[0]).toContain('minimum-sleeep');
  });

  it.each(['strict', 'HARD', true, 1, null])('rejects the level %j', (level) => {
    const problems = validate(withValidation({ 'minimum-sleep': level }));

    expect(problems).not.toEqual([]);
    expect(problems[0]).toContain('validation/minimum-sleep');
  });

  it('rejects validation that is not an object', () => {
    expect(validate(withValidation('hard'))).not.toEqual([]);
    expect(validate(withValidation(['hard']))).not.toEqual([]);
  });
});

// #206: optional server-side accounts
describe('config server accounts setting', () => {
  const validate = createConfigValidator(schema);
  const withGeneral = (extra) => ({ ...data, general: { ...data.general, ...extra } });
  const without = (...keys) => {
    const general = { ...data.general };
    keys.forEach((key) => delete general[key]);
    return { ...data, general };
  };

  it('is optional: a config without either key is valid', () => {
    expect(validate(without('server_accounts', 'backend_url'))).toEqual([]);
  });

  it('accepts accounts off, with or without a backend_url', () => {
    expect(validate(withGeneral({ server_accounts: false }))).toEqual([]);
    expect(
      validate(withGeneral({ server_accounts: false, backend_url: 'http://localhost:5000' }))
    ).toEqual([]);
  });

  it.each([
    'http://localhost:5000',
    'https://diary.example.org',
    'https://diary.example.org/',
    'https://example.org/eliddi/api',
  ])('accepts accounts on with the backend_url %s', (backend_url) => {
    expect(validate(withGeneral({ server_accounts: true, backend_url }))).toEqual([]);
  });

  it('requires backend_url when accounts are on', () => {
    const problems = validate(withGeneral({ server_accounts: true }));

    expect(problems).not.toEqual([]);
    expect(problems.join(' ')).toContain('backend_url');
  });

  it.each(['', 'diary.example.org', 'ftp://example.org', 'https://', 'https://exa mple.org', 5])(
    'rejects the backend_url %j',
    (backend_url) => {
      expect(validate(withGeneral({ backend_url }))).not.toEqual([]);
    }
  );

  it.each(['true', 1, null])('rejects server_accounts %j', (server_accounts) => {
    expect(validate(withGeneral({ server_accounts }))).not.toEqual([]);
  });
});

// #352 (ADR 0012): the questionnaire app
describe('config general.questionnaire', () => {
  const validate = createConfigValidator(schema);
  const accountsOn = { server_accounts: true, backend_url: 'https://diary.example.org' };
  const withGeneral = (extra) => ({ ...data, general: { ...data.general, ...extra } });
  const questionnaire = (url) => ({ questionnaire: { url } });

  it('is optional: existing configs are still valid', () => {
    expect(data.general.questionnaire).toBeUndefined();
    expect(validate(data)).toEqual([]);
  });

  it.each([
    'https://example.github.io/questionnaire/',
    'https://q.example.org',
    'http://localhost:8080/',
  ])('accepts the url %s with accounts on', (url) => {
    expect(validate(withGeneral({ ...accountsOn, ...questionnaire(url) }))).toEqual([]);
  });

  it('requires server_accounts and a backend_url', () => {
    const url = questionnaire('https://q.example.org/');
    expect(validate(withGeneral(url))).not.toEqual([]);
    expect(validate(withGeneral({ ...url, backend_url: accountsOn.backend_url }))).not.toEqual([]);
    expect(validate(withGeneral({ ...url, server_accounts: true }))).not.toEqual([]);
    expect(
      validate(withGeneral({ ...url, server_accounts: false, backend_url: accountsOn.backend_url }))
    ).not.toEqual([]);
  });

  it.each([
    '',
    'q.example.org',
    'ftp://q.example.org',
    'https://',
    'https://q.example.org/?x=1',
    'https://q.example.org/#token=1',
    'https://q exam.org',
    5,
    null,
  ])('rejects the url %j', (url) => {
    expect(validate(withGeneral({ ...accountsOn, ...questionnaire(url) }))).not.toEqual([]);
  });

  it.each([{}, { url: 'https://q.example.org', required: false }, 'https://q.example.org', null])(
    'rejects the questionnaire %j',
    (value) => {
      expect(validate(withGeneral({ ...accountsOn, questionnaire: value }))).not.toEqual([]);
    }
  );
});

// #358: login screen branding
describe('config general.login', () => {
  const validate = createConfigValidator(schema);
  const withLogin = (login) => ({ ...data, general: { ...data.general, login } });
  const png = (length) =>
    `data:image/png;base64,${'A'.repeat(length - 'data:image/png;base64,'.length)}`;
  const withAlt = (logo) => ({ logo, logo_alt: 'Study logo' });

  const accepted = [
    'data:image/png;base64,iVBORw0KGgo=',
    'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
    'data:image/webp;base64,UklGRg==',
    'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
    png(12000),
    'https://example.org/logo.png',
    'https://cdn.example.org/a/b.svg?v=2',
    'https://example.org',
  ];
  const rejected = [
    '',
    'http://example.org/logo.png',
    'javascript:alert(1)',
    'data:text/html;base64,PGI+',
    'data:image/gif;base64,R0lGOD==',
    'data:image/png;base64,',
    'data:image/png,rawtext',
    'data:image/png;base64,abc def',
    'data:image/svg+xml;utf8,<svg/>',
    'https://user@example.org/logo.png',
    'https://example.org/logo.png#frag',
    'https://exa mple.org/logo.png',
    '//example.org/logo.png',
    'logo.png',
    png(12001),
    `https://example.org/${'a'.repeat(2000)}`,
    5,
    null,
  ];

  it('is optional: existing configs are still valid', () => {
    expect(data.general.login).toBeUndefined();
    expect(validate(data)).toEqual([]);
  });

  it('accepts an empty object, welcome text alone, and alt text alone', () => {
    expect(validate(withLogin({}))).toEqual([]);
    expect(validate(withLogin({ welcome_text: 'Welcome to the mumtime study.' }))).toEqual([]);
    expect(validate(withLogin({ logo_alt: 'Study logo' }))).toEqual([]);
  });

  it.each(accepted)('accepts the logo %#', (logo) => {
    expect(validate(withLogin(withAlt(logo)))).toEqual([]);
  });

  it.each(rejected)('rejects the logo %#', (logo) => {
    expect(validate(withLogin(withAlt(logo)))).not.toEqual([]);
  });

  it('requires alt text with a logo', () => {
    const problems = validate(withLogin({ logo: 'https://example.org/logo.png' }));

    expect(problems).not.toEqual([]);
    expect(problems.join(' ')).toContain('logo_alt');
    expect(validate(withLogin({ logo: 'https://example.org/l.png', logo_alt: '' }))).not.toEqual(
      []
    );
  });

  it.each(['', 5, null, 'x'.repeat(601)])('rejects the welcome_text %j', (welcome_text) => {
    expect(validate(withLogin({ welcome_text }))).not.toEqual([]);
  });

  it.each([{ logo_alt: 'x'.repeat(201) }, { logo_alt: 5 }, { colour: 'red' }])(
    'rejects the login %j',
    (login) => {
      expect(validate(withLogin(login))).not.toEqual([]);
    }
  );

  it.each(['logo', 'text', null, ['logo']])('rejects login that is %j', (value) => {
    expect(validate(withLogin(value))).not.toEqual([]);
  });

  it('agrees with the reader the diary uses about which logos are acceptable', () => {
    [...accepted, ...rejected].forEach((logo) => {
      const schemaSays = validate(withLogin(withAlt(logo))).length === 0;
      expect(isAcceptedLogo(logo), String(logo).slice(0, 40)).toBe(schemaSays);
    });
  });

  // the deployer sends the config as one workflow_dispatch input, capped by GitHub at
  // 65,535 characters for all inputs together (tested 2026-12-17); the largest login
  // branding the schema allows must still fit beside the default config and a long email
  it('keeps the largest login, with the default config, under the dispatch limit', () => {
    const config = withLogin({
      welcome_text: 'w'.repeat(600),
      logo: png(12000),
      logo_alt: 'a'.repeat(200),
    });
    const inputs = JSON.stringify({
      data: JSON.stringify(config),
      researcher_email: `${'e'.repeat(240)}@example.org`,
    });

    expect(validate(config)).toEqual([]);
    expect(inputs.length).toBeLessThan(65535 - 500);
  });
});

// #333 (ADR 0010): the no-JS diary is the backend's, so asking for it needs a backend_url
describe('config general.accessibility.generateHtmlFallback', () => {
  const validate = createConfigValidator(schema);
  const withGeneral = (extra) => ({ ...data, general: { ...data.general, ...extra } });
  const withFallback = (generateHtmlFallback, extra = {}) =>
    withGeneral({
      accessibility: { ...data.general.accessibility, generateHtmlFallback },
      ...extra,
    });
  const backend_url = 'https://diary.example.org';

  it('requires backend_url when it is explicitly true', () => {
    const problems = validate(withFallback(true));

    expect(problems).not.toEqual([]);
    expect(problems.join(' ')).toContain('backend_url');
  });

  it('accepts true with a backend_url', () => {
    expect(validate(withFallback(true, { backend_url }))).toEqual([]);
  });

  it('accepts false with or without a backend_url', () => {
    expect(validate(withFallback(false))).toEqual([]);
    expect(validate(withFallback(false, { backend_url }))).toEqual([]);
  });

  it('accepts it absent, with or without a backend_url', () => {
    const general = { ...data.general, accessibility: { ...data.general.accessibility } };
    delete general.accessibility.generateHtmlFallback;
    expect(validate({ ...data, general })).toEqual([]);
    expect(validate({ ...data, general: { ...general, backend_url } })).toEqual([]);
  });

  it('still requires backend_url for server accounts as well', () => {
    expect(validate(withGeneral({ server_accounts: true }))).not.toEqual([]);
    expect(validate(withFallback(false, { server_accounts: true }))).not.toEqual([]);
  });
});

// #302: the optional per-study day restriction (epic #294)
describe('config general.day_restriction', () => {
  const validate = createConfigValidator(schema);
  const withRestriction = (day_restriction) => ({
    ...data,
    general: { ...data.general, day_restriction },
  });
  const fixed = { mode: 'fixed', fixed_days: ['2026-03-10', '2026-03-14'] };

  it('is optional: the committed config, which has none, is valid', () => {
    expect(data.general.day_restriction).toBeUndefined();
    expect(validate(data)).toEqual([]);
  });

  it.each([
    ['any', { mode: 'any' }],
    ['fixed', fixed],
    ['fixed in either order', { mode: 'fixed', fixed_days: ['2026-03-14', '2026-03-10'] }],
    ['weekday_weekend with nothing else', { mode: 'weekday_weekend' }],
    [
      'weekday_weekend with a window and cut-off',
      { mode: 'weekday_weekend', window_hours: 48, cutoff_date: '2026-04-30' },
    ],
    ['weekday_weekend with a 72 hour window', { mode: 'weekday_weekend', window_hours: 72 }],
  ])('accepts %s', (_name, restriction) => {
    expect(validate(withRestriction(restriction))).toEqual([]);
  });

  it.each([
    ['no mode', {}],
    ['an unknown mode', { mode: 'weekends' }],
    ['an unknown field', { mode: 'any', note: 'x' }],
    ['fixed without fixed_days', { mode: 'fixed' }],
    ['fixed with one day', { mode: 'fixed', fixed_days: ['2026-03-10'] }],
    [
      'fixed with three days',
      { mode: 'fixed', fixed_days: ['2026-03-10', '2026-03-11', '2026-03-12'] },
    ],
    ['fixed with the same day twice', { mode: 'fixed', fixed_days: ['2026-03-10', '2026-03-10'] }],
    ['fixed with a window', { ...fixed, window_hours: 48 }],
    ['fixed with a cut-off', { ...fixed, cutoff_date: '2026-04-30' }],
    ['weekday_weekend with fixed_days', { mode: 'weekday_weekend', fixed_days: fixed.fixed_days }],
    ['any with fixed_days', { mode: 'any', fixed_days: fixed.fixed_days }],
    ['any with a window', { mode: 'any', window_hours: 48 }],
    ['any with a cut-off', { mode: 'any', cutoff_date: '2026-04-30' }],
    ['a window that is not a multiple of 24', { mode: 'weekday_weekend', window_hours: 36 }],
    ['a window of zero', { mode: 'weekday_weekend', window_hours: 0 }],
    ['a fractional window', { mode: 'weekday_weekend', window_hours: 48.5 }],
    ['a window given as text', { mode: 'weekday_weekend', window_hours: '48' }],
    ['a cut-off that is not a date', { mode: 'weekday_weekend', cutoff_date: '30/04/2026' }],
    ['a month of 13', { mode: 'weekday_weekend', cutoff_date: '2026-13-01' }],
    [
      'a fixed day given with a time',
      { mode: 'fixed', fixed_days: ['2026-03-10T04:00', '2026-03-14'] },
    ],
  ])('rejects %s', (_name, restriction) => {
    expect(validate(withRestriction(restriction))).not.toEqual([]);
  });

  it('names the field in the problem', () => {
    const problems = validate(withRestriction({ mode: 'fixed' }));

    expect(problems.join(' ')).toContain('fixed_days');
  });
});

// #530 (ADR 0013): the number of days and where the Respondent goes after each submitted day
describe('config general.diary_days and general.redirect_after_day', () => {
  const validate = createConfigValidator(schema);
  const withGeneral = (extra) => ({ ...data, general: { ...data.general, ...extra } });
  const accountsOn = { server_accounts: true, backend_url: 'https://diary.example.org' };
  const questionnaire = { questionnaire: { url: 'https://q.example.org/' } };
  const fixed = { mode: 'fixed', fixed_days: ['2026-03-10', '2026-03-14'] };

  it('are, in the committed config, the default days and the built-in thank-you page (#548)', () => {
    expect(data.general.diary_days).toBeUndefined();
    expect(data.general.redirect_after_day).toBe('thank_you_page');
    expect(validate(data)).toEqual([]);
  });

  it('are not needed: a config without them stays valid', () => {
    const { redirect_after_day, ...general } = data.general;
    expect(redirect_after_day).toBeDefined();
    expect(validate({ ...data, general })).toEqual([]);
  });

  describe('diary_days', () => {
    it.each([1, 2, 5, 14])('accepts %j', (diary_days) => {
      expect(validate(withGeneral({ diary_days }))).toEqual([]);
    });

    it.each([0, -3, 2.5, '5', null, true])('rejects %j', (diary_days) => {
      expect(validate(withGeneral({ diary_days }))).not.toEqual([]);
    });

    it('may be 2 with a fixed or weekday_weekend restriction', () => {
      expect(validate(withGeneral({ diary_days: 2, day_restriction: fixed }))).toEqual([]);
      expect(
        validate(withGeneral({ diary_days: 2, day_restriction: { mode: 'weekday_weekend' } }))
      ).toEqual([]);
    });

    it.each([1, 3, 5])('cannot be %j with a fixed or weekday_weekend restriction', (diary_days) => {
      for (const day_restriction of [fixed, { mode: 'weekday_weekend' }]) {
        const problems = validate(withGeneral({ diary_days, day_restriction }));
        expect(problems).not.toEqual([]);
        expect(problems.join(' ')).toContain('diary_days');
      }
    });

    it('may be any count with mode any or no restriction', () => {
      expect(validate(withGeneral({ diary_days: 5, day_restriction: { mode: 'any' } }))).toEqual(
        []
      );
      expect(validate(withGeneral({ diary_days: 5 }))).toEqual([]);
    });

    it('is not checked against a restriction when absent', () => {
      expect(validate(withGeneral({ day_restriction: fixed }))).toEqual([]);
    });
  });

  describe('redirect_after_day', () => {
    it('accepts thank_you_page', () => {
      expect(validate(withGeneral({ redirect_after_day: 'thank_you_page' }))).toEqual([]);
    });

    it.each(['', 'somewhere', 'Url', 5, null, true])('rejects %j', (redirect_after_day) => {
      expect(validate(withGeneral({ redirect_after_day }))).not.toEqual([]);
    });

    it('url needs a primary_redirect_url that is not empty', () => {
      expect(
        validate(
          withGeneral({
            redirect_after_day: 'url',
            primary_redirect_url: 'https://survey.example.org/',
          })
        )
      ).toEqual([]);
      const problems = validate(
        withGeneral({ redirect_after_day: 'url', primary_redirect_url: '' })
      );
      expect(problems).not.toEqual([]);
      expect(problems.join(' ')).toContain('primary_redirect_url');
    });

    it('thank_you_page does not need a primary_redirect_url address', () => {
      expect(
        validate(withGeneral({ redirect_after_day: 'thank_you_page', primary_redirect_url: '' }))
      ).toEqual([]);
    });

    it('questionnaire needs the questionnaire, which needs accounts and a backend_url', () => {
      const redirect = { redirect_after_day: 'questionnaire' };
      const problems = validate(withGeneral({ ...accountsOn, ...redirect }));
      expect(problems).not.toEqual([]);
      expect(problems.join(' ')).toContain('questionnaire');
      expect(validate(withGeneral({ ...questionnaire, ...redirect }))).not.toEqual([]);
      expect(validate(withGeneral({ ...accountsOn, ...questionnaire, ...redirect }))).toEqual([]);
    });
  });
});
