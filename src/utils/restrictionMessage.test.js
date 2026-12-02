import { describe, it, expect } from 'vitest';
import { restrictionMessage } from './restrictionMessage';

// #310: one message per case, in words
describe('restrictionMessage', () => {
  it.each([
    [{ kind: 'finished' }, 'You have completed both days. Thank you. You can still look at them.'],
    [
      { kind: 'upcoming', dateKey: '2026-03-14' },
      'There is nothing to fill in yet. Your next day opens on Saturday 14 March.',
    ],
    [
      { kind: 'cutoff', dateKey: '2026-04-30' },
      'This study has ended: the last day you could fill in was Thursday 30 April.',
    ],
    [
      { kind: 'waiting', needed: 'weekend' },
      'You have completed one day. You still need to fill in a weekend day, but there is none you can fill in right now.',
    ],
    [
      { kind: 'waiting', needed: 'weekday' },
      'You have completed one day. You still need to fill in a weekday day, but there is none you can fill in right now.',
    ],
    [{ kind: 'nothing' }, 'There is no day you can fill in right now.'],
  ])('says it for %j', (outcome, message) => {
    expect(restrictionMessage(outcome)).toBe(message);
  });

  it('says nothing when there is a day to fill in', () => {
    expect(restrictionMessage(null)).toBe('');
    expect(restrictionMessage(undefined)).toBe('');
  });
});
