import type { ComponentProps } from 'react';
import { Link } from '@tanstack/react-router';
import { useTranslations } from '@repo/i18n/react';
import { cn } from '@repo/ui';

/**
 * Where the link goes in the sentence. `t` leaves a placeholder it has no value
 * for in place, so handing it its own name back gives the message untouched and
 * a mark to split on — the sentence stays one key, and the link keeps its place
 * inside it rather than trailing after the full stop.
 */
const LICENSE_SLOT = '{{license}}';

/**
 * What publishing does, printed beside the button that does it.
 *
 * Wherever a control publishes, this sits next to it: today the confirmation
 * the publish buttons open, tomorrow whatever else releases a drawing. Not a
 * checkbox — a box that has to be ticked before the only button on the screen
 * works is a toll rather than a choice, and it would say nothing the sentence
 * does not. What makes the release real is that it is legible at the moment of
 * the gesture, and that the server records it on the row.
 *
 * The link goes to the terms rather than to the deed itself: the reader wants
 * to know what publishing here does, and the page says that before handing
 * them CC0's own text.
 */
export function LicenseNotice({ className, ...props }: ComponentProps<'p'>) {
  const { t } = useTranslations();

  const [before, after] = t('sprite.license.notice', {
    license: LICENSE_SLOT,
  }).split(LICENSE_SLOT);

  return (
    <p className={cn('text-sm text-muted-foreground', className)} {...props}>
      {before}
      <Link to="/conditions" className="text-foreground hover:underline">
        {t('sprite.license.link')}
      </Link>
      {after}
    </p>
  );
}
