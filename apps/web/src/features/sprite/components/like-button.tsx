import { Link, useLocation } from '@tanstack/react-router';
import { Button, type ButtonProps } from '@repo/ui';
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
   * Spells the count out — « 39 j'aime » rather than a heart and a number.
   * For the fiche, where the control is one of three under a drawing given the
   * page and has the room; the rows of « mes sprites » keep the compact face.
   */
  labelled?: boolean;
  variant?: ButtonProps['variant'];
  size?: ButtonProps['size'];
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
  labelled,
  variant = 'ghost',
  size = 'sm',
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
  const toggle = useToggleSpriteLike();

  // The count is the accessible name of the control, so it is announced along
  // with it; what the click does is carried by `aria-pressed` below, and spelt
  // out by the tooltip, which is read as the description.
  const label = t('sprite.like.count', { count: likeCount });

  const face = (
    <>
      <Heart filled={isSignedIn && likedByMe} />
      <span aria-hidden>{labelled ? label : likeCount}</span>
    </>
  );

  if (!isSignedIn) {
    return (
      <Button variant={variant} size={size} asChild>
        <Link
          to="/sign-in"
          search={{ redirect: href }}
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
        className={likedByMe ? 'text-accent' : undefined}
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

/** Inline rather than an icon dependency — it is the only one the app needs. */
function Heart({ filled }: { filled: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-4"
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
