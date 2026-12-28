import { MINUTES_PER_DAY, MIN_ENTRY_DURATION_MINS } from './timelineConstants';
import { t } from '../../i18n/i18n';

// Which limit held a move or resize back, as the phrase that follows "Limit
// reached: " in an announcement. Shared by the keyboard grab and the pointer
// drag, so the two say the same thing. Pure.
//
// `kind`: 'move' (the whole Entry), 'start' or 'end' (that edge). `direction`:
// -1 if the Respondent was asking for earlier, +1 for later. `start` and `end`
// are where the Entry stopped; `neighbours` the Entries it is moving a boundary
// of, as { startOffsetMins, endOffsetMins }.
export function dragLimitReason({ kind, direction, start, end, nowLimitMins, neighbours }) {
  const movesStart = kind === 'move' || kind === 'start';
  const movesEnd = kind === 'move' || kind === 'end';
  if (direction < 0 && movesStart && start === 0) {
    return t('grabSession.limit.startOfDay');
  }
  if (direction > 0 && movesEnd && end === MINUTES_PER_DAY) {
    return t('grabSession.limit.endOfDay');
  }
  if (direction > 0 && movesEnd && end === nowLimitMins) {
    return t('grabSession.limit.now');
  }
  if (
    neighbours.some(
      (neighbour) => neighbour.endOffsetMins - neighbour.startOffsetMins === MIN_ENTRY_DURATION_MINS
    )
  ) {
    return t('grabSession.limit.neighbourMin', { minutes: MIN_ENTRY_DURATION_MINS });
  }
  return t('grabSession.limit.entryMin', { minutes: MIN_ENTRY_DURATION_MINS });
}
