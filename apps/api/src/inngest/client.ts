import { EVENTS, EventPayloads } from '@stark/shared';
import { Inngest } from 'inngest';

// Local dev talks to the Inngest dev server when INNGEST_DEV=1; production uses INNGEST_EVENT_KEY / INNGEST_SIGNING_KEY.
export const inngest = new Inngest({ id: 'stark' });

/**
 * Typed send: the payload must match the shared event contract.
 * Pass an `id` to de-duplicate: Inngest ignores a second event with the same id.
 */
export function sendEvent<N extends keyof EventPayloads>(name: N, data: EventPayloads[N], opts: { id?: string } = {}) {
  return inngest.send({ name, data, ...opts });
}

export { EVENTS };
