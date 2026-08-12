import { useQuery } from '@tanstack/react-query';

import { trpc } from '#/lib/trpc';

/**
 * A single sprite, by the address its author hands around.
 *
 * Public, unlike `byId`: whoever follows a shared link has no session, and the
 * procedure reads one only to fill in `likedByMe`. It answers with the same
 * shape the feed's cards are built from, so the page and the list agree.
 */
export const spriteBySlugQueryOptions = (slug: string) =>
  trpc.sprite.bySlug.queryOptions({ slug });

export function useSpriteBySlugQuery(slug: string) {
  return useQuery(spriteBySlugQueryOptions(slug));
}
