/**
 * The in-app manual: topics and their steps. Texts live in src/locales (namespace "manual"); each step can
 * open a page (`href`, relative to the person) and point at an element on it (`show`, a data-tour target).
 * test/unit/manual.test.ts checks that every text, page and target exists.
 */
import type { MessageKey } from './i18n.ts';

export type ManualStep = { text: MessageKey; href?: string; show?: string };
export type ManualTopic = {
  id: string;
  title: MessageKey;
  intro: MessageKey;
  /** The topic is about something AI does or speeds up. */
  ai?: boolean;
  steps: ManualStep[];
};

export const MANUAL: ManualTopic[] = [
  {
    id: 'start',
    title: 'manual.startTitle',
    intro: 'manual.startIntro',
    steps: [
      { text: 'manual.startS1', href: '/settings', show: 'settings-ai' },
      { text: 'manual.startS2', href: '/profile', show: 'profile-import' },
      { text: 'manual.startS3', href: '/cv', show: 'cv-new' },
      { text: 'manual.startS4', href: '/jobs', show: 'jobs-add' },
      { text: 'manual.startS5', href: '/jobs' },
    ],
  },
  {
    id: 'ai',
    title: 'manual.aiTitle',
    intro: 'manual.aiIntro',
    ai: true,
    steps: [
      { text: 'manual.aiS1' },
      { text: 'manual.aiS2' },
      { text: 'manual.aiS3' },
      { text: 'manual.aiS4', href: '/settings', show: 'settings-ai' },
      { text: 'manual.aiS5', href: '/settings', show: 'settings-ai' },
    ],
  },
  {
    id: 'profile',
    title: 'manual.profileTitle',
    intro: 'manual.profileIntro',
    steps: [
      { text: 'manual.profileS1', href: '/profile', show: 'nav/profile' },
      { text: 'manual.profileS2', href: '/profile', show: 'profile-import' },
      { text: 'manual.profileS3', href: '/profile' },
    ],
  },
  {
    id: 'cv',
    title: 'manual.cvTitle',
    intro: 'manual.cvIntro',
    steps: [
      { text: 'manual.cvS1', href: '/cv', show: 'cv-new' },
      { text: 'manual.cvS2' },
      { text: 'manual.cvS3' },
      { text: 'manual.cvS4' },
      { text: 'manual.cvS5' },
      { text: 'manual.cvS6' },
    ],
  },
  {
    id: 'jobs',
    title: 'manual.jobsTitle',
    intro: 'manual.jobsIntro',
    steps: [
      { text: 'manual.jobsS1', href: '/jobs', show: 'jobs-add' },
      { text: 'manual.jobsS2' },
      { text: 'manual.jobsS3' },
      { text: 'manual.jobsS4' },
    ],
  },
  {
    id: 'track',
    title: 'manual.trackTitle',
    intro: 'manual.trackIntro',
    steps: [
      { text: 'manual.trackS1', href: '/jobs', show: 'nav/jobs' },
      { text: 'manual.trackS2' },
      { text: 'manual.trackS3' },
      { text: 'manual.trackS4', href: '', show: 'nav/home' },
      { text: 'manual.trackS5' },
    ],
  },
  {
    id: 'calendar',
    title: 'manual.calendarTitle',
    intro: 'manual.calendarIntro',
    steps: [
      { text: 'manual.calendarS1', href: '/calendar', show: 'nav/calendar' },
      { text: 'manual.calendarS2', href: '/calendar', show: 'calendar-holidays' },
      { text: 'manual.calendarS3', href: '/calendar' },
    ],
  },
  {
    id: 'search',
    title: 'manual.searchTitle',
    intro: 'manual.searchIntro',
    steps: [
      { text: 'manual.searchS1', href: '/search', show: 'nav/search' },
      { text: 'manual.searchS2', href: '/search' },
      { text: 'manual.searchS3', href: '/inbox', show: 'nav/inbox' },
    ],
  },
  {
    id: 'interview',
    title: 'manual.interviewTitle',
    intro: 'manual.interviewIntro',
    ai: true,
    steps: [{ text: 'manual.interviewS1', href: '/jobs', show: 'nav/jobs' }, { text: 'manual.interviewS2' }],
  },
  {
    id: 'career',
    title: 'manual.careerTitle',
    intro: 'manual.careerIntro',
    ai: true,
    steps: [
      { text: 'manual.careerS1', href: '/career', show: 'nav/career' },
      { text: 'manual.careerS2', href: '/career?tab=linkedin' },
      { text: 'manual.careerS3', href: '/career?tab=salary' },
    ],
  },
  {
    id: 'analysis',
    title: 'manual.analysisTitle',
    intro: 'manual.analysisIntro',
    steps: [
      { text: 'manual.analysisS1', href: '/analysis', show: 'nav/analysis' },
      { text: 'manual.analysisS2', href: '/analysis' },
    ],
  },
  {
    id: 'data',
    title: 'manual.dataTitle',
    intro: 'manual.dataIntro',
    steps: [
      { text: 'manual.dataS1', href: '/settings', show: 'settings-data' },
      { text: 'manual.dataS2', href: '/settings', show: 'settings-data' },
      { text: 'manual.dataS3' },
      { text: 'manual.dataS4', href: '/settings', show: 'settings-delete' },
    ],
  },
  {
    id: 'trouble',
    title: 'manual.troubleTitle',
    intro: 'manual.troubleIntro',
    steps: [
      { text: 'manual.troubleS1', href: '/settings', show: 'settings-ai' },
      { text: 'manual.troubleS2', href: '/settings', show: 'settings-ai' },
      { text: 'manual.troubleS3' },
      { text: 'manual.troubleS4' },
      { text: 'manual.troubleS5' },
    ],
  },
];

const normalize = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Topics whose title, introduction or steps contain every word of the query (accents ignored). */
export function searchManual(query: string, t: (key: MessageKey) => string): ManualTopic[] {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  if (!words.length) return MANUAL;
  return MANUAL.filter((topic) => {
    const text = normalize(
      [topic.title, topic.intro, ...topic.steps.map((s) => s.text)].map((k) => t(k)).join(' '),
    );
    return words.every((w) => text.includes(w));
  });
}
