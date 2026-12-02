import { dayRestriction } from '../config/appConfig';
import { DIARY_STATUS } from '../store/diaryStatus';
import { getDayBoundaryInMinutes, formatDateKeyAsLongDate } from './time';
import { getDayDeadline, isDayExpired } from './permittedDays';
import { hasEntries } from './expiry';
import { t } from '../i18n/i18n';

// Telling a Respondent, when the diary opens, which of their days will be
// deleted at its deadline unless they complete it (epic #294, docs/design/
// flows/navigate.md "Notices"). The deletion itself is utils/expiry.js; this is
// the warning that goes before it.

// The Diaries a Respondent has started, not finished and could still lose: under
// weekday_weekend, incomplete, with something in them, not yet past their
// deadline. Soonest deadline first -> [{ dateKey, deadline }], deadline a timestamp
export function daysToWarnAbout(store, now = new Date()) {
  const restriction = dayRestriction();
  if (restriction?.mode !== 'weekday_weekend') {
    return [];
  }
  const boundary = getDayBoundaryInMinutes();
  return Object.entries(store.getState().diaries ?? {})
    .filter(
      ([dateKey, diary]) =>
        diary?.status !== DIARY_STATUS.COMPLETE &&
        hasEntries(diary) &&
        !isDayExpired(restriction, diary, dateKey, now, boundary)
    )
    .map(([dateKey]) => ({ dateKey, deadline: getDayDeadline(restriction, dateKey, boundary) }))
    .sort((a, b) => a.deadline - b.deadline || (a.dateKey < b.dateKey ? -1 : 1));
}

const pad = (number) => String(number).padStart(2, '0');

// "Monday 9 March will be deleted at 04:00 on Thursday 12 March unless you
// complete it." The deadline's own clock time and day, local, as the Respondent
// sees them
export function deadlineMessage(dateKey, deadline) {
  const moment = new Date(deadline);
  const deadlineDay = `${moment.getFullYear()}-${pad(moment.getMonth() + 1)}-${pad(moment.getDate())}`;
  return t('deadline.warning', {
    day: formatDateKeyAsLongDate(dateKey),
    time: `${pad(moment.getHours())}:${pad(moment.getMinutes())}`,
    deadlineDay: formatDateKeyAsLongDate(deadlineDay),
  });
}
