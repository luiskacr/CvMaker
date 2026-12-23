/** State changes on an application. Each change is also recorded in its event history. */
import { uid } from './pipeline.ts';
import { CLOSE_REASONS, type Application, type CloseReason, type EventType } from './schema.ts';

export function logEvent(
  a: Application,
  type: EventType,
  text: string,
  at = new Date().toISOString(),
): Application {
  return { ...a, events: [...a.events, { id: uid(), at, type, text }] };
}

/** Moves to the next step, if there is one and the application is open. */
export function advance(a: Application, at = new Date().toISOString()): Application {
  if (a.closed || !a.steps[a.current + 1]) return a;
  const current = a.current + 1;
  const steps = a.steps.map((s, i) => (i === current ? { ...s, doneAt: at } : s));
  return logEvent({ ...a, current, steps }, 'step', steps[current].name, at);
}

export function close(
  a: Application,
  reason: CloseReason,
  note: string,
  at = new Date().toISOString(),
): Application {
  if (a.closed) return a;
  return logEvent({ ...a, closed: { reason, at, note } }, 'closed', note, at);
}

export const isCloseReason = (v: unknown): v is CloseReason =>
  (CLOSE_REASONS as readonly unknown[]).includes(v);

/**
 * Applies an email the person confirmed: it always goes into the history, and it may advance or close
 * the application. Nothing is sent anywhere.
 */
export function applyEmail(
  a: Application,
  email: { summary: string; action: string; reason?: unknown },
  at = new Date().toISOString(),
): Application {
  let next = logEvent(a, 'email_in', email.summary.slice(0, 500), at);
  if (email.action === 'advance') next = advance(next, at);
  if (email.action === 'close') {
    next = close(
      next,
      isCloseReason(email.reason) ? email.reason : 'rejected',
      email.summary.slice(0, 300),
      at,
    );
  }
  return next;
}
