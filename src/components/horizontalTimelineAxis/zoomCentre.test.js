import { describe, it, expect } from 'vitest';
import { scrollToKeepCentre } from './zoomCentre';

// a window showing 1000px of the day (the label gutter already taken off)
const visiblePx = 1000;

describe('scrollToKeepCentre', () => {
  it('keeps the middle of the window on the same part of the day when zooming in', () => {
    // the middle is at 1500px of a 3000px day: half way. At 6000px wide, half way is 3000px.
    const scrollLeft = scrollToKeepCentre({
      scrollLeft: 1000,
      visiblePx,
      widthBefore: 3000,
      widthAfter: 6000,
    });

    expect(scrollLeft + visiblePx / 2).toBe(3000);
    expect(scrollLeft).toBe(2500);
  });

  it('and when zooming out', () => {
    const scrollLeft = scrollToKeepCentre({
      scrollLeft: 2500,
      visiblePx,
      widthBefore: 6000,
      widthAfter: 3000,
    });

    expect(scrollLeft).toBe(1000);
  });

  it('is the same fraction of the day at any zoom, not the same pixel', () => {
    const before = { scrollLeft: 900, visiblePx: 1112, widthBefore: 5040 };
    const after = scrollToKeepCentre({ ...before, widthAfter: 5760 });

    const centreBefore = (before.scrollLeft + before.visiblePx / 2) / before.widthBefore;
    const centreAfter = (after + before.visiblePx / 2) / 5760;
    expect(centreAfter).toBeCloseTo(centreBefore, 10);
  });

  it('never goes before the start of the day', () => {
    // the middle is near the start: after zooming out the window would start before 0
    expect(
      scrollToKeepCentre({ scrollLeft: 0, visiblePx, widthBefore: 6000, widthAfter: 3000 })
    ).toBe(0);
  });

  it('leaves the scroll alone when the width does not change', () => {
    expect(
      scrollToKeepCentre({ scrollLeft: 1234, visiblePx, widthBefore: 4000, widthAfter: 4000 })
    ).toBe(1234);
  });
});
