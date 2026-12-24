import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, mkdtempSync, mkdirSync, cpSync, rmSync } from 'node:fs';
import path from 'node:path';
import { buildDiaryHtml } from './generateNoJs';
import { addCatalogue } from '../../src/i18n/i18n';
import en from '../../src/i18n/en';

// vitest runs from the project root (and under jsdom, URL is jsdom's, which fs rejects)
const CONFIG_JSON = readFileSync(path.join(process.cwd(), 'config', 'config.json'), 'utf8');
const CONFIG = JSON.parse(CONFIG_JSON);

const BACKSLASH = String.fromCharCode(92);
const parse = (html) => new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
const withConfig = (change) => {
  const config = structuredClone(CONFIG);
  change(config);
  return JSON.stringify(config);
};

const SITE = 'https://org.github.io/study';
const BACKEND = 'https://diary.example.org';
const withBackend = (change = () => {}) =>
  withConfig((config) => {
    config.general.backend_url = BACKEND;
    change(config);
  });

// with no link to offer: the GLOBALS block and a mount point for the JS layer,
// holding only the <noscript> message that the diary needs JavaScript (#389)
const MINIMAL = (json) =>
  `<script>GLOBALS = {DATA: ${json.replaceAll('<', BACKSLASH + 'u003c')} }; </script>` +
  `<el-dynamic-timeline><noscript><header><h1>${en['noJs.heading']}</h1></header>` +
  `<p>${en['noJs.needsJavascript.text']}</p></noscript></el-dynamic-timeline>`;

describe('buildDiaryHtml', () => {
  describe('the link to the backend’s no-JS diary (ADR 0010)', () => {
    const link = (json, siteUrl = SITE) =>
      parse(buildDiaryHtml(json, { siteUrl })).querySelector('el-dynamic-timeline a');

    it('is one paragraph and one link to <backend_url>/diary?site=<site url>', () => {
      const doc = parse(buildDiaryHtml(withBackend(), { siteUrl: SITE }));
      const mount = doc.querySelector('el-dynamic-timeline');

      expect(mount.querySelectorAll('a')).toHaveLength(1);
      expect(mount.querySelector('a').getAttribute('href')).toBe(
        `${BACKEND}/diary?site=https%3A%2F%2Forg.github.io%2Fstudy`
      );
      expect(mount.querySelector('h1').textContent).toBe('Time use diary');
      expect(mount.querySelectorAll('p')).toHaveLength(2);
    });

    it('has no form, no card and no datalist, so the page stays small', () => {
      const html = buildDiaryHtml(withBackend(), { siteUrl: SITE });

      expect(parse(html).querySelector('form, li, datalist, input, select')).toBeNull();
      expect(html.length).toBeLessThan(CONFIG_JSON.length + 2000);
    });

    it('ignores a trailing slash on backend_url and keeps a path prefix', () => {
      const slash = withConfig((c) => (c.general.backend_url = `${BACKEND}/`));
      const prefix = withConfig((c) => (c.general.backend_url = `${BACKEND}/eliddi/api/`));

      expect(link(slash).getAttribute('href')).toMatch(/^https:\/\/diary\.example\.org\/diary\?/);
      expect(link(prefix).getAttribute('href')).toMatch(
        /^https:\/\/diary\.example\.org\/eliddi\/api\/diary\?/
      );
    });

    it('encodes the site address, so one with & in it cannot add or split a parameter', () => {
      const href = link(withBackend(), 'https://org.github.io/a&b=1').getAttribute('href');
      const query = new URL(href).searchParams;

      expect([...query.keys()]).toEqual(['site']);
      expect(query.get('site')).toBe('https://org.github.io/a&b=1');
    });

    it('works when the fallback is explicitly true, or absent', () => {
      const explicit = withBackend((c) => (c.general.accessibility.generateHtmlFallback = true));
      const absent = withBackend((c) => delete c.general.accessibility.generateHtmlFallback);

      expect(link(explicit)).not.toBeNull();
      expect(link(absent)).not.toBeNull();
    });

    it('is only written when there is something to link to', () => {
      const json = withBackend();

      expect(buildDiaryHtml(CONFIG_JSON, { siteUrl: SITE })).toBe(MINIMAL(CONFIG_JSON)); // no backend_url
      expect(buildDiaryHtml(json)).toBe(MINIMAL(json)); // no site address known
      expect(buildDiaryHtml(json, { siteUrl: '' })).toBe(MINIMAL(json));
      expect(buildDiaryHtml(json, { siteUrl: 'javascript:alert(1)' })).toBe(MINIMAL(json));
    });

    it('is not written for a backend_url that is not an http(s) address', () => {
      const json = withConfig((c) => (c.general.backend_url = 'javascript:alert(1)'));

      expect(buildDiaryHtml(json, { siteUrl: SITE })).toBe(MINIMAL(json));
    });

    it('puts a quote or markup in an address safely inside the attribute', () => {
      const json = withConfig((c) => (c.general.backend_url = 'https://x.example/"><b>hi</b>'));
      const doc = parse(buildDiaryHtml(json, { siteUrl: SITE }));

      expect(doc.querySelector('el-dynamic-timeline b')).toBeNull();
      expect(doc.querySelectorAll('el-dynamic-timeline a')).toHaveLength(1);
    });
  });

  it('emits no link, only the needs-JavaScript message, when the HTML fallback is off', () => {
    const json = withBackend((config) => {
      config.general.accessibility.generateHtmlFallback = false;
    });

    expect(buildDiaryHtml(json, { siteUrl: SITE })).toBe(MINIMAL(json));
  });

  // #389: a Respondent without JavaScript must not be left on a blank page
  describe('the needs-JavaScript message', () => {
    const noscript = (json, siteUrl = SITE) =>
      parse(buildDiaryHtml(json, { siteUrl })).querySelector('el-dynamic-timeline noscript');

    it('is written whenever there is no link, whatever the reason', () => {
      const reasons = {
        'no backend_url': CONFIG_JSON,
        'fallback off': withBackend((c) => (c.general.accessibility.generateHtmlFallback = false)),
        'server accounts': withBackend((c) => (c.general.server_accounts = true)),
        'day restriction': withBackend(
          (c) => (c.general.day_restriction = { mode: 'weekday_weekend' })
        ),
      };
      for (const [reason, json] of Object.entries(reasons)) {
        const message = noscript(json);
        expect(message, reason).not.toBeNull();
        expect(message.querySelector('h1').textContent, reason).toBe(en['noJs.heading']);
        expect(message.querySelector('p').textContent, reason).toBe(
          en['noJs.needsJavascript.text']
        );
        expect(message.querySelector('a'), reason).toBeNull();
      }
    });

    it('is also written when no site address is known', () => {
      expect(noscript(withBackend(), '')).not.toBeNull();
    });

    it('is not written when there is a link to offer', () => {
      expect(noscript(withBackend())).toBeNull();
    });

    it('is the only content: nothing outside <noscript> shows to someone with JavaScript', () => {
      const mount = parse(buildDiaryHtml(CONFIG_JSON)).querySelector('el-dynamic-timeline');
      expect([...mount.children].map((child) => child.tagName)).toEqual(['NOSCRIPT']);
    });
  });

  it('emits no link when server accounts are on, even if the fallback is asked for', () => {
    const json = withConfig((config) => {
      config.general.server_accounts = true;
      config.general.backend_url = BACKEND;
      config.general.accessibility.generateHtmlFallback = true;
    });

    expect(buildDiaryHtml(json, { siteUrl: SITE })).toBe(MINIMAL(json));
  });

  it('still emits the link when server accounts are explicitly off', () => {
    const html = buildDiaryHtml(
      withBackend((config) => {
        config.general.server_accounts = false;
      }),
      { siteUrl: SITE }
    );

    expect(parse(html).querySelector('a')).not.toBeNull();
  });

  // #311, epic #294: a plain form cannot limit which days are filled in
  describe('with a day restriction', () => {
    it.each([
      ['fixed', { mode: 'fixed', fixed_days: ['2026-03-10', '2026-03-14'] }],
      ['weekday_weekend', { mode: 'weekday_weekend' }],
      [
        'weekday_weekend with a window and cut-off',
        { mode: 'weekday_weekend', window_hours: 48, cutoff_date: '2026-04-30' },
      ],
    ])('emits no link for %s, even if the fallback is asked for', (_name, restriction) => {
      const json = withBackend((config) => {
        config.general.day_restriction = restriction;
        config.general.accessibility.generateHtmlFallback = true;
      });

      expect(buildDiaryHtml(json, { siteUrl: SITE })).toBe(MINIMAL(json));
    });

    it('emits no link when the fallback setting is absent either', () => {
      const json = withBackend((config) => {
        config.general.day_restriction = { mode: 'weekday_weekend' };
        delete config.general.accessibility.generateHtmlFallback;
      });

      expect(buildDiaryHtml(json, { siteUrl: SITE })).toBe(MINIMAL(json));
    });

    it('still emits the link for mode any', () => {
      const html = buildDiaryHtml(
        withBackend((config) => {
          config.general.day_restriction = { mode: 'any' };
        }),
        { siteUrl: SITE }
      );

      expect(parse(html).querySelector('a')).not.toBeNull();
    });
  });

  // a config is researcher-authored and can be injected at deploy time
  it('embeds the config so that a "</script>" in any label cannot end the block', () => {
    const json = withBackend((config) => {
      config.timeline[0].categories[0].activities[0].name = '</script><b>escaped</b><!--';
    });
    const parsed = parse(buildDiaryHtml(json, { siteUrl: SITE }));
    const scripts = parsed.querySelectorAll('script');

    expect(scripts).toHaveLength(1);
    expect(parsed.querySelectorAll('b')).toHaveLength(0);
    const embedded = scripts[0].textContent.match(/^GLOBALS = \{DATA: ([\s\S]*) \}; $/)[1];
    expect(JSON.parse(embedded)).toEqual(JSON.parse(json));
  });
});

// #250: the words come from the catalogue, in the language the config names (ADR 0008)
describe('the language of the link', () => {
  // a made-up language with just some of the strings, to show both the
  // translation and the fall-back to English for the rest
  const ZZ = { 'noJs.heading': 'Zz <b>diary</b>', 'noJs.fallback.link': 'Zz "go"' };
  const zzJson = withBackend((config) => (config.general.language = 'zz'));
  const mountOf = (json) =>
    parse(buildDiaryHtml(json, { siteUrl: SITE })).querySelector('el-dynamic-timeline');
  let removeZz;
  beforeEach(() => {
    removeZz = addCatalogue('zz', ZZ);
  });
  afterEach(() => removeZz());

  it('writes the study language into the heading and the link', () => {
    const mount = mountOf(zzJson);

    expect(mount.querySelector('h1').textContent).toBe('Zz <b>diary</b>');
    expect(mount.querySelector('a').textContent).toBe('Zz "go"');
  });

  it('falls back to English for a string the language does not have', () => {
    expect(mountOf(zzJson).querySelector('p').textContent).toContain('JavaScript');
  });

  it('escapes translated text, so a quote or markup in a translation cannot break the page', () => {
    expect(mountOf(zzJson).querySelector('h1 b')).toBeNull();
  });

  it('writes the message in the study language too, when there is no link', () => {
    const noLink = withConfig((config) => (config.general.language = 'zz'));
    const message = parse(buildDiaryHtml(noLink)).querySelector('noscript');

    expect(message.querySelector('h1').textContent).toBe('Zz <b>diary</b>');
    expect(message.querySelector('p').textContent).toBe(en['noJs.needsJavascript.text']); // English fills the gap
  });

  it('is English for a language with no catalogue, and when none is named', () => {
    const english = mountOf(withBackend()).innerHTML;

    expect(mountOf(withBackend((config) => (config.general.language = 'xx'))).innerHTML).toBe(
      english
    );
    expect(mountOf(withBackend((config) => delete config.general.language)).innerHTML).toBe(
      english
    );
  });

  it('does not leak one build’s language into the next', () => {
    const english = mountOf(withBackend()).innerHTML;
    buildDiaryHtml(zzJson, { siteUrl: SITE });

    expect(mountOf(withBackend()).innerHTML).toBe(english);
    expect(mountOf(withBackend()).querySelector('h1').textContent).toBe('Time use diary');
  });
});

describe('the generate_no_js.js CLI', () => {
  const run = (env) =>
    spawnSync(process.execPath, ['scripts/generate_no_js.js'], {
      env: { ...process.env, ...env },
      encoding: 'utf8',
      maxBuffer: 1 << 26,
    });

  it('prints the page for the committed config', () => {
    const stdout = execFileSync(process.execPath, ['scripts/generate_no_js.js'], {
      env: { ...process.env, ACTIONS_ENV: '', SITE_URL: '' },
      encoding: 'utf8',
      maxBuffer: 1 << 26,
    });
    expect(stdout.trim()).toBe(buildDiaryHtml(CONFIG_JSON));
  });

  it('links to the backend’s diary from the deploy’s SITE_URL', () => {
    const json = withBackend();
    const result = run({ ACTIONS_ENV: json, SITE_URL: SITE });

    expect(result.status).toBe(0);
    expect(result.stdout.trim()).toBe(buildDiaryHtml(json, { siteUrl: SITE }));
    expect(result.stdout).toContain('/diary?site=https%3A%2F%2Forg.github.io%2Fstudy');
  });

  // regression coverage (#147): an unreadable config file was logged and
  // the script exited 0 having printed nothing, so the build silently
  // injected an empty page. Run from a copy of scripts/ and src/ with no
  // config/, placed under node_modules/ so it still resolves the ajv package
  it('exits non-zero, printing nothing to stdout, when the config file cannot be read', () => {
    const cache = path.join(process.cwd(), 'node_modules', '.cache');
    mkdirSync(cache, { recursive: true });
    const root = mkdtempSync(path.join(cache, 'eliddi-no-config-'));
    try {
      ['scripts', 'src'].forEach((dir) =>
        cpSync(dir, path.join(root, dir), {
          recursive: true,
          filter: (file) => !/\.(test|te-st)\.js$/.test(file),
        })
      );
      const result = spawnSync(process.execPath, [path.join(root, 'scripts/generate_no_js.js')], {
        env: { ...process.env, ACTIONS_ENV: '' },
        encoding: 'utf8',
      });

      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe('');
      expect(result.stderr).toMatch(/ENOENT|no such file/i);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('exits non-zero, printing nothing to stdout, when the config is not valid JSON', () => {
    const result = run({ ACTIONS_ENV: '{ not json' });

    expect(result.status).not.toBe(0);
    expect(result.stdout).toBe('');
    expect(result.stderr).toMatch(/config/i);
  });

  // #161: a deploy's injected config was used as-is, so a typo only showed
  // up at runtime, in front of respondents
  it('exits non-zero, naming each problem, when the config breaks config.schema.json', () => {
    const json = withConfig((config) => {
      config.timeline[2].categories[0].activities[3].color = 'red';
      delete config.timeline[1].categories;
    });

    const result = run({ ACTIONS_ENV: json });

    expect(result.status).not.toBe(0);
    expect(result.stdout).toBe('');
    expect(result.stderr).toContain(
      'timeline/2/categories/0/activities/3/color must match pattern "^#[0-9a-fA-F]{6}$"'
    );
    expect(result.stderr).toContain("timeline/1 must have required property 'categories'");
  });
});
