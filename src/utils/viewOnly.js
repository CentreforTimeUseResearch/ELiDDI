import { dayRestriction } from '../config/appConfig';
import { DIARY_STATUS } from '../store/diaryStatus';

// Is this Diary view-only? Under a weekday_weekend day restriction a completed
// Diary can be looked at but not changed (epic #294, docs/design/flows/
// navigate.md): changing one would return it to in progress, which would lift
// the weekday/weekend lock and, once its deadline passed, make a finished
// Diary eligible for deletion. Under `fixed` and `any` a completed Diary stays
// editable, as before.
//
// The one rule, read by the reducer (which refuses the changes, so no path can
// bypass it) and by the timeline and its keyboard (which say why, instead of
// failing silently). diary is the store's { timelines, status }, or undefined.
export function isDiaryViewOnly(diary) {
  return dayRestriction()?.mode === 'weekday_weekend' && diary?.status === DIARY_STATUS.COMPLETE;
}
