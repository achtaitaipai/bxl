import { useCallback, useState } from 'react';
import type { InfiniteData } from '@tanstack/react-query';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { SpriteListItem } from '@repo/api';
import { useTranslations } from '@repo/i18n/react';

import { trpc, trpcClient } from '#/lib/trpc';
import { apiErrorMessage } from '#/utils/api-error';

/**
 * As much of a cached page as this file touches. `setQueriesData` does not read
 * the data type off the filter it is given, so it has to be named — and naming
 * only `items` keeps the rest of the page (its cursor) out of the restatement.
 * The spread below preserves those fields at runtime.
 */
type SpriteFeed = InfiniteData<{ items: SpriteListItem[] }>;

/**
 * Likes or unlikes a sprite, optimistically.
 *
 * Unlike every other sprite mutation this one deliberately does **not** go
 * through `useInvalidateSprites`. The feed is ranked by the like count, so a
 * refetch would re-sort the list under the reader and make the card they just
 * clicked jump somewhere else. Only that card is rewritten, in place, in every
 * cached list at once; the new order comes with the next natural refetch.
 */
export function useToggleSpriteLike() {
  const queryClient = useQueryClient();

  // The paginated lists, named rather than matched on `sprite.pathKey()`:
  // that key also covers the single-row reads, which have no pages to walk.
  // All of them can be showing the same sprite, so all are touched.
  const feeds = () => [
    trpc.sprite.list.infiniteQueryFilter(),
    trpc.sprite.search.infiniteQueryFilter(),
    // A profile's two tabs are the same rows under another filter, and they
    // carry the same button. The « likes » tab is the odd one: unliking from it
    // rewrites a card that no longer belongs to the list it is in. Left where it
    // is on purpose — the row leaves on the next natural refetch, and a card
    // vanishing from under the click that produced it is the jump this whole
    // hook exists to avoid.
    trpc.profile.sprites.infiniteQueryFilter(),
    trpc.profile.likes.infiniteQueryFilter(),
  ];

  // And the public page, which holds one sprite rather than pages of them. It
  // carries the same like button as a card, so the same click has to move the
  // number on it — nothing else would, since this hook deliberately skips the
  // invalidation every other sprite mutation goes through.
  const rows = () => trpc.sprite.bySlug.queryFilter();

  /** Rewrites one sprite inside one cached list, wherever its pages hold it. */
  const rewriteSprite =
    (id: string, update: (sprite: SpriteListItem) => SpriteListItem) =>
    (data: SpriteFeed | undefined) =>
      data && {
        ...data,
        pages: data.pages.map((page) => ({
          ...page,
          items: page.items.map((item) =>
            item.id === id ? update(item) : item,
          ),
        })),
      };

  /** The same, for an entry that is one sprite rather than pages of them. */
  const rewriteRow =
    (id: string, update: (sprite: SpriteListItem) => SpriteListItem) =>
    (data: SpriteListItem | undefined) =>
      data && data.id === id ? update(data) : data;

  /** …and in every cached copy at once, list or page. */
  const patchSprite = (
    id: string,
    update: (sprite: SpriteListItem) => SpriteListItem,
  ) => {
    for (const filter of feeds()) {
      queryClient.setQueriesData<SpriteFeed>(filter, rewriteSprite(id, update));
    }

    queryClient.setQueriesData<SpriteListItem>(rows(), rewriteRow(id, update));
  };

  // The delta is applied to each cached copy rather than computed once: two
  // lists hold two snapshots of the same sprite, and they need not agree.
  const shift = (id: string, liked: boolean) =>
    patchSprite(id, (sprite) => ({
      ...sprite,
      likedByMe: liked,
      likeCount: Math.max(0, sprite.likeCount + (liked ? 1 : -1)),
    }));

  return useMutation({
    // Two procedures, one hook: the caller says where it is going, and the
    // request stays idempotent if it has to be retried.
    mutationFn: ({ id, liked }: { id: string; liked: boolean }) =>
      liked
        ? trpcClient.sprite.like.mutate({ id })
        : trpcClient.sprite.unlike.mutate({ id }),

    onMutate: async ({ id, liked }) => {
      // A refetch already in flight would land after the patch below and undo
      // it, so it is cancelled first — and the snapshot has to be taken with
      // nothing else writing to these entries.
      //
      // Only where there is something to undo. A list still waiting for its
      // first page has no card to patch, and cancelled it would wait for ever:
      // nothing asks again for a query whose key has not changed.
      await Promise.all([
        ...feeds().map((filter) =>
          queryClient.cancelQueries({
            ...filter,
            predicate: ({ state }) => state.data !== undefined,
          }),
        ),
        queryClient.cancelQueries(rows()),
      ]);

      const snapshot = feeds().flatMap((filter) =>
        queryClient.getQueriesData<SpriteFeed>(filter),
      );
      const rowSnapshot = queryClient.getQueriesData<SpriteListItem>(rows());

      shift(id, liked);

      return { snapshot, rowSnapshot };
    },

    onError: (_error, { id }, context) => {
      // What the card held before, put back — rather than the same shift the
      // other way, which would be applied to whatever number is there now. A
      // refetch that landed in between already carries the server's count, and
      // subtracting from it corrupts it.
      //
      // Only this sprite is restored, not the whole entry: another card may have
      // a like of its own in flight, and it is not this failure's to undo.
      for (const [key, data] of context?.snapshot ?? []) {
        const previous = data?.pages
          .flatMap((page) => page.items)
          .find((item) => item.id === id);

        if (previous) {
          queryClient.setQueryData<SpriteFeed>(
            key,
            rewriteSprite(id, () => previous),
          );
        }
      }

      // A single-row entry is its own snapshot, so there is nothing to search:
      // either it held this sprite, and goes back as it was, or it held another
      // one and was never touched.
      for (const [key, data] of context?.rowSnapshot ?? []) {
        if (data?.id === id)
          queryClient.setQueryData<SpriteListItem>(key, data);
      }
    },

    // The server counts the rows; its number wins over the guess above.
    onSuccess: ({ likeCount, likedByMe }, { id }) => {
      patchSprite(id, (sprite) => ({ ...sprite, likeCount, likedByMe }));

      // And the one list this hook cannot rewrite: who liked the sprite.
      //
      // Invalidated rather than patched — the opposite of everything above, and
      // for the reason the feed is not: nothing here is ranked by the count, so
      // a refetch moves nothing under the reader. What it takes to patch is a
      // row this mutation does not have. The reader's own name is in
      // `features/auth`, which a feature may not reach into, and where the row
      // belongs is the server's ordering, not a guess — a list showing « you »
      // in the wrong place, or twice, is worse than one that arrives a moment
      // late.
      //
      // By path rather than by id: the count on the fiche is the only door to
      // this list, so at most one sprite's is ever cached, and a filter built
      // from a partial input is a key match to get subtly wrong for nothing.
      // A closed dialog holds an inactive query, which this leaves stale rather
      // than refetching — it asks again the next time it is opened.
      //
      // Not awaited: the button is disabled while the mutation is in flight,
      // and returning this promise would keep it disabled for the length of a
      // refetch nobody is looking at.
      void queryClient.invalidateQueries(trpc.sprite.likers.pathFilter());
    },
  });
}

type LikeVoteOptions = {
  spriteId: string;
  /**
   * Opens a session for whoever has none, and answers with `null` when there is
   * one — or with the reason there is not, worded and ready to be shown.
   *
   * Handed in rather than read here: `useEnsureSession` lives in
   * `features/auth`, which a feature never reaches into. The route is the seam,
   * and it is the route that owns the one hook two controls may share.
   */
  ensureSession: () => Promise<string | null>;
};

/**
 * A vote, session and all — everything between the gesture and the mutation.
 *
 * Two controls make this call now: the button, which toggles, and the
 * double-tap, which only ever likes. What they have in common is a short
 * sequence that is easy to get subtly wrong, so it is written once:
 *
 * - **The session first, and the vote only if it worked.** Not the order they
 *   happen in but the order they *must* happen in: the optimistic patch above
 *   moves the number on screen the moment the mutation starts, so a vote
 *   started before a sign-in that is about to be refused would show the reader
 *   something that is not going to happen.
 * - **One press at a time.** `pending` covers the sign-in as well as the
 *   mutation, and the second half is the reason: Better Auth refuses a second
 *   `/sign-in/anonymous` only when it finds a session that is *already*
 *   anonymous, and two presses from a reader who has none yet carry no cookie
 *   for it to find. Both would be honoured, and the second guest would inherit
 *   the vote.
 * - **The failure belongs to the press that produced it.** Cleared at the head
 *   of every call, so what is here is always the current gesture's — where
 *   `toggle.error` is whatever the last mutation left behind, and a press that
 *   never reached the mutation has not touched it. The session's reason comes
 *   first for the same reason: it is the more recent of the two.
 *
 * The sentence *around* the reason belongs to whoever owns the control, which
 * is why this hands back the reason bare.
 */
export function useLikeVote({ spriteId, ensureSession }: LikeVoteOptions) {
  const { t } = useTranslations();
  const { mutate, isPending, error } = useToggleSpriteLike();
  const [openingSession, setOpeningSession] = useState(false);
  const [sessionFailure, setSessionFailure] = useState<string | null>(null);

  const vote = useCallback(
    (liked: boolean) => {
      void (async () => {
        setSessionFailure(null);
        setOpeningSession(true);
        const refused = await ensureSession();
        setOpeningSession(false);

        if (refused) setSessionFailure(refused);
        else mutate({ id: spriteId, liked });
      })();
    },
    // `mutate` is the stable half of what `useToggleSpriteLike` hands back, and
    // the only half this closes over.
    [ensureSession, spriteId, mutate],
  );

  return {
    vote,
    pending: openingSession || isPending,
    failure: sessionFailure ?? (error && apiErrorMessage(t, error)) ?? null,
  };
}
