'use client';
/**
 * Getting started: the steps a new person follows, whether they are done, and the person's choices
 * (skip the optional AI part, hide the guide). Shared by Home and by the watcher that confirms each step.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAiMode } from './ai.tsx';
import type { T } from './api.ts';
import { useToast } from './kit.tsx';
import { usePerson, type Data, type JobRow } from './shell.tsx';

const GUIDE_EVENT = 'cvmaker-guide';

export type Step = { key: string; done: boolean; title: string; text: string; href: string };

export function gettingStarted(d: Data, jobs: JobRow[] | null, aiChosen: boolean, t: T) {
  const essentials: Step[] = [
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
    { key: 'ai', done: aiChosen, title: t('guide.aiTitle'), text: t('guide.aiText'), href: '/settings#ia' },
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

/** The person's choices about the guide, remembered per profile on this computer. */
export function useGuide() {
  const { id, d, jobs, t } = usePerson();
  const [aiMode] = useAiMode();
  const [state, setState] = useState({ hidden: false, aiSkipped: false, aiChosen: false, loaded: false });
  const read = useCallback(
    () =>
      setState({
        hidden: localStorage.getItem(`cvmaker.guide.${id}`) === 'hidden',
        aiSkipped: localStorage.getItem(`cvmaker.guide.${id}.ai`) === 'skipped',
        aiChosen: !!localStorage.getItem('cvmaker.aiMode'),
        loaded: true,
      }),
    [id],
  );
  useEffect(() => {
    read();
    // Every component using the guide updates when one of them changes it.
    addEventListener(GUIDE_EVENT, read);
    return () => removeEventListener(GUIDE_EVENT, read);
  }, [read, aiMode]);
  const set = (key: string, value: string | null) => {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
    dispatchEvent(new Event(GUIDE_EVENT));
  };
  const { essentials, aiSteps } = gettingStarted(d, jobs, state.aiChosen, t);
  // The AI part counts only if AI is on and the person did not skip it.
  const aiActive = aiMode !== 'off' && !state.aiSkipped;
  const steps = aiActive ? [...essentials, ...aiSteps] : essentials;
  const complete = steps.every((s) => s.done);
  return {
    essentials,
    aiSteps,
    aiActive,
    aiOff: aiMode === 'off',
    aiSkipped: state.aiSkipped,
    hidden: state.hidden,
    /** Preferences read and job list loaded: the step states are final. */
    ready: state.loaded && jobs !== null,
    /** Show the guide while there is something left and the person did not hide it. */
    showGuide: !state.hidden && !complete,
    next: steps.find((s) => !s.done),
    hide: () => set(`cvmaker.guide.${id}`, 'hidden'),
    show: () => {
      set(`cvmaker.guide.${id}`, null);
      set(`cvmaker.guide.${id}.ai`, null);
    },
    skipAi: () => set(`cvmaker.guide.${id}.ai`, 'skipped'),
  };
}

/**
 * Confirms a step as soon as it is done, wherever the person is: "Done: Create your CV. Next: …".
 * Steps already done when the page loads are not announced.
 */
export function ProgressWatcher() {
  const { t } = usePerson();
  const guide = useGuide();
  const toast = useToast();
  const seen = useRef<Set<string> | null>(null);
  const all = [...guide.essentials, ...(guide.aiActive ? guide.aiSteps : [])];
  const doneKeys = all
    .filter((s) => s.done)
    .map((s) => s.key)
    .join(',');
  useEffect(() => {
    if (!guide.ready) return;
    const done = new Set(doneKeys ? doneKeys.split(',') : []);
    if (seen.current === null) {
      seen.current = done;
      return;
    }
    const fresh = all.filter((s) => s.done && !seen.current!.has(s.key));
    seen.current = done;
    if (!fresh.length || guide.hidden) return;
    const next = all.find((s) => !s.done);
    toast(
      next
        ? t('guide.stepDoneNext', { step: fresh.map((s) => s.title).join(' · '), next: next.title })
        : t('guide.allStepsDone', { step: fresh.map((s) => s.title).join(' · ') }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doneKeys, guide.ready]);
  return null;
}
