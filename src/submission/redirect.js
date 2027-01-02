import { questionnaireLink } from '../questionnaire/gate';
import { daysShown } from '../utils/completedDays';

// The name of the questionnaire record a post-day visit reads and writes. The backend keeps it
// apart from the before-diary questionnaire, which the gate opens with no form (ADR 0013).
export const AFTER_DAY_FORM = 'after_day';

// Where the Respondent goes after a day is submitted (#528, ADR 0013, and the flow in
// docs/design/flows/submit-redirect.md). A pure choice: the caller does the navigating
// and the showing.
//
//   { kind: 'none' }                 stay on the diary (nothing is configured)
//   { kind: 'thank-you' }            show the diary's own thank-you view
//   { kind: 'redirect', url }        leave for `url`
//
// `general.redirect_after_day` absent is what every study did before it existed: go to
// primary_redirect_url as it is, or stay when that is empty.

// the diary's own address with no query or fragment, so a returning Respondent lands on the
// diary and not on a half-remembered state
export function diaryAddress(location) {
  return `${location.origin}${location.pathname}`;
}

// url with `return=<address>` added, keeping any query string it has and any fragment.
// A relative url stays relative.
function withReturn(url, address) {
  const hash = url.indexOf('#');
  const base = hash === -1 ? url : url.slice(0, hash);
  const fragment = hash === -1 ? '' : url.slice(hash);
  const joiner = base.includes('?') ? '&' : '?';
  return `${base}${joiner}return=${encodeURIComponent(address)}${fragment}`;
}

/**
 * @param {object} args
 * @param {object} args.general      the study's `general` config
 * @param {string|null} args.token   the Respondent's login token, if logged in
 * @param {object} args.diaries      the store's { [date]: Diary } map, after the submission
 * @param {number} args.total        the study's diary_days
 * @param {{origin: string, pathname: string}} args.location  the diary's own location
 */
export function chooseDestination({ general, token, diaries, total, location }) {
  const primary = general?.primary_redirect_url;
  const address = diaryAddress(location);

  switch (general?.redirect_after_day) {
    case 'thank_you_page':
      return { kind: 'thank-you' };

    case 'url':
      // the token never goes to an address the researcher typed (ADR 0006, 0013)
      return primary
        ? { kind: 'redirect', url: withReturn(primary, address) }
        : { kind: 'thank-you' };

    case 'questionnaire': {
      const questionnaireUrl = general.questionnaire?.url;
      // no login left (or no questionnaire named): say thank you rather than leave with nothing
      if (!token || !questionnaireUrl) {
        return { kind: 'thank-you' };
      }
      // everything after the token is in the fragment too, so none of it reaches the host
      const extras = [
        ['form', AFTER_DAY_FORM],
        ['return', address],
        ['done', daysShown(diaries, total)],
        ['of', total],
      ]
        .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
        .join('&');
      return { kind: 'redirect', url: `${questionnaireLink(questionnaireUrl, token)}&${extras}` };
    }

    default:
      return primary ? { kind: 'redirect', url: primary } : { kind: 'none' };
  }
}
