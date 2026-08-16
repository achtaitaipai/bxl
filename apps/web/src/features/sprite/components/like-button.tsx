import { Link, useLocation } from '@tanstack/react-router';
import { Button, cn, type ButtonProps } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';

import { useToggleSpriteLike } from '#/features/sprite/api/like-sprite';
import { apiErrorMessage } from '#/utils/api-error';

type LikeButtonProps = {
  spriteId: string;
  likeCount: number;
  likedByMe: boolean;
  /**
   * Read by the shell and passed down: a feature must not reach into
   * `features/auth` itself — see the dependency rules in the app README.
   */
  isSignedIn: boolean;
  /**
   * Whether the number rides along inside the button.
   *
   * True on a card, where this control is the only thing that says how the
   * sprite has been received. False on the fiche, where the count is a control
   * of its own right beside it — it opens the list of who liked — and printing
   * it twice would be two answers to one question.
   */
  showCount?: boolean;
  variant?: ButtonProps['variant'];
  size?: ButtonProps['size'];
  /**
   * Merged with the button's own classes — the fiche uses it to pull the
   * padding in, so the icon and the count beside it read as one control.
   */
  className?: string;
};

/**
 * The like control, and the sign-in gate that goes with it.
 *
 * Signed out it is a link rather than a disabled button: the visitor gets the
 * page they were trying to act on, and comes back to it once signed in.
 */
export function LikeButton({
  spriteId,
  likeCount,
  likedByMe,
  isSignedIn,
  showCount = true,
  variant = 'ghost',
  size = 'sm',
  className,
}: LikeButtonProps) {
  const { t } = useTranslations();
  // Where to return after signing in — the same contract `_authenticated`
  // uses, plus the like itself: the click carries its intent through the
  // sign-in round trip, and the page it came from pushes it once a session
  // exists — the fiche, which is where this control lives.
  // `set` rather than `append`, so a marker already in the URL — a shared
  // link's, say — is replaced instead of doubled.
  const href = useLocation({
    select: (location) => {
      const [path = '/', query] = location.href.split('?');
      const params = new URLSearchParams(query);
      params.set('like', spriteId);
      return `${path}?${params.toString()}`;
    },
  });
  // Not this page, but the one behind it — the entry's own way back, on its way
  // through the sign-in round trip. Only the link below reads it.
  const from = useLocation({ select: (location) => location.state.from });
  const toggle = useToggleSpriteLike();

  const count =
    likeCount === 1
      ? t('sprite.like.countOne', { count: likeCount })
      : t('sprite.like.count', { count: likeCount });
  // The count is the accessible name wherever it is also the button's face, so
  // it is announced along with it; what the click does is carried by
  // `aria-pressed` below, and spelt out by the tooltip, which is read as the
  // description. Where the number is not on the button — the fiche, whose count
  // is the control next door — the name is the gesture instead, since a heart
  // named after a number nobody can see beside it says nothing.
  const label = showCount
    ? count
    : likedByMe
      ? t('sprite.like.remove')
      : t('sprite.like.add');

  const face = (
    <>
      {/* Level with the other icons of whichever row it is in: a number beside
          it is a card's compact face, alone it is one of the fiche's controls. */}
      <Heart
        filled={isSignedIn && likedByMe}
        className={showCount ? 'size-4' : 'size-5'}
      />
      {showCount && <span aria-hidden>{likeCount}</span>}
    </>
  );

  if (!isSignedIn) {
    return (
      <Button variant={variant} size={size} className={className} asChild>
        <Link
          to="/sign-in"
          search={{ redirect: href }}
          // The way out of the fiche, handed on so that it can be handed back:
          // `?redirect=` brings the reader to this address again, but on a new
          // history entry, and a new entry knows nothing. Sign-in and sign-up
          // pass it along between them and back here — see `state: true` on
          // both of them.
          state={{ from }}
          aria-label={label}
          title={t('sprite.like.signIn')}
        >
          {face}
        </Link>
      </Button>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <Button
        variant={variant}
        size={size}
        // Pressed, not checked: this is a toggle, not a form control.
        aria-pressed={likedByMe}
        aria-label={label}
        title={likedByMe ? t('sprite.like.remove') : t('sprite.like.add')}
        // One in-flight request at a time: the optimistic count is already
        // showing, so a second click would only race it.
        disabled={toggle.isPending}
        onClick={() => toggle.mutate({ id: spriteId, liked: !likedByMe })}
        // The accent marks what the reader has acted on; `destructive` is kept
        // for the failure below.
        className={cn(likedByMe && 'text-accent', className)}
      >
        {face}
      </Button>

      {toggle.error && (
        <p role="alert" className="text-xs text-destructive">
          {t('sprite.like.error', {
            message: apiErrorMessage(t, toggle.error),
          })}
        </p>
      )}
    </div>
  );
}

/** Inline rather than an icon dependency, like the four others on the fiche. */
function Heart({ filled, className }: { filled: boolean; className: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l8.8 8.8 8.8-8.8a5.5 5.5 0 0 0 0-7.8Z" />
    </svg>
  );
}
