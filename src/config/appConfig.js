// The one place that reads the study config global (GLOBALS, injected by
// scripts/generate_no_js.js and frozen by src/freezeGlobals.js). Everything
// else imports a named getter from here, so what readers depend on is
// explicit, defaults live in one place, and tests can reason about config
// access through one seam (#255).
//
// Every getter reads lazily, per call, never latching at module-evaluation
// time: custom elements begin upgrading while modules are still being
// evaluated (the ordering lesson freezeGlobals.js records), and a test may
// swap globalThis.GLOBALS around a single assertion.
//
// Read-only by design: the returned objects are the frozen originals. The one
// deliberate exception to "nothing else touches GLOBALS" is
// src/testing/specialCharacters.js, a test-only helper that mutates the
// (unfrozen, test-environment) config - a mutation this seam must not offer.
function data() {
  return globalThis.GLOBALS?.DATA;
}

// the whole study config, for the functions that take one as an argument
// (validateDiary, submitDiary, signOut) - callers that need a single value
// use the named getters below instead
export function studyConfig() {
  return data();
}

// the Dimension definitions, in order (config's `timeline` key - ADR 0002
// explains the name)
export function dimensions() {
  return data()?.timeline ?? [];
}

export function dimension(index) {
  return dimensions()[index];
}

// "HH:MM" the diary day starts at (ADR 0001); parseDayBoundary /
// getDayBoundaryInMinutes in src/utils/time.js turn it into minutes
export function dayBoundary() {
  return data()?.day_boundary;
}

// the onboarding walkthrough steps (config's top-level `instructions` array)
export function onboardingSteps() {
  return data()?.instructions ?? [];
}

// two-letter code selecting the UI-string catalogue (ADR 0008)
export function language() {
  return data()?.general?.language;
}

// the study's id (general.experimentID); sent at login so the backend can refuse
// a code registered for another study (ADR 0011)
export function experimentID() {
  return data()?.general?.experimentID;
}

// where the Respondent is sent after final submission
export function primaryRedirectUrl() {
  return data()?.general?.primary_redirect_url;
}

// general.diary_days (#528, ADR 0013): how many days the study collects from each
// Respondent, the N in "n of N days". A count only. Absent, or anything that is
// not a whole number of at least 1, is 2, so a config that predates the setting
// behaves exactly as before
export const DEFAULT_DIARY_DAYS = 2;
export function diaryDays() {
  const days = data()?.general?.diary_days;
  return Number.isInteger(days) && days >= 1 ? days : DEFAULT_DIARY_DAYS;
}

// general.redirect_after_day (#528, ADR 0013): where the Respondent goes after each
// submitted day, 'thank_you_page', 'url' or 'questionnaire'. null when absent (or
// not one of those), which means primary_redirect_url exactly as before
const REDIRECTS_AFTER_DAY = ['thank_you_page', 'url', 'questionnaire'];
export function redirectAfterDay() {
  const redirect = data()?.general?.redirect_after_day;
  return REDIRECTS_AFTER_DAY.includes(redirect) ? redirect : null;
}

// general.day_restriction (epic #294): the study's limit on which Diary days
// can be filled in, or null for none. Absent, or mode 'any', is none, so a
// config that predates the setting behaves exactly as before
export function dayRestriction() {
  const restriction = data()?.general?.day_restriction;
  return restriction && restriction.mode !== 'any' ? restriction : null;
}

// -> { enabled, backendUrl } for a study config. Accounts are off unless the
// config explicitly says true (and names a backend), so a config that predates
// the setting behaves exactly as before. Takes the config as an argument for
// callers that hold one; accounts() below is the running study's.
export function getAccounts(config) {
  const general = config?.general;
  const backendUrl = typeof general?.backend_url === 'string' ? general.backend_url : '';
  return {
    enabled: general?.server_accounts === true && backendUrl !== '',
    backendUrl: backendUrl.replace(/\/+$/, ''),
  };
}

// general.questionnaire (ADR 0012): { url } of the study's questionnaire app, or
// null for none. Null too when accounts are off or the url is missing: the
// questionnaire needs the backend (the schema rejects such a config, this keeps
// a config that bypassed the schema from locking Respondents out)
export function questionnaire() {
  const url = data()?.general?.questionnaire?.url;
  return accounts().enabled && typeof url === 'string' && url !== '' ? { url } : null;
}

// The logo values config/config.schema.json accepts for general.login.logo:
// an image data URL (capped, see the schema) or an https:// address. Kept in
// step with the schema's patterns by appConfig.test.js. A config that bypassed
// the schema must not put an unchecked address into an <img>.
const LOGO_DATA_URL = /^data:image\/(png|jpeg|webp|svg\+xml);base64,[A-Za-z0-9+/]+={0,2}$/;
const LOGO_HTTPS_URL = /^https:\/\/[^\s/?#@]+([/?][^\s#]*)?$/;
export const LOGO_MAX_DATA_URL = 12000;
export const LOGO_MAX_URL = 2000;

export function isAcceptedLogo(value) {
  if (typeof value !== 'string') return false;
  if (value.startsWith('data:'))
    return value.length <= LOGO_MAX_DATA_URL && LOGO_DATA_URL.test(value);
  return value.length <= LOGO_MAX_URL && LOGO_HTTPS_URL.test(value);
}

// general.login: the login screen's branding, or null when the study sets none.
// -> { welcomeText: string | null, logo: { src, alt } | null }. A logo is only
// returned with its alt text (the schema requires it), and only when its value
// passes isAcceptedLogo, so a config that bypassed the schema shows no logo
// rather than an unchecked one. The welcome text is plain text: show it with
// textContent, never as HTML.
export function loginBranding() {
  const login = data()?.general?.login;
  if (!login || typeof login !== 'object') return null;
  const welcomeText =
    typeof login.welcome_text === 'string' && login.welcome_text.trim() !== ''
      ? login.welcome_text
      : null;
  const alt = typeof login.logo_alt === 'string' ? login.logo_alt.trim() : '';
  const logo = isAcceptedLogo(login.logo) && alt !== '' ? { src: login.logo, alt } : null;
  return welcomeText || logo ? { welcomeText, logo } : null;
}

// { enabled, backendUrl } for server accounts (ADR 0007), for the running study
export function accounts() {
  return getAccounts(data());
}
