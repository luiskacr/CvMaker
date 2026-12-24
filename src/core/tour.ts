/**
 * Texts of the guided tour for each menu entry (src/ui/tour.tsx), by data-tour target. The tour follows the
 * menu's order on screen; test/unit/tour.test.ts checks that every menu entry has its texts here.
 */
import type { MessageKey } from './i18n.ts';

export const NAV_STEPS: Record<string, [MessageKey, MessageKey]> = {
  'nav/home': ['shell.home', 'tour.home'],
  'nav/profile': ['common.profile', 'tour.profile'],
  'nav/career': ['common.career', 'tour.career'],
  'nav/cv': ['tour.cvTitle', 'tour.cv'],
  'nav/search': ['common.search', 'tour.search'],
  'nav/inbox': ['common.inbox', 'tour.inbox'],
  'nav/jobs': ['common.jobs', 'tour.jobs'],
  'nav/calendar': ['common.calendar', 'tour.calendar'],
  'nav/analysis': ['common.analysis', 'tour.analysis'],
  'nav/settings': ['common.settings', 'tour.settings'],
  'nav/help': ['common.help', 'tour.help'],
};
