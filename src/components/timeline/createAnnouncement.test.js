import { describe, it, expect } from 'vitest';
import { newEntryMessage, noRoomMessage } from './createAnnouncement';

// offsets are minutes after 04:00: 300 is 09:00
describe('newEntryMessage', () => {
  it('says the range and the length', () => {
    expect(newEntryMessage({ startOffsetMins: 310, endOffsetMins: 340 })).toBe(
      'New entry 09:10 to 09:40, 30 minutes.'
    );
  });

  it('says hours and minutes the way a person would', () => {
    const say = (start, end) => newEntryMessage({ startOffsetMins: start, endOffsetMins: end });

    expect(say(300, 360)).toBe('New entry 09:00 to 10:00, 1 hour.');
    expect(say(300, 370)).toBe('New entry 09:00 to 10:10, 1 hour 10 minutes.');
    expect(say(300, 420)).toBe('New entry 09:00 to 11:00, 2 hours.');
    expect(say(300, 430)).toBe('New entry 09:00 to 11:10, 2 hours 10 minutes.');
  });

  it('adds what cut it short', () => {
    const span = { startOffsetMins: 310, endOffsetMins: 340 };

    expect(newEntryMessage(span, { kind: 'nextEntry', atMins: 340 })).toBe(
      'New entry 09:10 to 09:40, 30 minutes. Limited by the next entry at 09:40.'
    );
    expect(newEntryMessage(span, { kind: 'previousEntry', atMins: 310 })).toContain(
      'Limited by the previous entry, which ends at 09:10.'
    );
    expect(newEntryMessage(span, { kind: 'now' })).toContain('Limited by the current time.');
    expect(newEntryMessage(span, { kind: 'dayEnd' })).toContain('Limited by the end of the day.');
    expect(newEntryMessage(span, { kind: 'dayStart' })).toContain(
      'Limited by the start of the day.'
    );
  });
});

describe('noRoomMessage', () => {
  it('gives the reason', () => {
    expect(noRoomMessage('future')).toBe('No room here: it is after the current time.');
    expect(noRoomMessage('covered')).toBe('No room here: there is already an entry at this time.');
  });
});
