import { describe, it, expect } from 'vitest';
import { dragDoneMessage, dragLimitMessage } from './dragAnnouncement';
import { dragLimitReason } from './limitReason';

// offsets are minutes after 04:00: 160 is 06:40
describe('dragDoneMessage', () => {
  it('says where a moved Entry now is', () => {
    expect(dragDoneMessage({ edge: 'body', currentStart: 160, currentEnd: 190 })).toBe(
      'Moved to 06:40 to 07:10.'
    );
  });

  it('says a resize is a resize', () => {
    expect(dragDoneMessage({ edge: 'end', currentStart: 120, currentEnd: 170 })).toBe(
      'Resized to 06:00 to 06:50.'
    );
  });

  it('says which neighbouring boundary moved with it', () => {
    const next = { startOffsetMins: 170, endOffsetMins: 180, startMoved: true, endMoved: false };
    const previous = {
      startOffsetMins: 100,
      endOffsetMins: 120,
      startMoved: false,
      endMoved: true,
    };

    expect(dragDoneMessage({ edge: 'end', currentStart: 120, currentEnd: 170 }, [next])).toBe(
      'Resized to 06:00 to 06:50. The next entry now starts at 06:50.'
    );
    expect(dragDoneMessage({ edge: 'start', currentStart: 120, currentEnd: 170 }, [previous])).toBe(
      'Resized to 06:00 to 06:50. The previous entry now ends at 06:00.'
    );
  });

  it('adds the limit that stopped it', () => {
    const drag = { edge: 'end', currentStart: 120, currentEnd: 130, atLimit: true, reason: 'why' };

    expect(dragDoneMessage(drag)).toBe('Resized to 06:00 to 06:10. Limit reached: why.');
  });
});

describe('dragLimitMessage', () => {
  it('says the reason', () => {
    expect(dragLimitMessage({ reason: 'start of the day' })).toBe(
      'Limit reached: start of the day.'
    );
  });
});

describe('dragLimitReason', () => {
  const stopped = {
    kind: 'move',
    direction: 1,
    start: 0,
    end: 30,
    nowLimitMins: 600,
    neighbours: [],
  };

  it('names the day edges and now, by the way the Respondent was going', () => {
    expect(dragLimitReason({ ...stopped, direction: -1 })).toBe('start of the day');
    expect(dragLimitReason({ ...stopped, start: 1410, end: 1440 })).toBe('end of the day');
    expect(dragLimitReason({ ...stopped, start: 570, end: 600 })).toBe("can't go past now");
  });

  it('does not blame the start of the day for a stop going later', () => {
    expect(dragLimitReason(stopped)).toBe('an entry must last at least 10 minutes');
  });

  it('names a neighbour squeezed to the shortest an entry can be', () => {
    const squeezed = { startOffsetMins: 40, endOffsetMins: 50 };

    expect(dragLimitReason({ ...stopped, kind: 'end', neighbours: [squeezed] })).toBe(
      "the neighbouring entry can't be shorter than 10 minutes"
    );
  });
});
