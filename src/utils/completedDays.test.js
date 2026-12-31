import { describe, it, expect } from 'vitest';
import { completedDays, daysShown, daysRemaining } from './completedDays';
import { DIARY_STATUS } from '../store/diaryStatus';

const done = { timelines: [], status: DIARY_STATUS.COMPLETE };
const started = { timelines: [[{ id: 'a' }]], status: DIARY_STATUS.IN_PROGRESS };
const empty = { timelines: [], status: DIARY_STATUS.IN_PROGRESS };

describe('completedDays', () => {
  it('is 0 for no diaries, whatever is passed', () => {
    expect(completedDays({})).toBe(0);
    expect(completedDays(undefined)).toBe(0);
    expect(completedDays(null)).toBe(0);
    expect(completedDays('2026-06-15')).toBe(0);
  });

  it('counts only the complete ones', () => {
    const diaries = { '2026-06-13': done, '2026-06-14': started, '2026-06-15': empty };
    expect(completedDays(diaries)).toBe(1);
  });

  it('counts each complete day once', () => {
    const diaries = { '2026-06-13': done, '2026-06-14': done, '2026-06-15': done };
    expect(completedDays(diaries)).toBe(3);
  });

  it('ignores an entry that is not a diary', () => {
    expect(completedDays({ '2026-06-13': done, '2026-06-14': undefined, x: null })).toBe(1);
  });
});

describe('daysShown', () => {
  const two = { '2026-06-13': done, '2026-06-14': done };

  it('is the completed days while they are fewer than the study asks for', () => {
    expect(daysShown({ '2026-06-13': done }, 5)).toBe(1);
    expect(daysShown(two, 5)).toBe(2);
    expect(daysShown({}, 5)).toBe(0);
  });

  it('is the total once every day is done', () => {
    expect(daysShown(two, 2)).toBe(2);
  });

  it('never goes past the total when a surplus day was completed', () => {
    expect(daysShown({ ...two, '2026-06-15': done }, 2)).toBe(2);
  });
});

describe('daysRemaining', () => {
  const two = { '2026-06-13': done, '2026-06-14': done };

  it('is what is left to do', () => {
    expect(daysRemaining({}, 5)).toBe(5);
    expect(daysRemaining({ '2026-06-13': done }, 5)).toBe(4);
    expect(daysRemaining(two, 2)).toBe(0);
  });

  it('is never below zero', () => {
    expect(daysRemaining({ ...two, '2026-06-15': done }, 2)).toBe(0);
  });

  it('does not count a day in progress', () => {
    expect(daysRemaining({ '2026-06-13': started }, 2)).toBe(2);
  });
});
