import { t } from '../../i18n/i18n';
import { formatOffsetAsClockTime } from '../../utils/time';

// The words said (and shown in the status bar, keyboardStatus.js) when a new
// block is made or cannot be: docs/design/flows/create-entry.md, Accessibility.
// Pure: the Timeline decides when to say them.

const MINUTES_PER_HOUR = 60;

function durationText(mins) {
  const hours = Math.floor(mins / MINUTES_PER_HOUR);
  const minutes = mins % MINUTES_PER_HOUR;
  if (hours === 0) {
    return t('createEntry.announce.duration.minutes', { minutes });
  }
  if (minutes === 0) {
    return hours === 1
      ? t('createEntry.announce.duration.hour')
      : t('createEntry.announce.duration.hours', { hours });
  }
  return hours === 1
    ? t('createEntry.announce.duration.hourMinutes', { minutes })
    : t('createEntry.announce.duration.hoursMinutes', { hours, minutes });
}

function limitText(limit) {
  const time = limit.atMins === undefined ? undefined : formatOffsetAsClockTime(limit.atMins);
  return t(`createEntry.announce.limit.${limit.kind}`, { time });
}

// "New entry 09:10 to 09:40, 30 minutes." and, when something cut it short,
// "Limited by the next entry at 09:40."
export function newEntryMessage({ startOffsetMins, endOffsetMins }, limit) {
  const range = t('timelineKeyboard.timeRange', {
    start: formatOffsetAsClockTime(startOffsetMins),
    end: formatOffsetAsClockTime(endOffsetMins),
  });
  const message = t('createEntry.announce.newEntry', {
    range,
    duration: durationText(endOffsetMins - startOffsetMins),
  });
  return limit ? `${message} ${limitText(limit)}` : message;
}

// reason: 'future' or 'covered' (noRoomReason in createSpan.js)
export function noRoomMessage(reason) {
  return t(`createEntry.announce.noRoom.${reason}`);
}
