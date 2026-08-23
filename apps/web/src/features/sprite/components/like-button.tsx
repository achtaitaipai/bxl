import { useState } from 'react';
import {
  Button,
  ErrorText,
  HeartIcon,
  Tooltip,
  cn,
  type ButtonProps,
} from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';

import { useToggleSpriteLike } from '#/features/sprite/api/like-sprite';
import { apiErrorMessage } from '#/utils/api-error';

type LikeButtonProps = {
  spriteId: string;
  likeCount: number;
  likedByMe: boolean;
  /**
   * Opens a session for whoever has none, and answers with `null` when there is
   * one — or with the reason there is not, worded and ready to be shown.
   *
   * A function rather than the `isSignedIn` boolean this used to take, because
   * the answer to « are you signed in » is no longer the question: a reader
   * without a session is given one by the click, in place, and votes on the
   * same press. What used to happen instead was a link to `/sign-in` with the
   * intent folded into `?like=`, replayed by the fiche on the way back — a page,
   * a round trip and a marker in the address, to arrive at the same vote.
   *
   * The reason comes from up there rather than being invented down here: the
   * guest limiter answers a twenty-first sign-in with « try again in 43
   * seconds », and that number is the only thing the reader can act on. This
   * component would have had one sentence for every refusal.
   *
   * Handed down because a feature must not reach into `features/auth` itself —
   * see the dependency rules in the app README. The route is the seam, as it is
   * for `isOwner` and the moderator's controls beside it.
   */
  ensureSession: () => Promise<string | null>;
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
 * The like control.
 *
 * One shape in every state now: a toggle. Signed out it used to be a link to
 * the sign-in page — the vote was a thing a visitor had to go and qualify for
 * first — and what came back was the same vote, one page and one redirect
 * later. The session is opened under the click instead, so there is nothing
 * left for a second shape to say.
 */
export function LikeButton({
  spriteId,
  likeCount,
  likedByMe,
  ensureSession,
  showCount = true,
  variant = 'ghost',
  size = 'sm',
  className,
}: LikeButtonProps) {
  const { t } = useTranslations();
  const toggle = useToggleSpriteLike();
  // The stretch between the click and the vote, for a reader who arrived
  // without a session: one request, but the button has to stop taking presses
  // for the length of it — a second one would open a second guest, which the
  // API refuses outright.
  //
  // Held here rather than read off `useEnsureSession`, which is the route's and
  // would be shared with every other control it is handed to.
  const [openingSession, setOpeningSession] = useState(false);
  // …and why, when it did not work out. Held rather than read off the hook the
  // function came from: this is the failure of the press the reader just made,
  // and `useEnsureSession` is the route's — shared with every control it is
  // handed to, and outliving any one of their gestures.
  const [sessionFailure, setSessionFailure] = useState<string | null>(null);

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

  // The session first, and it is not the order they happen in: a press clears
  // this one before it starts, so what is here is always the current gesture's,
  // where `toggle.error` is whatever the last mutation left behind — and a
  // press that never reached the mutation has not touched it.
  const failure =
    sessionFailure ??
    (toggle.error && apiErrorMessage(t, toggle.error)) ??
    null;

  /**
   * A session, then the vote — and nothing at all if the first half fails.
   *
   * The optimistic patch in `useToggleSpriteLike` is what makes the order
   * matter: it moves the number on screen the moment the mutation starts, so
   * starting one that is about to be refused for want of a session would show
   * the reader a vote that is not going to happen.
   */
  const press = () => {
    void (async () => {
      setSessionFailure(null);
      setOpeningSession(true);
      const refused = await ensureSession();
      setOpeningSession(false);

      if (refused) setSessionFailure(refused);
      else toggle.mutate({ id: spriteId, liked: !likedByMe });
    })();
  };

  return (
    <div className="flex items-center gap-2">
      <Tooltip
        label={likedByMe ? t('sprite.like.remove') : t('sprite.like.add')}
      >
        <Button
          variant={variant}
          size={size}
          // Pressed, not checked: this is a toggle, not a form control.
          aria-pressed={likedByMe}
          aria-label={label}
          // One in-flight request at a time: the optimistic count is already
          // showing, so a second click would only race it — and before that,
          // one guest at a time, which is this attribute's to hold and nothing
          // else's. Better Auth refuses a second `/sign-in/anonymous` only when
          // it finds a session that is already anonymous, and two presses from
          // a reader who has none yet carry no cookie for it to find: both
          // would be honoured, and the second guest would inherit the vote.
          disabled={openingSession || toggle.isPending}
          onClick={press}
          // The accent marks what the reader has acted on; `destructive` is
          // kept for the failure below.
          className={cn(likedByMe && 'text-accent', className)}
        >
          {/* Level with the other icons of whichever row it is in: a number
              beside it is a card's compact face, alone it is one of the fiche's
              controls. */}
          <HeartIcon
            filled={likedByMe}
            className={showCount ? 'size-4' : 'size-5'}
          />
          {showCount && <span aria-hidden>{likeCount}</span>}
        </Button>
      </Tooltip>

      {failure && (
        <ErrorText size="xs">
          {t('sprite.like.error', { message: failure })}
        </ErrorText>
      )}
    </div>
  );
}
