import { useState } from 'react';
import { Button } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';

type ShareSpriteButtonProps = {
  title: string;
  /** The address the sprite is reachable at, and the whole of what is shared. */
  slug: string;
};

/**
 * Hands the sprite's address to whatever the machine shares with.
 *
 * The link rather than the file: the drawing downloads in one click beside this,
 * and an image landing in a conversation with no address attached brings nobody
 * back to the sprite it was made from — or to the person who drew it.
 *
 * Absent where the Web Share API is not, rather than falling back to copying the
 * address: a browser without it has its own way of passing a URL around, one
 * the reader already knows, and a second button doing it worse is noise on a
 * fiche that has four controls. Read once, when the component first renders —
 * this app has no SSR, so `navigator` is here from the first paint, and a
 * capability does not change under a mounted button.
 */
export function ShareSpriteButton({ title, slug }: ShareSpriteButtonProps) {
  const { t } = useTranslations();
  const [canShare] = useState(
    () =>
      typeof navigator !== 'undefined' && typeof navigator.share === 'function',
  );

  if (!canShare) return null;

  const share = async () => {
    try {
      await navigator.share({
        title,
        // Built from the slug rather than taken from the address bar: what is
        // in the bar may carry the markers this page puts there — a like
        // clicked before signing in — and none of that belongs in a shared link.
        url: new URL(`/${slug}`, window.location.origin).toString(),
      });
    } catch {
      // Deliberately silent. Nearly every rejection here is the reader closing
      // the sheet, which is not a failure and needs no telling; the rest are
      // the platform's own refusals, and there is nothing they could do about
      // one that a message would help with.
    }
  };

  return (
    <Button
      variant="ghost"
      size="md"
      aria-label={t('sprite.detail.share')}
      title={t('sprite.detail.share')}
      onClick={() => void share()}
    >
      <ShareIcon />
    </Button>
  );
}

/**
 * The platform's own glyph — a box with an arrow leaving it. The button opens
 * the machine's share sheet, so it wears the mark that sheet is known by.
 */
function ShareIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-5"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M12 15V3m0 0 3.5 3.5M12 3 8.5 6.5" />
      <path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
    </svg>
  );
}
