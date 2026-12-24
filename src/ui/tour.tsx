'use client';
/**
 * Guided tour of the app with driver.js: the first time CvMaker opens, it walks through each section of the
 * sidebar and ends on the first step of the guide. The manual (Help) can start it again.
 * Elements are marked with data-tour="…"; steps whose element is not on screen (small windows) are skipped.
 */
import { driver, type DriveStep } from 'driver.js';
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import type { MessageKey } from '../core/i18n.ts';
import { NAV_STEPS } from '../core/tour.ts';
import type { T } from './api.ts';
import { usePerson } from './shell.tsx';

const DONE = 'cvmaker.tour';

/**
 * The tour's steps: a welcome, then the menu entries in the order they appear on screen (so it always goes
 * one by one, top to bottom, even if the menu changes), then the first step of the guide.
 */
function tourSteps(): [string | null, MessageKey, MessageKey][] {
  const menu = [...document.querySelectorAll<HTMLElement>('.sidebar [data-tour^="nav/"]')]
    .map((el) => el.dataset.tour!)
    .filter((target) => target in NAV_STEPS);
  return [
    [null, 'tour.welcomeTitle', 'tour.welcomeText'],
    ...menu.map((target): [string, MessageKey, MessageKey] => [target, ...NAV_STEPS[target]]),
    ['ai-choice', 'tour.startTitle', 'tour.start'],
  ];
}

const visible = (selector: string) => {
  const el = document.querySelector<HTMLElement>(`[data-tour="${selector}"]`);
  return !!el && el.offsetParent !== null && el.getClientRects().length > 0;
};

/** Whether the tour was already seen (or skipped) on this computer. */
export const tourSeen = () => !!localStorage.getItem(DONE);
/** Asks for the tour on the next visit to Home (or not): the option shown when creating a profile. */
export function requestTour(show: boolean) {
  if (show) localStorage.removeItem(DONE);
  else localStorage.setItem(DONE, 'done');
}

/** Starts the tour on the current page. */
export function startTour(t: T) {
  const steps: DriveStep[] = tourSteps()
    .filter(([target]) => !target || visible(target))
    .map(([target, title, text]) => ({
      ...(target ? { element: `[data-tour="${target}"]` } : {}),
      popover: { title: t(title), description: t(text) },
    }));
  const tour = driver({
    steps,
    showProgress: true,
    progressText: `{{current}} ${t('common.of')} {{total}}`,
    nextBtnText: t('tour.next'),
    prevBtnText: t('tour.back'),
    doneBtnText: t('tour.done'),
    popoverClass: 'cvm-tour',
    stagePadding: 4,
    stageRadius: 8,
    overlayOpacity: 0.45,
    smoothScroll: true,
    // Closing early also counts: the tour is offered once, and Help can start it again.
    onDestroyed: () => localStorage.setItem(DONE, 'done'),
  });
  tour.drive();
}

/** Starts the tour the first time the app opens, on Home. */
export function FirstRunTour() {
  const { id, t } = usePerson();
  const path = usePathname();
  useEffect(() => {
    if (path !== `/p/${id}` || localStorage.getItem(DONE)) return;
    // Let Home render first, so the guide's first card can be highlighted.
    const timer = setTimeout(() => startTour(t), 700);
    return () => clearTimeout(timer);
  }, [path, id, t]);
  return null;
}

/** URL that opens a page and points at one of its elements (the manual's "Show me"). */
export const showMeUrl = (page: string, target: string, tip: MessageKey) =>
  `${page}${page.includes('?') ? '&' : '?'}show=${encodeURIComponent(target)}&tip=${encodeURIComponent(tip)}`;

/** Points at the element a "Show me" link asked for, once the page has drawn it. */
export function ShowMe() {
  const { t } = usePerson();
  const path = usePathname();
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const target = params.get('show');
    if (!target) return;
    const tip = params.get('tip') ?? '';
    // Remove the request from the address, so reloading the page does not point again.
    params.delete('show');
    params.delete('tip');
    const rest = params.toString();
    history.replaceState(null, '', `${location.pathname}${rest ? `?${rest}` : ''}${location.hash}`);
    let tries = 0;
    const timer = setInterval(() => {
      tries++;
      if (!visible(target) && tries < 30) return;
      clearInterval(timer);
      if (!visible(target)) return;
      const text = t(tip as MessageKey);
      const tour = driver({
        popoverClass: 'cvm-tour',
        stagePadding: 6,
        stageRadius: 8,
        overlayOpacity: 0.45,
        showButtons: ['close'],
      });
      tour.highlight({
        element: `[data-tour="${target}"]`,
        // An unknown key comes back as itself: then only the element is highlighted.
        popover: text !== tip ? { description: text } : undefined,
      });
    }, 150);
    return () => clearInterval(timer);
  }, [path, t]);
  return null;
}
