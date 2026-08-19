import type { ReactElement, ReactNode } from 'react';
import { Tooltip as ArkTooltip } from '@ark-ui/react/tooltip';
import { Portal } from '@ark-ui/react/portal';

import { tv, type VariantProps } from '#lib/tv';

export const tooltipVariants = tv({
  base: [
    'z-50 max-w-64 px-2 py-1',
    'bg-foreground text-primary-foreground',
    'text-label tracking-[0.02em]',
  ],
  variants: {
    /** Set the label in the mono capitals the app names things in. */
    mono: { true: 'font-mono tracking-[0.12em] uppercase' },
  },
});

type RootOptions = Pick<
  ArkTooltip.RootProps,
  | 'openDelay'
  | 'closeDelay'
  | 'disabled'
  | 'interactive'
  | 'positioning'
  // Controlled, for the rare tip a screen wants to raise itself rather than
  // wait to be hovered.
  | 'open'
  | 'defaultOpen'
  | 'onOpenChange'
>;

export type TooltipProps = RootOptions &
  VariantProps<typeof tooltipVariants> &
  /**
   * Anything else is forwarded to the *trigger*, not to the root — which is
   * what lets this nest inside another `asChild` trigger. A `Dialog.Trigger`
   * or `Menu.Trigger` wrapping one of these hands its props down to what it
   * thinks is the control; if they stopped here the control would never learn
   * it opens anything.
   */
  Omit<ArkTooltip.TriggerProps, 'children' | 'asChild'> & {
    /**
     * What the control is, in a few words.
     *
     * This becomes the trigger's *description*, not its name — Ark points
     * `aria-describedby` at it. A control whose name is only a picture still
     * needs its own `aria-label`; the tooltip does not supply one, on purpose,
     * because a description read in place of a name leaves the control unnamed
     * for anyone who never sees the tooltip.
     */
    label: ReactNode;
    /** The control it describes. Rendered as the trigger itself, not wrapped. */
    children: ReactElement;
  };

/**
 * The words a control does not have room for.
 *
 * A replacement for the native `title` attribute, which cannot be styled, waits
 * about a second before appearing, and never shows for a keyboard. This shows
 * on focus as well as hover, and closes on scroll — which is what keeps it from
 * coming unstuck from a control in a bar that slides away.
 */
export function Tooltip({
  label,
  mono,
  openDelay = 300,
  closeDelay = 100,
  disabled,
  interactive,
  positioning,
  open,
  defaultOpen,
  onOpenChange,
  children,
  ...trigger
}: TooltipProps) {
  return (
    <ArkTooltip.Root
      openDelay={openDelay}
      closeDelay={closeDelay}
      disabled={disabled}
      interactive={interactive}
      positioning={positioning}
      open={open}
      defaultOpen={defaultOpen}
      onOpenChange={onOpenChange}
    >
      <ArkTooltip.Trigger asChild {...trigger}>
        {children}
      </ArkTooltip.Trigger>
      <Portal>
        <ArkTooltip.Positioner>
          <ArkTooltip.Content className={tooltipVariants({ mono })}>
            {label}
          </ArkTooltip.Content>
        </ArkTooltip.Positioner>
      </Portal>
    </ArkTooltip.Root>
  );
}
