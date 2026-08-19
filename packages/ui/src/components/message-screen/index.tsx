import type { ReactNode } from 'react';

import { cn } from '#lib/tv';

export type MessageScreenProps = {
  title: string;
  description: string;
  /** Rendered in a row under the description — buttons or links. */
  actions?: ReactNode;
  /** Anything between the description and the actions. */
  children?: ReactNode;
  className?: string;
};

/**
 * A whole page that says one thing: not found, failed, nothing here.
 *
 * Same width and heading scale as the ordinary pages on purpose — a 404 that
 * drops the layout reads as if the visitor left the app. It does claim the
 * whole height the shell leaves it, though: there is nothing to scroll to, so
 * a few words hanging under the header would just look truncated.
 */
export function MessageScreen({
  title,
  description,
  actions,
  children,
  className,
}: MessageScreenProps) {
  return (
    <main
      className={cn(
        'mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-4 py-10 text-center',
        className,
      )}
    >
      <h1 className="text-3xl font-bold">{title}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      {children}
      {actions && (
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {actions}
        </div>
      )}
    </main>
  );
}
