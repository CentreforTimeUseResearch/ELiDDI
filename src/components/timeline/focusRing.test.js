import { describe, it, expect } from 'vitest';
import { FocusRing } from './focusRing';
import { Y_AXIS, X_AXIS } from './entryResizeController';

// the ring's two rects (halo and line) as [cross position, cross size] attributes
function ringBox(axis, getEntryCrossBox, stop) {
  const container = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const ring = new FocusRing({
    container,
    axis,
    getPxPerMinute: () => 2,
    crossBox: { start: 0, size: 60 },
    getEntryCrossBox,
  });
  ring.show(stop);
  const rect = container.querySelector('.focus-ring-line');
  const crossSize = axis.sizeAttr === 'height' ? 'width' : 'height';
  return [rect.getAttribute(axis.crossAttr), rect.getAttribute(crossSize)];
}

describe('FocusRing', () => {
  const span = { startOffsetMins: 0, endOffsetMins: 30 };

  it('goes round the whole row for a slot, or an Entry that has no lane to itself', () => {
    expect(ringBox(X_AXIS, undefined, span)).toEqual(['0', '60']);
    expect(ringBox(X_AXIS, () => undefined, { id: 1, ...span })).toEqual(['0', '60']);
  });

  // #424: an Entry overlapped by another is drawn in a lane, so is its ring
  it("goes round an Entry's own lane", () => {
    const lane = { start: 30, size: 30 };
    expect(ringBox(X_AXIS, () => lane, { id: 2, ...span })).toEqual(['30', '30']);
  });

  it('asks for the lane of an Entry by id, id 0 included, and never for a slot', () => {
    const asked = [];
    const getEntryCrossBox = (id) => {
      asked.push(id);
      return undefined;
    };
    ringBox(Y_AXIS, getEntryCrossBox, { id: 0, ...span });
    ringBox(Y_AXIS, getEntryCrossBox, span);
    expect(asked).toEqual([0]);
  });
});
