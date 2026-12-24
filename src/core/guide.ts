/**
 * The getting-started guide: its steps and whether each one is done. Pure, so it can be tested; the UI adds
 * the person's choices (src/ui/onboarding.tsx).
 */
import type { Translate } from './i18n.ts';

export type AiMode = 'off' | 'chat' | 'auto' | 'agent';
/** What the guide needs from the person's data. */
export type GuideData = {
  profile: { experience: unknown[]; education: unknown[]; contact: { name: string } };
  cv: unknown;
  career: unknown;
  linkedin: unknown;
};
export type GuideJob = { id: string; stage: string; decision: string | null };

export type Step = { key: string; done: boolean; title: string; text: string; href: string };

/** The person's AI decision: whether they chose a mode, which one, and whether a program passed the test. */
export type AiSetup = { chosen: boolean; mode: AiMode; tested: boolean };

export function gettingStarted(d: GuideData, jobs: GuideJob[] | null, ai: AiSetup, t: Translate) {
  // Deciding about AI comes first (the answer can be "no"); with a program, the step ends when it works.
  const connecting = ai.chosen && ai.mode === 'auto' && !ai.tested;
  const essentials: Step[] = [
    {
      key: 'ai',
      done: ai.chosen && (ai.mode !== 'auto' || ai.tested),
      title: connecting ? t('guide.aiConnectTitle') : t('guide.aiTitle'),
      text: connecting ? t('guide.aiConnectText') : t('guide.aiText'),
      href: '/settings#ia',
    },
    {
      key: 'profile',
      done: (d.profile.experience.length > 0 || d.profile.education.length > 0) && !!d.profile.contact.name,
      title: t('guide.profileTitle'),
      text: t('guide.profileText'),
      href: '/profile',
    },
    { key: 'cv', done: !!d.cv, title: t('guide.cvTitle'), text: t('guide.cvText'), href: '/cv' },
    { key: 'job', done: !!jobs?.length, title: t('guide.jobTitle'), text: t('guide.jobText'), href: '/jobs' },
    {
      key: 'apply',
      done: !!jobs?.some((j) => j.stage !== 'saved'),
      title: t('guide.applyTitle'),
      text: t('guide.applyText'),
      href: jobs?.[0] ? `/jobs/${jobs[0].id}` : '/jobs',
    },
  ];
  const aiSteps: Step[] = [
    {
      key: 'career',
      done: !!d.career,
      title: t('guide.careerTitle'),
      text: t('guide.careerText'),
      href: '/career',
    },
    {
      key: 'analyze',
      done: !!jobs?.some((j) => j.decision),
      title: t('guide.analyzeTitle'),
      text: t('guide.analyzeText'),
      href: jobs?.[0] ? `/jobs/${jobs[0].id}` : '/jobs',
    },
    {
      key: 'linkedin',
      done: !!d.linkedin,
      title: t('guide.linkedinTitle'),
      text: t('guide.linkedinText'),
      href: '/career?tab=linkedin',
    },
  ];
  return { essentials, aiSteps };
}
