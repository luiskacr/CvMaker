/**
 * Errors with a message that is safe to show to the person. The message is a translation key
 * (src/locales), translated into the language of the request when the response is built.
 */
import { LocalizedError, type MessageKey, type Params } from '../core/i18n.ts';

/** Something the person can fix (HTTP 400). */
export class UserError extends LocalizedError {
  constructor(key: MessageKey, params?: Params) {
    super(key, params);
    this.name = 'UserError';
  }
}

/** Missing or wrong agent token (HTTP 401). */
export class AuthError extends UserError {
  override name = 'AuthError';
}

/** A resource that does not exist (HTTP 404). */
export class NotFoundError extends UserError {
  override name = 'NotFoundError';
}

/** Runs a parser and turns a localized failure into a UserError, so the message reaches the person. */
export function asUserError<T>(fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    if (e instanceof LocalizedError) throw new UserError(e.key, e.params);
    throw e;
  }
}
