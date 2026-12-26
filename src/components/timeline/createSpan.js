import { getCurrentOffsetMins, getCurrentDiaryDateKey } from '../../utils/time';
import { MINUTES_PER_DAY, MIN_ENTRY_DURATION_MINS } from './timelineConstants';

// how long the block made by a plain click or tap is (docs/design/flows/create-entry.md)
export const DEFAULT_NEW_ENTRY_MINS = 30;

// the latest offset an Entry may end at: the end of the day, or on the actual
// current Diary day "now" - floored to the grid, like every other offset, so
// the limit never lands on a minute no other time in the app produces
export function getNowLimitOffsetMins(currentDate) {
  return currentDate === getCurrentDiaryDateKey()
    ? Math.floor(getCurrentOffsetMins() / MIN_ENTRY_DURATION_MINS) * MIN_ENTRY_DURATION_MINS
    : MINUTES_PER_DAY;
}

// The span a create gesture makes, from the 10-minute slot it began on
// (anchorMins) to the slot the pointer is now on (currentMins). Leave
// currentMins out for a plain click or tap, which makes a default-length
// block instead. Both are slot-start offsets (multiples of 10).
//
// A single-choice Dimension never overlaps, so the span is clamped to the
// free space around the anchor slot; a multiple-choice one may overlap its
// neighbours. Either way it stays inside the day and no later than "now".
//
// -> { startOffsetMins, endOffsetMins, atLimit }, atLimit being whether a
// limit cut the span short of what was asked for; or null when there is no
// room at all (the anchor slot is covered, or is not yet in the past)
export function clampCreateSpan({
  anchorMins,
  currentMins,
  entries,
  singleChoice,
  nowLimitMins,
  defaultLengthMins = DEFAULT_NEW_ENTRY_MINS,
}) {
  const anchorEndMins = anchorMins + MIN_ENTRY_DURATION_MINS;
  let lower = 0;
  let upper = Math.min(MINUTES_PER_DAY, nowLimitMins);
  if (singleChoice) {
    const covered = entries.some(
      (entry) => entry.startOffsetMins < anchorEndMins && entry.endOffsetMins > anchorMins
    );
    if (covered) {
      return null;
    }
    lower = entries
      .filter((entry) => entry.endOffsetMins <= anchorMins)
      .reduce((max, entry) => Math.max(max, entry.endOffsetMins), lower);
    upper = entries
      .filter((entry) => entry.startOffsetMins >= anchorEndMins)
      .reduce((min, entry) => Math.min(min, entry.startOffsetMins), upper);
  }
  if (anchorMins < lower || anchorEndMins > upper) {
    return null;
  }

  let startOffsetMins = anchorMins;
  let wantedEndMins;
  if (currentMins === undefined) {
    wantedEndMins = anchorMins + defaultLengthMins;
  } else if (currentMins >= anchorMins) {
    wantedEndMins = currentMins + MIN_ENTRY_DURATION_MINS;
  } else {
    startOffsetMins = Math.max(currentMins, lower);
    wantedEndMins = anchorEndMins;
    return {
      startOffsetMins,
      endOffsetMins: wantedEndMins,
      atLimit: startOffsetMins !== currentMins,
    };
  }
  const endOffsetMins = Math.min(wantedEndMins, upper);
  return { startOffsetMins, endOffsetMins, atLimit: endOffsetMins !== wantedEndMins };
}

// What cut a span short, for the announcement ("Limited by the next entry at
// 09:40"). Call it with the span clampCreateSpan returned for the same input.
// -> undefined when nothing did, else { kind, atMins } with kind one of
// 'nextEntry', 'previousEntry', 'now', 'dayEnd', 'dayStart'; atMins is the
// neighbour's edge for the two entry kinds
export function limitReason({ anchorMins, span, entries, singleChoice, nowLimitMins }) {
  if (!span?.atLimit) {
    return undefined;
  }
  if (span.startOffsetMins < anchorMins) {
    // painted backwards: the start was held back
    const previous = singleChoice
      ? entries.find((entry) => entry.endOffsetMins === span.startOffsetMins)
      : undefined;
    return previous
      ? { kind: 'previousEntry', atMins: previous.endOffsetMins }
      : { kind: 'dayStart' };
  }
  const next = singleChoice
    ? entries.find((entry) => entry.startOffsetMins === span.endOffsetMins)
    : undefined;
  if (next) {
    return { kind: 'nextEntry', atMins: next.startOffsetMins };
  }
  return nowLimitMins < MINUTES_PER_DAY ? { kind: 'now' } : { kind: 'dayEnd' };
}

// Why a click on this slot makes no block: 'future' (it is not yet in the
// past, on the current day) or 'covered' (an Entry is already there, or the
// slot is boxed in)
export function noRoomReason({ anchorMins, nowLimitMins }) {
  return anchorMins + MIN_ENTRY_DURATION_MINS > Math.min(MINUTES_PER_DAY, nowLimitMins)
    ? 'future'
    : 'covered';
}
