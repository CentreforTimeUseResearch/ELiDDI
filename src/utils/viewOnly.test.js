import { describe, it, expect, afterEach } from 'vitest';
import { isDiaryViewOnly } from './viewOnly';
import { DIARY_STATUS } from '../store/diaryStatus';

// #318, epic #294: a completed Diary is view-only under weekday_weekend, and
// nowhere else
const realGlobals = globalThis.GLOBALS;
const restrict = (restriction) => {
  globalThis.GLOBALS = {
    DATA: {
      ...realGlobals.DATA,
      general: { ...realGlobals.DATA.general, day_restriction: restriction },
    },
  };
};
afterEach(() => {
  globalThis.GLOBALS = realGlobals;
});

const complete = { timelines: [], status: DIARY_STATUS.COMPLETE };
const inProgress = { timelines: [], status: DIARY_STATUS.IN_PROGRESS };

describe('isDiaryViewOnly', () => {
  it('is true for a completed Diary under weekday_weekend', () => {
    restrict({ mode: 'weekday_weekend' });

    expect(isDiaryViewOnly(complete)).toBe(true);
  });

  it('is false for a Diary still in progress, or none at all', () => {
    restrict({ mode: 'weekday_weekend' });

    expect(isDiaryViewOnly(inProgress)).toBe(false);
    expect(isDiaryViewOnly(undefined)).toBe(false);
    expect(isDiaryViewOnly({})).toBe(false);
  });

  it.each([
    ['fixed', { mode: 'fixed', fixed_days: ['2026-03-10', '2026-03-14'] }],
    ['any', { mode: 'any' }],
    ['no restriction', undefined],
  ])('is false for a completed Diary under %s', (_name, restriction) => {
    restrict(restriction);

    expect(isDiaryViewOnly(complete)).toBe(false);
  });

  it('follows the config as it is now, not as it was when the module loaded', () => {
    expect(isDiaryViewOnly(complete)).toBe(false);
    restrict({ mode: 'weekday_weekend' });
    expect(isDiaryViewOnly(complete)).toBe(true);
  });
});
