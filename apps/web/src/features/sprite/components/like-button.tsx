import { useEffect, useRef, useState } from 'react';
import {
  Button,
  ErrorText,
  HeartIcon,
  Tooltip,
  cn,
  type ButtonProps,
} from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';

/** As long as `like-pop` runs for in `styles.css`, and no shorter. */
const LIKE_POP_MS = 260;

type LikeButtonProps = {
  likeCount: number;
  likedByMe: boolean;
  /**
   * The press, which is the caller's vote — `useLikeVote`'s, given the state
   * below with it.
   *
   * Owned up there rather than opened here because the page this button is on
   * carries a second way to cast the same vote: a double-tap on the drawing.
   * One vote between them is what keeps the two agreeing about what is in
   * flight and about what went wrong.
   */
  onPress: () => void;
  /** From the same vote: a session being opened, or a mutation in the air. */
  pending: boolean;
  /** …and why it did not work out, worded. Printed beside the button. */
  failure: string | null;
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
 * One shape in every state: a toggle. Signed out it used to be a link to the
 * sign-in page — the vote was a thing a visitor had to go and qualify for
 * first — and what came back was the same vote, one page and one redirect
 * later. The session is opened under the press instead, by `useLikeVote`, so
 * there is nothing left for a second shape to say.
 *
 * Nothing but a face now: the sequence behind a vote — the session first, one
 * press at a time, a failure that belongs to the press that produced it — is in
 * `useLikeVote`, where the double-tap reads it too.
 */
export function LikeButton({
  likeCount,
  likedByMe,
  onPress,
  pending,
  failure,
  showCount = true,
  variant = 'ghost',
  size = 'sm',
  className,
}: LikeButtonProps) {
  const { t } = useTranslations();
  const popping = useLikePop(likedByMe);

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
          // one guest at a time. Better Auth refuses a second
          // `/sign-in/anonymous` only when it finds a session that is already
          // anonymous, and two presses from a reader who has none yet carry no
          // cookie for it to find: both would be honoured, and the second guest
          // would inherit the vote.
          disabled={pending}
          onClick={onPress}
          // The accent marks what the reader has acted on; `destructive` is
          // kept for the failure below.
          className={cn(likedByMe && 'text-accent', className)}
        >
          {/* Level with the other icons of whichever row it is in: a number
              beside it is a card's compact face, alone it is one of the fiche's
              controls. */}
          <HeartIcon
            filled={likedByMe}
            className={cn(
              showCount ? 'size-4' : 'size-5',
              popping && 'like-pop',
            )}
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

/**
 * True for one animation's length, each time the heart fills.
 *
 * On the way *into* liked only, and never on mount — a card scrolled back into
 * a feed would otherwise bump every heart the reader has ever pressed, and
 * taking a vote back is not a thing to celebrate. Which is why this is a
 * transition rather than a class conditioned on `likedByMe`: the state is the
 * same before and after the animation, and only the crossing is the event.
 *
 * The flag is dropped again by a timer rather than by `animationend`: the
 * element is not remounted here — unlike `LikeBurst`, whose whole existence is
 * the animation — so there is nothing to listen on that is guaranteed to fire,
 * a reader who asked for less motion having no animation to end.
 */
function useLikePop(likedByMe: boolean) {
  const [popping, setPopping] = useState(false);
  const previous = useRef(likedByMe);

  useEffect(() => {
    const filled = !previous.current && likedByMe;
    previous.current = likedByMe;
    if (!filled) return;

    setPopping(true);
    const id = setTimeout(() => setPopping(false), LIKE_POP_MS);
    return () => clearTimeout(id);
  }, [likedByMe]);

  return popping;
}
