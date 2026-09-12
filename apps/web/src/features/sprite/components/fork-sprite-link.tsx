import { Link } from '@tanstack/react-router';
import { Button, RemixIcon, Tooltip, type Sprite } from '@repo/ui';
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
 * A link rather than a button: it is a page, and everybody gets the same one.
 * `/sprites/new` used to be behind the session guard, so a signed-out visitor
 * followed this through the sign-in screen and landed on the prefilled artboard
 * a page later; the studio is open now, and the session is opened by whichever
 * of its two buttons the author presses. An icon rather than the sentence it
 * used to be — the fiche now has four controls in one row, and the tooltip,
 * « Remix this drawing », is the wording that says what this does.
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
    <Tooltip label={t('sprite.detail.duplicate')}>
      <Button variant="ghost" size="md" className={className} asChild>
        <Link
          to="/sprites/new"
          search={{ sprite: pixels, title, category, from: spriteId }}
          aria-label={t('sprite.detail.duplicate')}
        >
          <RemixIcon className="size-5" />
        </Link>
      </Button>
    </Tooltip>
  );
}
