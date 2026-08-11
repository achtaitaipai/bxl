import { AsyncLocalStorage } from 'node:async_hooks';

export type RequestContext = {
  requestId: string;
  userId?: string;
  procedure?: string;
};

const storage = new AsyncLocalStorage<RequestContext>();

/**
 * Opens a store for the duration of `run`. The server does this once per
 * request, around everything else — the alternative is threading a logger
 * through every call, which would put a transport concern in the signature of
 * business code that has no other reason to know about one.
 */
export function runWithRequestContext<T>(
  context: RequestContext,
  run: () => T,
): T {
  return storage.run(context, run);
}

export function getRequestContext(): RequestContext | undefined {
  return storage.getStore();
}

/**
 * Adds fields to the store already open. The session is only resolved once the
 * request is under way, so the user it belongs to has to be stamped onto the
 * existing store rather than opening a second one — nesting would leave the
 * lines logged before the session was known without a `userId`.
 */
export function setRequestContext(fields: Partial<RequestContext>): void {
  const store = storage.getStore();
  if (store) Object.assign(store, fields);
}
