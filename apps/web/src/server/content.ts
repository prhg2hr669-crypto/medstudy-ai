import { CARDS } from '@medstudy/content';

/** card id → topic id, for citation links on the client. */
export function cardTopics(): Record<string, string> {
  return Object.fromEntries(CARDS.map((c) => [c.id, c.topicId]));
}
