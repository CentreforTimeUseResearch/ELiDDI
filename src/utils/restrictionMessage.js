import { formatDateKeyAsLongDate } from './time';
import { t } from '../i18n/i18n';

// What to tell a Respondent when there is no day for them to fill in (see
// permittedDays.js getRestrictionOutcome): one message per case, or '' for none.
export function restrictionMessage(outcome) {
  switch (outcome?.kind) {
    case 'finished':
      return t('restriction.finished');
    case 'upcoming':
      return t('restriction.upcoming', { day: formatDateKeyAsLongDate(outcome.dateKey) });
    case 'cutoff':
      return t('restriction.cutoff', { day: formatDateKeyAsLongDate(outcome.dateKey) });
    case 'waiting':
      return t('restriction.waiting', { kind: t(`dayKind.${outcome.needed}`) });
    case 'nothing':
      return t('restriction.nothing');
    default:
      return '';
  }
}
