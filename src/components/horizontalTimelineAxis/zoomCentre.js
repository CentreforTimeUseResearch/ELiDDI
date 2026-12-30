// Where the Timelines' scroll position should go when the zoom changes, so that
// the time at the centre of the visible area stays the time at the centre
// (docs/design/flows/navigate.md, state 7). Pure: pixels in, pixels out.
//
// The day is `widthBefore` px wide at the old zoom and `widthAfter` at the new
// one. `visiblePx` is the width of what can be seen of it (the window less the
// Dimension label gutter that covers the start of the scroller). The centre is
// that far along the day as a fraction, which the new width keeps. The result
// is never below 0; the browser holds it at the far end of the scroll range.
export function scrollToKeepCentre({ scrollLeft, visiblePx, widthBefore, widthAfter }) {
  const centreFraction = (scrollLeft + visiblePx / 2) / widthBefore;
  return Math.max(0, centreFraction * widthAfter - visiblePx / 2);
}
