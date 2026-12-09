import { describe, it, expect } from 'vitest';
import { studyFiles } from './studyFiles.js';
import { publishStudyFiles } from './publishStudyFiles.js';
import { buildDiaryHtml } from './generateNoJs.js';
import { readFileSync } from 'node:fs';
import { CONFIG_PATH } from './readConfig.js';

const CONFIG = readFileSync(CONFIG_PATH, 'utf8');
const withLanguage = (language) => {
  const config = JSON.parse(CONFIG);
  config.general.language = language;
  return JSON.stringify(config);
};

describe('studyFiles', () => {
  it('returns the config as written, and it is what the page embeds', () => {
    const files = studyFiles(CONFIG);
    // the page writes "<" as < so a "</script>" in a string cannot end its
    // script block: the same JSON, spelt differently
    const html = buildDiaryHtml(CONFIG);
    const embedded = html.slice(html.indexOf('DATA: ') + 6, html.indexOf(' }; </script>'));

    expect(files['config.json']).toBe(CONFIG);
    expect(JSON.parse(embedded)).toEqual(JSON.parse(files['config.json']));
  });

  it('returns only the noJs strings, as a flat object of text', () => {
    const messages = JSON.parse(studyFiles(CONFIG)['messages.json']);
    const keys = Object.keys(messages);

    expect(keys.length).toBeGreaterThan(5);
    expect(keys.every((key) => key.startsWith('noJs.'))).toBe(true);
    expect(Object.values(messages).every((text) => typeof text === 'string')).toBe(true);
    expect(messages['noJs.heading']).toBe('Time use diary');
  });

  it('has every key the backend renders a card and page with', () => {
    const messages = JSON.parse(studyFiles(CONFIG)['messages.json']);

    for (const key of [
      'noJs.heading',
      'noJs.submit',
      'noJs.progress',
      'noJs.notAnswered',
      'noJs.markAll',
      'noJs.continueUntilNext',
      'noJs.nav.slot',
      'noJs.nav.backHour',
      'noJs.nav.backTenMinutes',
      'noJs.nav.forwardTenMinutes',
      'noJs.nav.forwardHour',
      'noJs.nav.chunks',
      'noJs.nav.backThreeHours',
      'noJs.nav.forwardThreeHours',
    ]) {
      expect(messages).toHaveProperty(key);
    }
  });

  it('falls back to English for a language with no catalogue', () => {
    const messages = JSON.parse(studyFiles(withLanguage('xx'))['messages.json']);

    expect(messages['noJs.heading']).toBe('Time use diary');
  });
});

describe('publishStudyFiles plugin', () => {
  const plugin = publishStudyFiles({ read: () => ({ source: 'test', json: CONFIG }) });

  it('emits both files into the bundle', () => {
    const emitted = [];
    plugin.generateBundle.call({ emitFile: (file) => emitted.push(file) });

    expect(emitted.map((file) => file.fileName).sort()).toEqual(['config.json', 'messages.json']);
    expect(emitted.every((file) => file.type === 'asset')).toBe(true);
    expect(emitted.find((file) => file.fileName === 'config.json').source).toBe(CONFIG);
  });

  function serve(url) {
    let middleware;
    plugin.configureServer({ middlewares: { use: (fn) => (middleware = fn) } });
    const res = {
      headers: {},
      setHeader: (k, v) => (res.headers[k] = v),
      end: (b) => (res.body = b),
    };
    let passedOn = false;
    middleware({ url }, res, () => (passedOn = true));
    return { res, passedOn };
  }

  it('serves them in the dev server, with a query string ignored', () => {
    const config = serve('/config.json?t=1');
    const messages = serve('/messages.json');

    expect(config.res.body).toBe(CONFIG);
    expect(config.res.headers['Content-Type']).toContain('application/json');
    expect(JSON.parse(messages.res.body)['noJs.heading']).toBe('Time use diary');
  });

  it('leaves every other request alone', () => {
    expect(serve('/index.html').passedOn).toBe(true);
    expect(serve('/config.json.map').passedOn).toBe(true);
  });
});
