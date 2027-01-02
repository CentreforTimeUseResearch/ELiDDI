import { describe, it, expect } from 'vitest';
import { chooseDestination, diaryAddress } from './redirect';
import { questionnaireLink } from '../questionnaire/gate';
import { DIARY_STATUS } from '../store/diaryStatus';

const location = { origin: 'https://study.example.org', pathname: '/diary/' };
const ADDRESS = 'https://study.example.org/diary/';
const done = { timelines: [], status: DIARY_STATUS.COMPLETE };
const diaries = { '2026-06-13': done, '2026-06-14': done };

const choose = (general, extra = {}) =>
  chooseDestination({ general, token: null, diaries, total: 5, location, ...extra });

describe('chooseDestination', () => {
  describe('with redirect_after_day absent (a study written before it existed)', () => {
    it('goes to primary_redirect_url exactly as it is', () => {
      expect(choose({ primary_redirect_url: 'pages/thank-you.html?a=1#x' })).toEqual({
        kind: 'redirect',
        url: 'pages/thank-you.html?a=1#x',
      });
    });

    it('stays on the diary when there is no address', () => {
      expect(choose({ primary_redirect_url: '' })).toEqual({ kind: 'none' });
      expect(choose({})).toEqual({ kind: 'none' });
      expect(choose(undefined)).toEqual({ kind: 'none' });
    });
  });

  describe('thank_you_page', () => {
    it('shows the thank-you view, whatever address is set', () => {
      expect(choose({ redirect_after_day: 'thank_you_page', primary_redirect_url: 'x' })).toEqual({
        kind: 'thank-you',
      });
    });
  });

  describe('url', () => {
    const general = (primary_redirect_url) => ({ redirect_after_day: 'url', primary_redirect_url });

    it('adds the diary address as return, encoded', () => {
      expect(choose(general('https://survey.example.org/after'))).toEqual({
        kind: 'redirect',
        url: `https://survey.example.org/after?return=${encodeURIComponent(ADDRESS)}`,
      });
    });

    it('keeps an existing query string and fragment', () => {
      const { url } = choose(general('https://survey.example.org/after?id=7#top'));
      expect(url).toBe(
        `https://survey.example.org/after?id=7&return=${encodeURIComponent(ADDRESS)}#top`
      );
    });

    it('leaves a relative address relative', () => {
      expect(choose(general('pages/thanks.html')).url).toBe(
        `pages/thanks.html?return=${encodeURIComponent(ADDRESS)}`
      );
    });

    it('never carries the login token, even when there is one', () => {
      const { url } = choose(general('https://survey.example.org/after'), { token: 'SECRET' });
      expect(url).not.toContain('SECRET');
      expect(url).not.toContain('token');
    });

    it('shows the thank-you view when there is no address to go to', () => {
      expect(choose(general(''))).toEqual({ kind: 'thank-you' });
    });
  });

  describe('questionnaire', () => {
    const general = {
      redirect_after_day: 'questionnaire',
      primary_redirect_url: 'https://other.example.org/',
      questionnaire: { url: 'https://q.example.org/app/' },
    };

    it('goes to the questionnaire with the token, and the extras, in the fragment', () => {
      expect(choose(general, { token: 'tok en' })).toEqual({
        kind: 'redirect',
        url:
          'https://q.example.org/app/#token=tok%20en&form=after_day' +
          `&return=${encodeURIComponent(ADDRESS)}&done=2&of=5`,
      });
    });

    it('puts nothing in the query string, where the host would see it', () => {
      const { url } = choose(general, { token: 'SECRET' });
      const beforeFragment = url.slice(0, url.indexOf('#'));
      expect(beforeFragment).toBe('https://q.example.org/app/');
      expect(beforeFragment).not.toContain('?');
    });

    it('names the post-day form, which the before-diary gate link never does', () => {
      expect(choose(general, { token: 'a' }).url).toContain('&form=after_day&');
      expect(questionnaireLink('https://q.example.org/app/', 'a')).not.toContain('form');
    });

    it('does not go to primary_redirect_url', () => {
      expect(choose(general, { token: 'a' }).url).not.toContain('other.example.org');
    });

    it('counts at most the days the study asks for', () => {
      const surplus = { ...diaries, '2026-06-15': done, '2026-06-16': done };
      expect(choose(general, { token: 'a', diaries: surplus, total: 3 }).url).toMatch(
        /&done=3&of=3$/
      );
    });

    it('shows the thank-you view when the login has ended', () => {
      expect(choose(general, { token: null })).toEqual({ kind: 'thank-you' });
      expect(choose(general, { token: '' })).toEqual({ kind: 'thank-you' });
    });
  });
});

describe('diaryAddress', () => {
  it('has no query or fragment', () => {
    expect(diaryAddress({ origin: 'https://a.org', pathname: '/d/' })).toBe('https://a.org/d/');
  });
});
