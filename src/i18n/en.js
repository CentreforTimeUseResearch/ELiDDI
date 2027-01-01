// The reference catalogue (docs/adr/0008-ui-strings-from-a-message-catalogue.md).
// Flat dotted keys, namespaced by component; `{name}` placeholders are filled
// by t()'s params argument. Every user-facing string belongs here - a literal
// in a component is a review flag. A new language is a copy of this file,
// translated, registered in i18n.js; keys it leaves out fall back to these.
export default {
  'login.title': 'Log in',
  'login.codeLabel': 'Login code',
  'login.codeHint':
    '8 letters and numbers, like ABCD-EFGH. Capital letters and the hyphen are optional.',
  'login.submit': 'Log in',
  'login.submitting': 'Logging in…',
  'login.notice.logout': 'You have logged out.',
  'login.notice.expired': 'Your session has ended. Please log in again.',
  'login.gate.loading': 'Loading your diary…',
  'login.gate.loadFailed': 'Your diary could not be loaded. Check your connection and try again.',
  'login.gate.retry': 'Try again',
  'login.gate.outdated':
    'This page is out of date and cannot open your diary safely. Reload the page to continue.',
  'login.gate.reload': 'Reload the page',
  'login.gate.logout': 'Log out',

  // The questionnaire gate (docs/design/flows/questionnaire-gate.md)
  'questionnaire.gate.title': 'Questionnaire',
  'questionnaire.gate.checking': 'Checking your questionnaire…',
  'questionnaire.gate.checkFailed':
    'We could not check your questionnaire. Check your connection and try again.',
  'questionnaire.gate.required': 'Please complete the questionnaire before you start your diary.',
  'questionnaire.gate.start': 'Start the questionnaire',
  'questionnaire.gate.continue': 'Continue the questionnaire',
  'questionnaire.gate.ineligible':
    'Thank you for your time. Your answers show that you cannot take part in the diary part of this study.',
  'questionnaire.gate.retry': 'Try again',
  'questionnaire.gate.logout': 'Log out',

  // The no-JS layer (scripts/lib/generateNoJs.js), built at deploy time in the
  // study's language: a heading, a paragraph and a link to the no-JS diary.
  // The backend serves that diary (ADR 0010) with the words below it, which the
  // build publishes as messages.json (scripts/lib/studyFiles.js)
  'noJs.heading': 'Time use diary',
  'noJs.fallback.text':
    'This diary works best with JavaScript turned on. If you cannot use JavaScript, you can fill in a simpler version of the diary instead.',
  'noJs.fallback.link': 'Open the simpler version of the diary',
  // shown without JavaScript when there is no simpler version to link to (#389)
  'noJs.needsJavascript.text':
    'This diary needs JavaScript to work. Please turn JavaScript on in your browser, or use a different browser, and then reload this page.',
  'noJs.submit': 'Diary Complete',
  'noJs.progress': 'Diary progress: {chunk} of {total}',
  'noJs.notAnswered': 'Not answered',
  'noJs.markAll': 'Mark all relevant boxes',
  'noJs.continueUntilNext':
    'Continue this activity until next entry (if checked you can leave the between entries blank)',
  'noJs.nav.slot': '{timeSlot} time slot navigation',
  'noJs.nav.backHour': 'Skip backwards one hour',
  'noJs.nav.backTenMinutes': 'Skip backwards ten minutes',
  'noJs.nav.forwardTenMinutes': 'Skip forward ten minutes',
  'noJs.nav.forwardHour': 'Skip forward one hour',
  'noJs.nav.chunks': 'Jump to time chunk',
  'noJs.nav.backThreeHours': 'Skip backwards three hours',
  'noJs.nav.forwardThreeHours': 'Skip forward three hours',

  // Timeline names and the keyboard grab announcements (timelineKeyboard.js,
  // grabSession.js). {range} is "04:50 to 05:30"; {arrows} is "Up and Down
  // arrow keys" built from keyboardHelp.key.* names
  'timelineKeyboard.timeline': '{dimension} timeline',
  'timelineKeyboard.timeRange': '{start} to {end}',
  'timelineKeyboard.entryName': '{activity}, {range}, {dimension}',
  'timelineKeyboard.slotName': 'Add entry at {time}, {dimension}',
  'timelineKeyboard.arrowKeys': '{previous} and {next} arrow keys',
  'timelineKeyboard.grabbed':
    'Grabbed {name}, {range}. {arrows} move it. Shift with an arrow key changes its end; Alt and Shift with an arrow key change its start. Enter to confirm, Escape to cancel.',
  'timelineKeyboard.step.now': 'Now {range}.',
  'timelineKeyboard.step.nextStarts': 'The next entry now starts at {time}.',
  'timelineKeyboard.step.previousEnds': 'The previous entry now ends at {time}.',
  'timelineKeyboard.step.limit': 'Limit reached: {reason}.',
  'timelineKeyboard.theEntry': 'The entry',
  'timelineKeyboard.noChange': 'No change. {name} stays at {range}.',
  'timelineKeyboard.done': 'Done. {name} is now {range}.',
  'timelineKeyboard.cancelled': 'Cancelled. {name} is back at {range}.',
  'grabSession.limit.startOfDay': 'start of the day',
  'grabSession.limit.endOfDay': 'end of the day',
  'grabSession.limit.now': "can't go past now",
  'grabSession.limit.neighbourMin':
    "the neighbouring entry can't be shorter than {minutes} minutes",
  'grabSession.limit.entryMin': 'an entry must last at least {minutes} minutes',

  // on-screen feedback while dragging / creating; {text} is a time range
  'timeline.withLimit': '{text} · limit',
  // said when a pointer move or resize ends (dragAnnouncement.js)
  'timeline.drag.moved': 'Moved to {range}.',
  'timeline.drag.resized': 'Resized to {range}.',
  'createPreview.noRoom': 'No room here',
  // spoken (and shown in the status bar) when a new block is made or cannot be
  // (create-entry flow, Accessibility; createAnnouncement.js)
  'createEntry.announce.newEntry': 'New entry {range}, {duration}.',
  'createEntry.announce.duration.minutes': '{minutes} minutes',
  'createEntry.announce.duration.hour': '1 hour',
  'createEntry.announce.duration.hours': '{hours} hours',
  'createEntry.announce.duration.hourMinutes': '1 hour {minutes} minutes',
  'createEntry.announce.duration.hoursMinutes': '{hours} hours {minutes} minutes',
  'createEntry.announce.limit.nextEntry': 'Limited by the next entry at {time}.',
  'createEntry.announce.limit.previousEntry':
    'Limited by the previous entry, which ends at {time}.',
  'createEntry.announce.limit.now': 'Limited by the current time.',
  'createEntry.announce.limit.dayEnd': 'Limited by the end of the day.',
  'createEntry.announce.limit.dayStart': 'Limited by the start of the day.',
  'createEntry.announce.noRoom.future': 'No room here: it is after the current time.',
  'createEntry.announce.noRoom.covered': 'No room here: there is already an entry at this time.',
  'entryCommands.overlap':
    'This overlaps with your existing "{activity}" entry ({start}–{end}). Adjust the time, or edit/delete that entry first.',

  'horizontalTimelineAxis.zoomIn': 'Zoom in',
  'horizontalTimelineAxis.zoomOut': 'Zoom out',
  'horizontalTimelineAxis.zoom': 'Zoom {percent}%',
  'horizontalTimelineAxis.zoomClosest': 'Zoom {percent}%, the closest view',
  'horizontalTimelineAxis.zoomWholeDay': 'Zoom {percent}%, the whole day is showing',
  'horizontalTimelineStack.dimensions': 'Dimensions',
  'timelinePicker.label': 'Dimension',

  'login.failure.empty': 'Enter your login code.',
  'login.failure.invalid': 'That code was not recognised. Check it and try again.',
  'login.failure.rateLimited.one': 'Too many attempts. Please wait {minutes} minute and try again.',
  'login.failure.rateLimited.other':
    'Too many attempts. Please wait {minutes} minutes and try again.',
  'login.failure.rateLimited.unknown':
    'Too many attempts. Please wait a few minutes and try again.',
  'login.failure.network': 'Could not reach the server. Check your connection and try again.',
  'login.failure.server': 'Something went wrong on the server. Please try again later.',

  // the checks (src/validation/rules); {from}/{to} are clock times
  'validation.noGaps.title': 'No gaps in Primary activity',
  'validation.noGaps.none': 'No Primary activity has been recorded.',
  'validation.noGaps.missing': 'Primary activity is missing from {from} to {to}.',
  'validation.noGaps.missingMore.one':
    'Primary activity is missing from {from} to {to} (and {more} more gap).',
  'validation.noGaps.missingMore.other':
    'Primary activity is missing from {from} to {to} (and {more} more gaps).',
  'validation.differ.title': 'Primary and Secondary activity differ',
  'validation.differ.message':
    '"{activity}" is recorded as both Primary and Secondary activity from {from} to {to}.',
  'validation.sleep.title': 'At least {hours} hours of sleep',
  'validation.sleep.message': '{recorded} of sleep recorded (less than {minimum}).',
  'validation.duration.hours': '{hours}h',
  'validation.duration.minutes': '{minutes}m',
  'validation.duration.hoursMinutes': '{hours}h {minutes}m',
  'validation.eating.title': 'Eating or drinking recorded',
  'validation.eating.message': 'No eating or drinking recorded.',

  'validationPanel.title': 'Checks',
  'validationPanel.close': 'Close checks',
  'validationPanel.empty': 'No checks are set for this study.',
  'validationPanel.passed': 'passed',
  'validationPanel.failed': 'failed',
  'validationPanel.advice': '(advice)',
  'validationPanel.hint':
    'The checks that are not marked as advice must pass before you can complete this Diary.',
  'validationPanel.complete': 'Diary complete',
  'validationPanel.sending': 'Sending…',
  'validationPanel.submitted': 'This Diary has been submitted. Thank you.',
  'validationPanel.confirm.title': 'Are you sure?',
  'validationPanel.confirm.intro': 'These checks are not met:',
  'validationPanel.confirm.submitAnyway': 'Submit anyway',
  'validationPanel.confirm.goBack': 'Go back',
  'validationPanel.discard.title': 'Complete this day and delete the others?',
  'validationPanel.discard.intro':
    'You can complete only one {kind} day. Completing this one deletes the {kind} days you started but did not finish:',
  'validationPanel.discard.confirm': 'Complete and delete',
  'validationPanel.discard.goBack': 'Go back',
  // The thank-you view after a submitted day (docs/design/flows/submit-redirect.md). Plurals
  // are explicit keys: there is no plural engine (ADR 0008)
  'diary.heading': 'Time use diary',
  'thankYou.title': 'Thank you',
  'thankYou.progress': 'You have completed {done} of {total} days.',
  'thankYou.remaining.one': '1 day left.',
  'thankYou.remaining.other': '{count} days left.',
  'thankYou.all.one': 'You have completed your day. Thank you.',
  'thankYou.all.other': 'You have completed all {total} days. Thank you.',
  'thankYou.back': 'Back to the diary',
  'thankYou.logout': 'Log out',
  'restriction.finished': 'You have completed both days. Thank you. You can still look at them.',
  'restriction.upcoming': 'There is nothing to fill in yet. Your next day opens on {day}.',
  'restriction.cutoff': 'This study has ended: the last day you could fill in was {day}.',
  'restriction.waiting':
    'You have completed one day. You still need to fill in a {kind} day, but there is none you can fill in right now.',
  'restriction.nothing': 'There is no day you can fill in right now.',
  'timeline.notPermitted': 'The study does not allow entries on this day.',
  'dayKind.weekday': 'weekday',
  'dayKind.weekend': 'weekend',
  'validationPanel.failure.unauthorized':
    'Your login has run out. Log in again, then press Diary complete again. Your Diary has not been lost.',
  'validationPanel.failure.network':
    'The Diary could not be sent. Check your connection and try again.',
  'validationPanel.failure.http':
    'The server could not accept the Diary (error {status}). Try again in a moment.',
  'validationPanel.failure.noDiary': 'There is no Diary to send yet.',

  // joins a list of names: "a and b", "a, b and c" (ADR 0008: no plural/list
  // engine - the pieces are keys, the joining logic stays in the caller)
  'common.listAnd': ' and ',
  'common.listSeparator': ', ',

  'dialog.close': 'close',
  'dialog.skip': 'skip',
  'dialog.cancel': 'cancel',
  'resetDialog.message': "Clear every entry for the selected day? This can't be undone.",
  'resetDialog.confirm': 'Clear this day',
  'resetDialog.label': 'Clear this day',

  // joins sentence fragments ("Choose an activity. An entry must last…")
  'common.sentenceJoin': '. ',

  'datePicker.label': 'Choose date:',
  'datePicker.dialogLabel': 'Choose a day',
  'datePicker.daysLabel': 'Days in this diary',
  'datePicker.intro': 'Choose the day you are filling in',
  'datePicker.dayStatus': '{date}: {status}',
  'deadline.warning': '{day} will be deleted at {time} on {deadlineDay} unless you complete it.',
  'deadline.started':
    'You have started {day}. Complete it by {time} on {deadlineDay}, or it will be deleted.',
  'deadline.line': 'Complete this day by {time} on {deadlineDay}',
  'deadline.dismiss': 'Dismiss',
  'datePicker.dayDeadline': '{date}: {status}, complete by {time} on {deadlineDay}',
  'timeline.viewOnly': 'This day is complete, so it cannot be changed.',
  'resetDialog.viewOnly': 'This day is complete, so it cannot be reset.',
  'datePicker.dayUpcoming': '{date}: not open yet, opens on {day}',

  'detailsPanel.save': 'Save',
  'detailsPanel.delete': 'Delete',
  'detailsPanel.toggle.close': 'Close details',
  'detailsPanel.toggle.open': 'Open details',
  'detailsPanel.reason.times': 'Choose a start and end time',
  'detailsPanel.reason.activity': 'Choose an activity',
  'detailsPanel.reason.minDuration': 'An entry must last at least {minutes} minutes',
  'detailsPanel.reason.future': 'An entry cannot end after the current time, {time}',

  'deleteConfirm.question': "Delete this entry? This can't be undone.",
  'deleteConfirm.confirm': 'Delete',
  'deleteConfirm.keep': 'Keep it',

  'leavePrompt.question': 'You have unsaved changes to this entry.',
  'leavePrompt.cannotSave': "It can't be saved yet. {reasons}.",
  'leavePrompt.save': 'Save',
  'leavePrompt.discard': 'Discard',
  'leavePrompt.keep': 'Keep editing',

  'activityPicker.done': 'Done',
  'activityPicker.useFreeText': 'Use "{text}"',

  // shared by detailsPanel (the continue target) and timePickerPanel (its checkbox)
  'timePickerPanel.continue.toEnd': 'Continue this activity to the end of the day',
  'timePickerPanel.continue.toNext': 'Continue this activity to the next activity',
  'timePickerPanel.legend': 'Schedule Settings',
  'timePickerPanel.startLabel': 'Start time (24-hour format)',
  'timePickerPanel.endLabel': 'End time (24-hour format)',
  'timePickerPanel.durationLabel': 'Duration',
  'timePickerPanel.endBetween': "End time can't be between {from} and {to}",
  'timePickerPanel.endTooSoon': 'End time must be at least {minutes} minutes after the start time',

  'timePicker.placeholder': 'HH:MM',
  'timePicker.hint': 'Format: HH:MM (e.g., 14:30)',
  'timePicker.required': 'The {label} time field is required.',
  'timePicker.invalid': 'Please enter a valid 24-hour time between 00:00 and 23:59.',
  'timePicker.future': 'Time cannot be in the future. Please select a time at or before {max}.',

  'durationInput.hint': 'For example, 1 hour and 30 minutes',
  'durationInput.hours': 'Hours',
  'durationInput.minutes': 'Minutes',
  'durationInput.hoursInvalid': 'Enter hours as a number between 0 and {max}.',
  'durationInput.dayInvalid': 'With {max} hours, minutes must be 0.',
  'durationInput.minutesInvalid': 'Enter minutes as a number between 0 and {max}.',

  'onboarding.back': 'back',
  'onboarding.next': 'next',
  'onboarding.start': 'start',
  'onboarding.progress': '{step} of {total}',
  'onboarding.progressLabel': 'Progress',
  'onboarding.dialogLabel': 'Instructions',

  'navbar.menu.instructions': 'Instructions',
  'navbar.menu.shortcuts': 'Keyboard shortcuts',
  'navbar.menu.reset': 'Reset',
  'navbar.menu.stats': 'View stats',
  'navbar.menu.about': 'About this study',
  'navbar.menu.logout': 'Log out ',
  'navbar.changeDay': 'Change day',
  'navbar.statusWithDeadline': '{status}, complete by {time} on {deadlineDay}',
  'navbar.selectedDay': 'Selected day: ',
  'navbar.changeDate': 'change',
  'navbar.menuLabel': 'Menu',
  'navbar.previousDayLabel': 'Previous day, {date}',
  'navbar.nextDayLabel': 'Next day, {date}',
  'navbar.nextDayDisabledLabel': 'Next day',
  'navbar.nextDayReason': "You can't fill in days that haven't happened",
  'navbar.nextDayReasonRestricted': 'There is no later day you can open',
  'navbar.previousDayDisabledLabel': 'Previous day',
  'navbar.previousDayReason': 'There is no earlier day you can open',
  'navbar.status.complete': 'Complete',
  'navbar.status.inProgress': 'In progress',
  'navbar.status.notStarted': 'Not started',
  'navbar.announce.complete': 'Showing {day}, diary complete',
  'navbar.announce.progress': 'Showing {day}, {started} of {total} timelines started',

  'submissionStatus.name.noRules': 'Diary checks',
  'submissionStatus.name.ready': 'Diary checks: ready to submit',
  'submissionStatus.name.notReady': 'Diary checks: not ready',
  'submissionStatus.text.complete': 'Complete',
  'submissionStatus.text.notComplete': 'Not complete',

  'syncStatus.saved': 'Saved',
  'syncStatus.saving': 'Saving…',
  'syncStatus.unsaved': 'Not saved yet - will retry',
  'syncStatus.rejected': 'Could not save to the server - your diary is kept on this device',

  // {days} is a list of dates ("3 November 2026 and 4 November 2026")
  'syncNotice.replaced.one':
    'Another device had a newer version of {days}, so that day now shows the newer version. Your earlier version is kept on this device.',
  'syncNotice.replaced.other':
    'Another device had a newer version of {days}, so those days now show the newer versions. Your earlier versions are kept on this device.',
  'syncNotice.ok': 'OK',
  'syncNotice.unsent':
    'Your latest changes could not be sent to the server. If you log out now they stay on this device, and are sent the next time you log in here.',
  'syncNotice.retry': 'Try again',
  'syncNotice.logoutAnyway': 'Log out anyway',
  'syncNotice.stayLoggedIn': 'Stay logged in',

  // The named keys are labelled as keyboards label them; the punctuation keys
  // and "t" are the shortcut itself and stay literal in keyboardHelp.js
  'keyboardHelp.title': 'Keyboard shortcuts',
  'keyboardHelp.intro': 'These work while a timeline has keyboard focus (press Tab to reach one).',
  'keyboardHelp.or': ' or ',
  'keyboardHelp.key.up': 'Up',
  'keyboardHelp.key.down': 'Down',
  'keyboardHelp.key.left': 'Left',
  'keyboardHelp.key.right': 'Right',
  'keyboardHelp.key.home': 'Home',
  'keyboardHelp.key.end': 'End',
  'keyboardHelp.key.pageUp': 'Page Up',
  'keyboardHelp.key.pageDown': 'Page Down',
  'keyboardHelp.key.enter': 'Enter',
  'keyboardHelp.key.escape': 'Escape',
  'keyboardHelp.key.space': 'Space',
  'keyboardHelp.key.arrowKeys': 'Arrow keys',
  'keyboardHelp.key.shift': 'Shift',
  'keyboardHelp.key.alt': 'Alt',

  'keyboardHelp.moving.heading': 'Moving around a timeline',
  'keyboardHelp.moving.intro':
    'Press Tab to reach a timeline, then use these keys. A timeline is one Tab stop; the arrow keys move inside it.',
  'keyboardHelp.moving.upDown':
    'the previous or next entry or empty slot (Left and Right on the desktop rows)',
  'keyboardHelp.moving.homeEnd': 'the start or end of the day',
  'keyboardHelp.moving.pageUpDown': 'an hour earlier or later',
  'keyboardHelp.moving.enter':
    'open an entry, or start a new one at an empty slot, and move into the panel',
  'keyboardHelp.moving.escape': 'close the panel and come back to the timeline',

  'keyboardHelp.grab.heading': 'Moving or resizing an entry',
  'keyboardHelp.grab.intro':
    'Press Space on an entry to pick it up. Nothing changes until you confirm, and what is happening is written in the bar at the bottom of the window.',
  'keyboardHelp.grab.space': 'pick up the focused entry',
  'keyboardHelp.grab.arrows': 'move it 10 minutes (along the time axis)',
  'keyboardHelp.grab.shiftArrows': 'move its end',
  'keyboardHelp.grab.altShiftArrows': 'move its start',
  'keyboardHelp.grab.pageUpDown': 'an hour at a time instead of 10 minutes',
  'keyboardHelp.grab.homeEnd': 'as far as it will go',
  'keyboardHelp.grab.confirm': 'confirm',
  'keyboardHelp.grab.cancel': 'cancel and put everything back',

  'keyboardHelp.switching.heading': 'Switching Dimension and day',
  'keyboardHelp.switching.intro':
    'These work while a timeline has focus, and not in text fields or the panel.',
  'keyboardHelp.switching.previousDimension': 'previous Dimension',
  'keyboardHelp.switching.nextDimension': 'next Dimension',
  'keyboardHelp.switching.previousDay': 'previous day',
  'keyboardHelp.switching.nextDay': 'next day (never a day that has not happened)',
  'keyboardHelp.switching.today': 'today',
};
