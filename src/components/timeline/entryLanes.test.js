import { describe, it, expect } from 'vitest';
import { assignLanes, laneBox } from './entryLanes';

const entry = (id, startOffsetMins, endOffsetMins) => ({ id, startOffsetMins, endOffsetMins });
const lanesOf = (entries) => Object.fromEntries(assignLanes(entries));

describe('assignLanes', () => {
  it('gives an Entry that overlaps nothing the whole row', () => {
    expect(lanesOf([entry(1, 0, 30), entry(2, 60, 90)])).toEqual({
      1: { lane: 0, laneCount: 1 },
      2: { lane: 0, laneCount: 1 },
    });
  });

  it('puts two overlapping Entries in two lanes, the earlier first', () => {
    expect(lanesOf([entry(2, 10, 50), entry(1, 0, 30)])).toEqual({
      1: { lane: 0, laneCount: 2 },
      2: { lane: 1, laneCount: 2 },
    });
  });

  it('does not count Entries that only touch as overlapping', () => {
    expect(lanesOf([entry(1, 0, 30), entry(2, 30, 60)])).toEqual({
      1: { lane: 0, laneCount: 1 },
      2: { lane: 0, laneCount: 1 },
    });
  });

  it('reuses a lane that is free again, and sizes the cluster by its peak', () => {
    // 1 and 2 overlap; 3 starts after 1 ends but overlaps 2, so takes 1's lane
    expect(lanesOf([entry(1, 0, 30), entry(2, 10, 70), entry(3, 40, 60)])).toEqual({
      1: { lane: 0, laneCount: 2 },
      2: { lane: 1, laneCount: 2 },
      3: { lane: 0, laneCount: 2 },
    });
  });

  it('opens a third lane when three are on at once', () => {
    expect(lanesOf([entry(1, 0, 60), entry(2, 10, 60), entry(3, 20, 60)])).toEqual({
      1: { lane: 0, laneCount: 3 },
      2: { lane: 1, laneCount: 3 },
      3: { lane: 2, laneCount: 3 },
    });
  });

  it('keeps clusters apart: a later pair does not narrow an earlier lone Entry', () => {
    expect(lanesOf([entry(1, 0, 30), entry(2, 60, 120), entry(3, 90, 150)])).toEqual({
      1: { lane: 0, laneCount: 1 },
      2: { lane: 0, laneCount: 2 },
      3: { lane: 1, laneCount: 2 },
    });
  });

  it('breaks a tie on the start time by the id, so the order is stable', () => {
    expect(lanesOf([entry(5, 0, 30), entry(3, 0, 30)])).toEqual({
      3: { lane: 0, laneCount: 2 },
      5: { lane: 1, laneCount: 2 },
    });
  });

  it('has nothing for no Entries, and does not change the array it is given', () => {
    expect(assignLanes([]).size).toBe(0);
    const entries = [entry(2, 10, 50), entry(1, 0, 30)];
    assignLanes(entries);
    expect(entries.map((e) => e.id)).toEqual([2, 1]);
  });
});

describe('laneBox', () => {
  const box = { start: 100, size: 60 };

  it('is the whole box for an Entry with no company, or no placement', () => {
    expect(laneBox(box, { lane: 0, laneCount: 1 })).toBe(box);
    expect(laneBox(box, undefined)).toBe(box);
  });

  it('divides the box equally between the lanes', () => {
    expect(laneBox(box, { lane: 0, laneCount: 2 })).toEqual({ start: 100, size: 30 });
    expect(laneBox(box, { lane: 1, laneCount: 2 })).toEqual({ start: 130, size: 30 });
    expect(laneBox(box, { lane: 2, laneCount: 3 })).toEqual({ start: 140, size: 20 });
  });
});
