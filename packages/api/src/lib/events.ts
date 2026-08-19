import { EventEmitter, on } from 'node:events';

/**
 * Aborted once, when the process is told to go away.
 *
 * `apps/server` closes by waiting for its connections to fall idle, and a live
 * stream never does — so without something to abort them, `server.close()` waits
 * for connections that are working exactly as designed and the process leaves on
 * a SIGKILL instead. Every subscription races this signal against the request's
 * own, which covers the other half: a reader closing their tab.
 */
const shutdown = new AbortController();

export const shutdownSignal = shutdown.signal;

export function abortSubscriptions(reason = 'server shutting down') {
  if (!shutdown.signal.aborted) {
    shutdown.abort(new Error(reason));
  }
}

/**
 * One process-local fan-out, keyed by whoever an event is *for*.
 *
 * The user id is the event name rather than a field to filter on, which is the
 * whole design: an emit reaches exactly the listeners it is addressed to with no
 * scan and no per-listener test, and a reader with no tab open costs nothing at
 * all — there is no entry for them. Node deletes the key itself when the last
 * listener for it goes, so there is no map to sweep either.
 *
 * **Process-local**, which is the thing to know before running a second
 * replica: an event raised by one process reaches only the streams that process
 * is holding. A reader connected elsewhere is not told, and is not told that
 * they were not told — no error, no log, nothing to retry. The deployment is one
 * replica, the same assumption `apps/server`'s rate limiter already makes and
 * says out loud. The way out, when there is one to want, is a shared broker
 * behind `emit` — the subscription itself would not change, because it already
 * replays from the database on every reconnect.
 */
export class UserEventBus<TEvent> {
  readonly #emitter = new EventEmitter();

  constructor() {
    // The ceiling is per event name, so it is per *reader* — and ten is someone
    // with ten tabs open rather than a leak. Lifted rather than raised: what it
    // would otherwise buy is a MaxListenersExceededWarning on stderr saying
    // something untrue about a program that is fine.
    this.#emitter.setMaxListeners(0);
  }

  /**
   * Synchronous, and it runs its listeners inline — so call it *after* the
   * transaction that produced the event has committed. `events.on`'s listener
   * only fills a buffer, which is why nothing here can throw.
   *
   * Never emit `'error'` on this bus: `events.on()` installs an `error`
   * listener of its own and would reject every subscriber's iterator at once.
   */
  emit(userId: string, event: TEvent) {
    this.#emitter.emit(userId, event);
  }

  /**
   * Deliberately not an `async function*`.
   *
   * An async generator runs no line of its body until something pulls it, so a
   * lazy version would attach no listener at the moment the caller believes it
   * subscribed — and everything emitted while that caller awaits its replay
   * query would be lost, invisibly. `events.on()` attaches eagerly and buffers
   * from that instant, which is what closes the gap; this method exists to type
   * the result and to keep the emitter private.
   */
  subscribe(userId: string, signal?: AbortSignal) {
    return on(this.#emitter, userId, {
      // tRPC types the request's own signal as optional, and the shutdown one
      // is never absent — so the pair is narrowed rather than asserted, and a
      // caller with no request signal still lets go of the stream on SIGTERM.
      signal: signal
        ? AbortSignal.any([signal, shutdownSignal])
        : shutdownSignal,
    }) as AsyncIterableIterator<[TEvent]>;
  }
}
