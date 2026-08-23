import type { ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import type { SpriteDetail } from '@repo/api';
import { AvatarView, Button, normalizeSprite, SpriteView } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';
import { SPRITE_DRAFT } from '@repo/contract/sprite';

import { CATEGORY_KEYS } from '#/features/sprite/constants';
import { formatSpriteDate } from '#/features/sprite/format';
import { EditSpriteDialog } from '#/features/sprite/components/edit-sprite-dialog';
import { ForkSpriteLink } from '#/features/sprite/components/fork-sprite-link';
import { ForksDialog } from '#/features/sprite/components/forks-dialog';
import { LikeButton } from '#/features/sprite/components/like-button';
import { LikersDialog } from '#/features/sprite/components/likers-dialog';
import { useBackTo } from '#/hooks/use-back-to';
import type { BackTo } from '#/hooks/use-back-to';

type SpriteSpecimenProps = {
  sprite: SpriteDetail;
  /**
   * Drilled down to the like button, which opens a session for a reader who has
   * none and answers with the reason when it could not — see the note on its
   * own prop. The route owns it: reading `features/auth` is the shell's alone.
   */
  ensureSession: () => Promise<string | null>;
  /**
   * Whether the reader drew this. Decided by the route, which is the only tier
   * allowed to read the session.
   *
   * All it adds is a way into the editor. It matters more than it sounds: the
   * author's own list is a public gallery now, with no controls beside a tile,
   * so without this line a published sprite could be read by everyone and
   * edited by nobody.
   */
  isOwner: boolean;
  /**
   * What else the author may do with this drawing, rendered beside « Edit ».
   *
   * A slot rather than a component, because what goes in it belongs to another
   * feature: wearing a sprite as an avatar is a profile write, and one feature
   * never imports another — see `apps/web/README.md`. The route owns both and
   * hands the control down.
   */
  ownerActions?: ReactNode;
  /**
   * What a moderator may do to this drawing, whoever drew it.
   *
   * A slot of its own rather than a flag, for the reason `ownerActions` gives
   * — and rendered outside the `isOwner` branch, which is the whole difference:
   * these controls are about the drawing rather than about the person holding
   * it, so they have to appear on a page the reader does not own. Absent, not
   * disabled, for everybody else: a reader who is not a moderator is offered
   * nothing to press and told nothing about what could be pressed.
   */
  moderationActions?: ReactNode;
  /**
   * What else can be done with this drawing: download it, pass it on, report it.
   *
   * A slot for the reason `ownerActions` is one — the menu composes
   * `features/report` into this page, and one feature never imports another.
   * The route owns it, as it owns everything that crosses two features.
   */
  menu?: ReactNode;
  /**
   * How many people reported this drawing, and what they said.
   *
   * Only ever supplied on a page a moderator is reading — the route decides
   * that, being the only tier allowed to read the session. Absent for everybody
   * else rather than empty: a reader who is not a moderator is offered nothing
   * to press and told nothing about what could be pressed, the same rule
   * `moderationActions` follows.
   */
  reportCount?: ReactNode;
  /**
   * Where the way out leads: the page the reader followed the sprite from, or
   * the home when they arrived by the address itself. Decided by the route,
   * which is where the history entry carrying it is read.
   */
  backTo: BackTo;
};

/**
 * One sprite at its own address: the drawing, who made it, and what can be done
 * with it.
 *
 * The whole of it is one screen. Everything but the drawing is a fixed height —
 * a title, a byline, a row of controls — and the drawing takes what is left,
 * however much that is: a phone held upright and a wide screen both show the
 * same page, at the size each of them has room for. Nothing scrolls, which is
 * what makes the row of controls always reachable rather than a foot the reader
 * has to go looking for.
 *
 * The palette that used to sit beside the drawing is gone with the scrolling it
 * needed. Counting the colours off the sixty-four pixels was the one thing this
 * page said that the grid does not — but it was a legend, and a legend is worth
 * less than the drawing being twice the size and the controls being in sight.
 */
export function SpriteSpecimen({
  sprite,
  ensureSession,
  isOwner,
  ownerActions,
  moderationActions,
  menu,
  reportCount,
  backTo,
}: SpriteSpecimenProps) {
  const { t } = useTranslations();
  const { title, category, author, createdAt, forkedFrom } = sprite;
  // Where the link up the parentage leads back to: this page, the way a tile in
  // `ForksDialog` hands the same thing down the other way. Not `backTo`, which
  // is where *this* fiche came from — following the original and coming back has
  // to land on the fork, not on whatever was open before it.
  const from = useBackTo();
  // Only its author ever reads this page while it is true — the server serves
  // the address to nobody else.
  const isDraft = sprite.status === SPRITE_DRAFT;
  // Normalised once, for the two things that read it below. The view tolerates
  // a character outside the alphabet on its own — but `spritePixels`, the schema
  // behind the link to the editor, refuses one outright, and the copy would then
  // open an empty artboard rather than the drawing shown right above it.
  const pixels = normalizeSprite(sprite.pixels);

  return (
    <article className="flex min-h-0 flex-1 flex-col">
      {/* « Back » rather than « Back to the home page »: since the reader's own
          way in is what this leads back to, the accueil is only one of the
          places it goes — and naming the wrong one is worse than naming none.
          The path and its search are two props, never one string: see
          `BackTo`. A grid narrowed to a category and shuffled with a seed comes
          back as it was left, at the row it was left on. */}
      <Link
        to={backTo.to}
        search={backTo.search}
        className="shrink-0 font-mono text-label tracking-[0.16em] text-muted-foreground uppercase hover:text-foreground"
      >
        <span aria-hidden>← </span>
        {t('common.back')}
      </Link>

      {/* The title is the page, at display size: on the grid it was a caption
          under a thumbnail, and following it has to arrive somewhere. */}
      <h1 className="mt-4 shrink-0 font-display text-display tracking-[0.005em] text-balance uppercase">
        {title}
      </h1>

      <p className="mt-3 flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 font-mono text-label tracking-[0.16em] text-muted-foreground uppercase">
        {/* Only ever true on a page a moderator is reading — for everyone else
            this address answers a 404, its own author included. One word for
            both bans; which of the two it was is what the control at the foot
            of the page reads, since that is what decides whether there is
            anything to undo here. */}
        {sprite.banned && (
          <>
            <span className="text-destructive">
              {t('sprite.status.banned')}
            </span>
            <span aria-hidden>·</span>
          </>
        )}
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
        {/* The one place on the page that says who drew this, so it is also the
            way to the rest of what they drew. Plain text for an author with no
            profile row — see `spriteColumns` in `@repo/api`. The date is its own
            item beside it rather than part of it: what the link leads to is the
            author, and a date inside the underline reads as if the profile were
            dated too. */}
        {author.handle ? (
          <Link
            to="/u/$handle"
            params={{ handle: author.handle }}
            search={{}}
            className="inline-flex items-center gap-1.5 hover:text-foreground hover:underline"
          >
            <AvatarView
              pixels={author.avatar.pixels}
              seed={author.avatar.seed}
              label=""
              className="size-4"
            />
            {t('sprite.card.byline', { author: author.name })}
          </Link>
        ) : (
          <span>{t('sprite.card.byline', { author: author.name })}</span>
        )}
        <span aria-hidden>·</span>
        <span>{formatSpriteDate(createdAt)}</span>
        {/* And, when there is one, the drawing this one was started from. Last
            in the row because it is the only item about another sprite: the
            three before it say what this drawing is, who made it and when, and
            this says where it comes from. Absent on a sprite drawn from an empty
            artboard, and on a fork whose original has been deleted since — the
            server answers null to both, and a parentage nobody can follow is
            not worth a line. */}
        {forkedFrom && (
          <>
            <span aria-hidden>·</span>
            <Link
              to="/s/$slug"
              params={{ slug: forkedFrom.slug }}
              // The way back for the page being opened, on the history entry
              // this click creates — see `useBackTo`.
              state={{ from }}
              className="hover:text-foreground hover:underline"
            >
              {t('sprite.fork.parent', { title: forkedFrom.title })}
            </Link>
          </>
        )}
        {/* No licence here any more. The row still carries the one it was
            published under — nothing about that changed — but the byline is
            about who made the drawing and when, and « Public domain (CC0 1.0) »
            was a third item read as a third fact about the author. What the
            reader may do with the drawings is said whole on `/terms`, and
            said again on the screen where an author is about to publish one,
            which is the moment it decides anything. */}
      </p>

      {/* The one part of the page that gives: `min-h-0` is what lets it be
          smaller than the square inside it wants to be, which is the whole
          reason nothing overflows. The drawing keeps its proportions on its own
          — an svg with a viewBox fits itself inside whatever box it is given,
          centred — so this needs no aspect ratio and no measurement. */}
      <div className="mt-4 min-h-0 flex-1 border-t border-foreground py-4">
        <SpriteView value={pixels} label={title} className="h-full w-full" />
      </div>

      {/* Two pairs and two icons. A pair is an icon and a number — the gesture
          and what it has come to, the way a feed writes it everywhere: the icon
          acts, the number opens the list of who or of what. They are two
          controls rather than one because they do two things, and they are set
          tight against each other because they are about one. */}
      <div className="flex shrink-0 flex-wrap items-center gap-4 border-t border-foreground py-2">
        {/* Gone on a draft: the server refuses a like on a drawing nobody can
            reach, and the one person who can open this page is the author it
            would refuse. */}
        {!isDraft && (
          <div className="flex items-center">
            <LikeButton
              spriteId={sprite.id}
              likeCount={sprite.likeCount}
              likedByMe={sprite.likedByMe}
              ensureSession={ensureSession}
              size="md"
              showCount={false}
              className="px-2"
            />
            <LikersDialog spriteId={sprite.id} likeCount={sprite.likeCount} />
          </div>
        )}

        {/* The drawing, handed to the editor as a starting point — with the
            title and the category it is filed under, and, unless this is a
            draft, the sprite it will be recorded as coming from. */}
        <div className="flex items-center">
          <ForkSpriteLink
            pixels={pixels}
            title={sprite.title}
            category={sprite.category}
            spriteId={isDraft ? undefined : sprite.id}
            className="px-2"
          />
          {!isDraft && (
            <ForksDialog spriteId={sprite.id} forkCount={sprite.forkCount} />
          )}
        </div>

        {/* Third in the row of counts, and the only one that is not a
            compliment. Beside the other two rather than off with the
            moderator's controls: it is a reading of the drawing, like the
            likes and the forks, and what it leads to is the same kind of list. */}
        {reportCount}

        {/* What the reader takes away, at the other end of the row: the left of
            it is what the sprite has been given, this is what it gives back. */}
        {/* Wrapping, and right-aligned when it does: the author's controls are
            the longest thing in this row — « publish », « delete » and what
            either of them has to report when it fails. */}
        <div className="ml-auto flex flex-wrap items-center justify-end gap-1">
          {/* First in the row, and outside the branch below: a moderator is
              usually not the author, and what they may do here does not depend
              on being one. */}
          {moderationActions}
          {/* The author's way back to their own drawing. Only theirs — the
              server scopes the edit form to the owner anyway, so this is the
              affordance rather than the rule. Beside « download » rather
              than among the votes: it is something done *to* the sprite, not a
              reading of it. */}
          {isOwner && (
            <>
              {/* « Make it my avatar », « publish », « delete » — whatever
                  the route supplies. Here rather than on the profile because
                  this is where the drawing is shown at full size, which is the
                  moment somebody decides what to do with it. */}
              {ownerActions}
              {/* One word, two gestures, because there are two things left to
                  edit and they are not the same size. A draft is still whole —
                  the drawing included — and that is a screen. A published
                  sprite is a title and a category, and that is a dialog: the
                  drawing is final, and it is already on the page behind it. */}
              {isDraft ? (
                <Button variant="ghost" size="sm" asChild>
                  <Link
                    to="/sprites/$spriteId/edit"
                    params={{ spriteId: sprite.id }}
                  >
                    {t('common.edit')}
                  </Link>
                </Button>
              ) : (
                <EditSpriteDialog
                  spriteId={sprite.id}
                  title={sprite.title}
                  category={sprite.category}
                />
              )}
            </>
          )}
          {/* One control where there were two. « Download » had its own menu
              and « share » its own button, on a page that does not scroll and
              has one row for all of it — so they are gathered behind a single
              « ⋯ », with « copy link » and « report » beside them. */}
          {menu}
        </div>
      </div>
    </article>
  );
}
