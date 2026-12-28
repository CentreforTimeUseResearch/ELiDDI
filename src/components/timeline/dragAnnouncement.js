import { t } from '../../i18n/i18n';
import { formatOffsetAsClockTime } from '../../utils/time';

// The words said (and shown in the status bar, keyboardStatus.js) when a pointer
// move or resize ends or runs into a limit: docs/design/flows/move-resize.md,
// Accessibility. The keyboard grab says the same things step by step
// (timelineKeyboard.js). Pure: the Timeline decides when to say them.

const time = formatOffsetAsClockTime;

// "Moved to 06:40 to 07:10. The next entry now starts at 07:10."
// `drag`: { edge, currentStart, currentEnd, atLimit, reason }. `neighbours`: the
// Entries whose boundary moved, each { startOffsetMins, endOffsetMins,
// startMoved, endMoved }.
export function dragDoneMessage(drag, neighbours = []) {
  const range = t('timelineKeyboard.timeRange', {
    start: time(drag.currentStart),
    end: time(drag.currentEnd),
  });
  const parts = [
    t(drag.edge === 'body' ? 'timeline.drag.moved' : 'timeline.drag.resized', { range }),
  ];
  for (const neighbour of neighbours) {
    if (neighbour.startMoved) {
      parts.push(t('timelineKeyboard.step.nextStarts', { time: time(neighbour.startOffsetMins) }));
    }
    if (neighbour.endMoved) {
      parts.push(t('timelineKeyboard.step.previousEnds', { time: time(neighbour.endOffsetMins) }));
    }
  }
  if (drag.atLimit && drag.reason) {
    parts.push(t('timelineKeyboard.step.limit', { reason: drag.reason }));
  }
  return parts.join(' ');
}

// "Limit reached: the neighbouring entry can't be shorter than 10 minutes."
export function dragLimitMessage(drag) {
  return t('timelineKeyboard.step.limit', { reason: drag.reason });
}
