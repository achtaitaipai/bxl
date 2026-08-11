import type { ReactNode } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';

import { queryClient } from '#/lib/query-client';

/**
 * Everything the whole tree needs. Only the cache: the tRPC proxy is a module
 * singleton in `#/lib/trpc`, so nothing has to provide it — see the comment
 * there for why it is not a React context.
 */
export function AppProvider({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}
