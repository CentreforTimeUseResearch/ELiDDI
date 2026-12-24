// Builds the no-JS layer of index.html: the GLOBALS <script> block the JS
// layer reads its config from, and inside <el-dynamic-timeline> a paragraph
// with one link to the no-JS diary, which the ELiDDI backend serves
// (docs/adr/0010-backend-serves-the-no-js-diary.md). Pure - no fs, no
// process.env, no console - so it can be tested directly. The CLI in
// ../generate_no_js.js reads the config and prints the result for Vite.
//
// The words come from the same catalogue as the JS layer (src/i18n, ADR 0008),
// in the language the config names - through translatorFor(), an explicit
// translator, not the global t(), so building one page cannot change the
// language of the next. The no-JS diary's own words ("noJs.*") are published
// as messages.json for the backend (studyFiles.js).
// Plain Node runs this, so imports from src/ need explicit ".js" extensions.
import { escapeHtml } from '../../src/utils/html.js';
import { translatorFor } from '../../src/i18n/i18n.js';

// makes the config available to the browser JS as GLOBALS.DATA. The JSON
// text is embedded as written; "<" can only occur inside a JSON string,
// where the escape \u003c means the same character - so a "</script>" or "<!--" in any
// config string can't end or break this block early
function generateGlobalsScript(configJson) {
  return `<script>GLOBALS = {DATA: ${configJson.replace(/</g, '\\u003c')} }; </script>`;
}

// does the study limit which days can be filled in? Absent, or mode 'any', does
// not (the same reading as appConfig.dayRestriction() in the JS layer)
function hasDayRestriction(config) {
  const mode = config.general?.day_restriction?.mode;
  return Boolean(mode) && mode !== 'any';
}

const isHttpUrl = (value) => typeof value === 'string' && /^https?:\/\/[^\s]+$/.test(value);

// The address of the backend's no-JS diary for this study, or undefined when
// there is none to offer: it needs the backend (general.backend_url) and the
// address this site is published at (siteUrl), which the backend fetches
// config.json and messages.json from.
function noJsDiaryUrl(config, siteUrl) {
  const backendUrl = config.general?.backend_url;
  if (!isHttpUrl(backendUrl) || !isHttpUrl(siteUrl)) {
    return undefined;
  }
  return `${backendUrl.replace(/\/+$/, '')}/diary?site=${encodeURIComponent(siteUrl)}`;
}

// configJson: the study config as JSON text (config/config.json, or the
// ACTIONS_ENV deploy input). Throws if it isn't valid JSON.
// siteUrl: the address the site is published at (the deploy's SITE_URL), if known.
//
// With nothing to offer - the fallback is off, the study has no backend_url or
// no siteUrl is known, or a plain form could not do the job (server accounts
// need a login; a day restriction needs the days limited) - the output is the
// GLOBALS block and a mount point for the JS layer to render into, holding only
// a <noscript> message that the diary needs JavaScript (#389). <noscript>, not
// a paragraph in the page: most studies have no backend, so this is the page
// nearly every Respondent gets, and "needs JavaScript" must not flash up for
// those who have it. (It does not show where JavaScript is on but a script
// fails to load; the link above is written into the page for that reason.)
export function buildDiaryHtml(configJson, { siteUrl } = {}) {
  const config = JSON.parse(configJson);
  const html = generateGlobalsScript(configJson);

  // absent or true = offer the no-JS diary; only an explicit false skips it,
  // so configs predating this flag are unaffected
  const offered =
    config.general?.accessibility?.generateHtmlFallback !== false &&
    config.general?.server_accounts !== true &&
    !hasDayRestriction(config);
  const href = offered ? noJsDiaryUrl(config, siteUrl) : undefined;

  // the words, in the study's language (general.language; absent or without a
  // catalogue means English) - fixed for this call, no global state set
  const tr = translatorFor(config.general?.language);
  if (!href) {
    return (
      `${html}<el-dynamic-timeline><noscript><header><h1>${escapeHtml(tr('noJs.heading'))}</h1></header>` +
      `<p>${escapeHtml(tr('noJs.needsJavascript.text'))}</p></noscript></el-dynamic-timeline>`
    );
  }
  return (
    `${html}<el-dynamic-timeline><header><h1>${escapeHtml(tr('noJs.heading'))}</h1></header>` +
    `<p>${escapeHtml(tr('noJs.fallback.text'))}</p>` +
    `<p><a href="${escapeHtml(href)}">${escapeHtml(tr('noJs.fallback.link'))}</a></p>` +
    '</el-dynamic-timeline>'
  );
}
