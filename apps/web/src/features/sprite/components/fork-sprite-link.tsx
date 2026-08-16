import { Link } from '@tanstack/react-router';
import { Button, type Sprite } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';
import type { SpriteCategory } from '@repo/contract/sprite';

type ForkSpriteLinkProps = {
  /** Carried in the URL, so the editor opens on the drawing with no round trip. */
  pixels: Sprite;
  /**
   * The form the new artboard opens on, filled in the same way and for the same
   * reason: someone taking a drawing up is making a version of it, so the title
   * and the shelf it sits on are the parent's until they say otherwise.
   */
  title: string;
  category: SpriteCategory;
  /**
   * …and the sprite it came from, so what is made out of it can be counted.
   * Absent on a draft: nothing anyone can reach was started from it, and the
   * server would drop the parentage anyway.
   */
  spriteId?: string;
  /** See the same prop on `LikeButton`: it pulls the padding in. */
  className?: string;
};

/**
 * The drawing, handed to the editor as a starting point.
 *
 * A link rather than a button: it is a page, and a signed-out visitor follows it
 * through sign-in and lands on the same prefilled artboard. An icon rather than
 * the sentence it used to be — the fiche now has four controls in one row, and
 * « Started from 7 times » beside it is the wording that says what this does.
 */
export function ForkSpriteLink({
  pixels,
  title,
  category,
  spriteId,
  className,
}: ForkSpriteLinkProps) {
  const { t } = useTranslations();

  return (
    <Button variant="ghost" size="md" className={className} asChild>
      <Link
        to="/sprites/new"
        search={{ sprite: pixels, title, category, from: spriteId }}
        aria-label={t('sprite.detail.duplicate')}
        title={t('sprite.detail.duplicate')}
      >
        <ForkIcon />
      </Link>
    </Button>
  );
}

/**
 * Two branches leaving a commit — the glyph everyone has already learnt on
 * GitHub, which is what makes it readable without a word beside it.
 *
 * Inline like the heart next to it: the app draws its own icons rather than
 * carrying a set for five of them.
 */
function ForkIcon() {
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
      {/* The three nodes: two above, one below. */}
      <circle cx="6" cy="5" r="2.25" />
      <circle cx="18" cy="5" r="2.25" />
      <circle cx="12" cy="19" r="2.25" />
      {/* And the fork itself — one trunk rising to a split. */}
      <path d="M12 16.75V14a2 2 0 0 0-2-2H8a2 2 0 0 1-2-2V7.25" />
      <path d="M12 14a2 2 0 0 1 2-2h2a2 2 0 0 0 2-2V7.25" />
    </svg>
  );
}
