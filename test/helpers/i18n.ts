import { translator, type Message } from '../../src/core/i18n.ts';

/** Renders a message (as core logic and the API return them) in English, for assertions. */
export const text = (m: Message) => translator('en')(m.key, m.params);
export const texts = (list: Message[]) => list.map(text);
