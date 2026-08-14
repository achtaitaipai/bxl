import { Link } from '@tanstack/react-router';
import type { SpriteListItem } from '@repo/api';
import {
  Button,
  colorUsage,
  normalizeSprite,
  PIXEL_COUNT,
  type Sprite,
  SpriteView,
} from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';
import { SPRITE_DRAFT, SPRITE_LICENSE_URL } from '@repo/contract/sprite';

import { CATEGORY_KEYS, COLOR_LABEL_KEYS } from '#/features/sprite/constants';
import { formatSpriteDate } from '#/features/sprite/format';
import { DownloadSpriteButton } from '#/features/sprite/components/download-sprite-button';
import { LikeButton } from '#/features/sprite/components/like-button';

type SpriteSpecimenProps = {
  sprite: SpriteListItem;
  /** Drilled down to the like button — see the note on its own prop. */
  isSignedIn: boolean;
};

/**
 * One sprite at its own address: the drawing, and what it is made of.
 *
 * The gallery already gives every sprite a screen with its title and its
 * byline, so a page that stopped there would be the same screen twice. What it
 * adds is the specimen sheet around the drawing — the format, and the colours
 * the author actually reached for, counted off the sixty-four pixels.
 */
export function SpriteSpecimen({ sprite, isSignedIn }: SpriteSpecimenProps) {
  const { t } = useTranslations();
  const { title, category, author, createdAt } = sprite;
  // Only its author ever reads this page while it is true — the server serves
  // the address to nobody else.
  const isDraft = sprite.status === SPRITE_DRAFT;
  // Normalised once, for the three things that read it below. The view and the
  // count both tolerate a character outside the alphabet on their own — but
  // `spritePixels`, the schema behind the link at the foot, refuses one
  // outright, and the copy would then open an empty artboard rather than the
  // drawing shown right above it.
  const pixels = normalizeSprite(sprite.pixels);

  return (
    <article>
      <Link
        to="/"
        search={{}}
        className="font-mono text-label tracking-[0.16em] text-muted-foreground uppercase hover:text-foreground"
      >
        <span aria-hidden>← </span>
        {t('common.backHome')}
      </Link>

      {/* The title is the page, at the size the gallery sets for a display
          line — the fiche is not a quieter version of the screen it came from. */}
      <h1 className="mt-6 font-display text-display tracking-[0.005em] text-balance uppercase">
        {title}
      </h1>

      <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-label tracking-[0.16em] text-muted-foreground uppercase">
        {/* The author is reading a preview rather than the page as it will be
            read, so the sheet says so. */}
        {isDraft && (
          <>
            <span className="text-foreground">{t('sprite.status.draft')}</span>
            <span aria-hidden>·</span>
          </>
        )}
        <span>{t(CATEGORY_KEYS[category])}</span>
        <span aria-hidden>·</span>
        <span>
          {t('sprite.card.byline', {
            author: author.name,
            date: formatSpriteDate(createdAt),
          })}
        </span>
        {/* Read off the row rather than assumed from the status: the sprite
            carries the terms it was published under, and a page that printed
            the current ones would be speaking for an author who agreed to
            something else. Absent on a draft — its author has released it to
            nobody yet — which is exactly what a null licence means.

            Beside the byline because that is what it belongs to: who made the
            drawing, and what they let the reader do with it. And a link, since
            « CC0 1.0 » is only an answer to someone who already knows it. */}
        {sprite.license && (
          <>
            <span aria-hidden>·</span>
            <a
              href={SPRITE_LICENSE_URL}
              target="_blank"
              rel="license noreferrer"
              className="hover:text-foreground hover:underline"
            >
              {t('sprite.detail.license')}
            </a>
          </>
        )}
      </p>

      {/* Two uneven columns rather than two halves: the drawing is what the
          address was followed for, and the count beside it is a legend. Split
          down the middle it read as the drawing's equal, and the bands were
          stretched over a width they had nothing to fill it with. */}
      <div className="mt-6 grid gap-10 border-t border-foreground pt-8 md:grid-cols-[3fr_2fr] md:gap-16">
        {/* The plate carries the margin, so the sprite's own box stays the
            square its viewBox describes — as in the gallery, drop shadow and no
            frame included.

            No cap of its own: the track is the cap now, and the drawing takes
            whatever the legend beside it does not. A fixed `max-w` on top of an
            uneven split only left a hole between the two columns, at the one
            width where the page has room to make the drawing bigger. */}
        <div className="w-full p-2">
          <SpriteView value={pixels} label={title} />
        </div>

        <SpritePalette pixels={pixels} />
      </div>

      <div className="mt-10 flex flex-wrap items-center gap-4 border-t border-foreground pt-5">
        {/* Gone on a draft, exactly as on its card in « mes sprites »: the
            server refuses a like on a drawing nobody can reach, and the one
            person who can open this page is the author it would refuse. */}
        {!isDraft && (
          <LikeButton
            spriteId={sprite.id}
            likeCount={sprite.likeCount}
            likedByMe={sprite.likedByMe}
            isSignedIn={isSignedIn}
            variant="outline"
            size="md"
            labelled
          />
        )}
        {/* The drawing, handed to the editor as a starting point. A link rather
            than a button: it is a page, and a signed-out visitor follows it
            through sign-in and lands on the same prefilled artboard. */}
        <Button variant="outline" asChild>
          <Link to="/sprites/new" search={{ sprite: pixels }}>
            {t('sprite.detail.duplicate')}
          </Link>
        </Button>

        {/* The normalised pixels, like the link beside it: what is downloaded is
            what is on the plate above, not the row as it was stored. */}
        <DownloadSpriteButton pixels={pixels} slug={sprite.slug} />
      </div>
    </article>
  );
}

/**
 * The colours of one sprite: a bar over the sixty-four pixels, then the count
 * behind each band.
 *
 * The bar paints nothing for the transparent pixels — the checkerboard behind
 * it is what shows through, the same material the plate uses — so the remainder
 * needs no segment of its own. The legend still names it, because « the rest »
 * is only obvious once it has been said.
 *
 * Unheaded: the bands are named one by one in the list under them, so a title
 * over the block only said what the block already says.
 *
 * `self-end`, so what is left settles on the foot of its column. The two
 * columns are of very different heights and neither is the other's caption —
 * hung from the top, the palette left a hole under it that read as something
 * missing, where the bottom edge of the plate is a line to sit on.
 */
function SpritePalette({ pixels }: { pixels: Sprite }) {
  const { t } = useTranslations();
  const usage = colorUsage(pixels);
  const opaque = usage.reduce((total, colour) => total + colour.count, 0);

  return (
    // A plain box rather than a `section`: with no heading to name it, a
    // section is a region a screen reader announces and cannot say anything
    // about.
    <div className="self-end">
      <div
        // Decorative: every band is named and counted in the list below, and a
        // bar a screen reader reads band by band says the same thing twice.
        aria-hidden
        // The cap is the phone's, where the grid is one column and the bar
        // would otherwise run the full width of the screen. Past that the track
        // is narrow enough on its own, and a second cap inside it only stopped
        // the legend short of the rule the sheet is ruled with.
        className="pixel-checkerboard flex h-6 w-full max-w-xs border border-foreground md:max-w-none"
      >
        {usage.map((colour) => (
          <span
            key={colour.index}
            style={{
              background: colour.color,
              width: `${(colour.count / PIXEL_COUNT) * 100}%`,
            }}
          />
        ))}
      </div>

      {/* A description list rather than rows of text: a screen reader announces
          « jaune, 20 px » as the pair it is. */}
      {/* The same cap as the bar, so the legend reads as the band's own column
          and not as a paragraph running past it. */}
      <dl className="mt-4 flex max-w-xs flex-wrap gap-x-5 gap-y-2 md:max-w-none">
        {usage.map((colour) => (
          <div key={colour.index} className="flex items-center gap-2">
            <span
              aria-hidden
              style={{ background: colour.color }}
              className="size-3 shrink-0 border border-foreground/25"
            />
            <dt className="text-sm">{t(COLOR_LABEL_KEYS[colour.name])}</dt>
            <dd className="text-sm text-muted-foreground tabular-nums">
              {t('sprite.detail.pixelCount', { count: colour.count })}
            </dd>
          </div>
        ))}

        {/* Left out of a sprite that paints all sixty-four: « transparent, 0 px »
            is a row about something that is not there. */}
        {opaque < PIXEL_COUNT && (
          <div className="flex items-center gap-2">
            <span
              aria-hidden
              // The board is a fixed 16px everywhere else, which at this size
              // would show a single flat square rather than a check.
              className="pixel-checkerboard size-3 shrink-0 border border-foreground/25 [background-size:8px_8px]"
            />
            <dt className="text-sm">{t('sprite.detail.transparent')}</dt>
            <dd className="text-sm text-muted-foreground tabular-nums">
              {t('sprite.detail.pixelCount', { count: PIXEL_COUNT - opaque })}
            </dd>
          </div>
        )}
      </dl>
    </div>
  );
}
