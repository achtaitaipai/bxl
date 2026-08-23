import {
  Link,
  createFileRoute,
  notFound,
  useLocation,
} from '@tanstack/react-router';
import { Button, MessageScreen, normalizeSprite } from '@repo/ui';
import { t } from '@repo/i18n';
import { useTranslations } from '@repo/i18n/react';
import { USER_ROLE_MODERATOR } from '@repo/contract/moderation';
import { SPRITE_DRAFT } from '@repo/contract/sprite';

import { useEnsureSession } from '#/features/auth/api/ensure-session';
import { useSession } from '#/features/auth/api/session';
import {
  spriteBySlugQueryOptions,
  useSpriteBySlugQuery,
} from '#/features/sprite/api/get-sprite-by-slug';
import { SpriteSpecimen } from '#/features/sprite/components/sprite-specimen';
import { ReportsDialog } from '#/features/report/components/reports-dialog';
import { SpriteMenu } from '#/app/components/sprite-menu';
import { PublishSpriteButton } from '#/features/sprite/components/publish-sprite-button';
import { useGoToMyProfile } from '#/features/profile/api/go-to-my-profile';
import { SetAvatarButton } from '#/features/profile/components/set-avatar-button';
import { BACK_TO_HOME } from '#/hooks/use-back-to';
import { apiErrorCode, apiErrorMessage } from '#/utils/api-error';
import { pageTitle } from '#/utils/document-title';

/**
 * One sprite, at the address the feed advertises.
 *
 * Under `/s/` rather than at the root, where it used to be. A single dynamic
 * segment at the root matched *every* one-segment URL: TanStack ranks static
 * segments above it, so `/sign-in` and `/terms` stayed themselves, but the cost
 * was paid the other way round — a sprite slugged `terms` was a sprite nobody
 * could open, and every route added at the root took another word out of the
 * authors' hands, silently and retroactively. A prefix ends that whole class of
 * conflict: the two namespaces stop being one.
 *
 * What it also gives back is the app's own 404. Unclaimed one-segment addresses
 * no longer arrive here to be turned into one — they match nothing and
 * `defaultNotFoundComponent` answers. The `notFound()` in the loader below stays
 * all the same: it is the answer to a slug that is well-formed and belongs to
 * nobody, which is a different question from an address that is not a sprite's.
 */
export const Route = createFileRoute('/s/$slug')({
  loader: async ({ context: { queryClient }, params: { slug } }) => {
    try {
      // Awaited rather than prefetched: the title below is the tab's, and the
      // head is written before the component renders.
      const sprite = await queryClient.ensureQueryData(
        spriteBySlugQueryOptions(slug),
      );

      return { title: sprite.title };
    } catch (error) {
      // Only when the server says so. Every other failure is transient, and
      // reporting a network outage as an address that does not exist tells the
      // visitor to give up on one that does — so it is left to the error
      // boundary, which offers a retry.
      if (apiErrorCode(error) === 'NOT_FOUND') throw notFound();

      throw error;
    }
  },
  head: ({ loaderData }) => ({
    // Absent while the loader is still running, and on the throw above — which
    // renders the not-found screen rather than this component.
    meta: pageTitle(loaderData?.title ?? t('app.name')),
  }),
  component: SpritePage,
});

function SpritePage() {
  const { slug } = Route.useParams();
  // Written by whichever list the reader followed the sprite from, onto the
  // history entry that click created. Absent when they arrived by the address
  // itself.
  const from = useLocation({ select: (location) => location.state.from });
  const { t } = useTranslations();
  // The shell reads the session; `features/sprite` is not allowed to.
  const { data: session } = useSession();
  // …and the shell is the only tier that may open one, which is what the like
  // control on this page needs from a reader who has none.
  const { ensure: ensureSession } = useEnsureSession();
  // Where a deletion leaves the author: the page they were reading is the page
  // that has just stopped existing.
  const goToMyProfile = useGoToMyProfile();
  const sprite = useSpriteBySlugQuery(slug);

  // Both read here rather than in the components below, for the reason the
  // session's own line gives: `features/` never touches it.
  // `author?.id` rather than `author.id`: a drawing this gallery inherited has
  // none, and nobody is its owner — the menu it gates offers editing, deleting
  // and publishing, all three of which need somebody to be acting on their own
  // sprite.
  const isOwner = Boolean(
    session && sprite.data && session.user.id === sprite.data.author?.id,
  );
  const isModerator = session?.user.role === USER_ROLE_MODERATOR;

  /**
   * Whether « this one is mine » is on offer.
   *
   * Three conditions, and each one is a different question. The drawing has no
   * author — only the sprites this gallery inherited are in that state, and it
   * is the whole of what the gesture is for. Somebody is signed in. And they are
   * not a guest, because a claim outlives the browser that made it where a guest
   * account does not: see `accountProcedure` in `@repo/api`, which is what
   * actually refuses it.
   *
   * Off the session, so it costs no request — and up to five minutes stale, as
   * the moderator's own line above says. Here the staleness only ever hides the
   * item from somebody who has just stopped being a guest; the server would take
   * their claim, and a reload offers it.
   */
  const canClaim = Boolean(
    session &&
    !session.user.isAnonymous &&
    sprite.data &&
    !sprite.data.author &&
    // And not on a drawing that has been taken out of the world, which only a
    // moderator is reading in the first place: they are shown it to judge it,
    // and the server refuses a claim on one for the same reason. Offering an
    // item the mutation would decline is worse than not offering it.
    !sprite.data.banned,
  );

  // The loader resolved this entry before the route rendered, so both branches
  // below are for what happens afterwards: an invalidation whose refetch fails,
  // or one still in flight.
  if (sprite.isError) {
    return (
      <MessageScreen
        title={t('appError.title')}
        description={apiErrorMessage(t, sprite.error)}
        actions={
          <Button variant="outline" asChild>
            <Link to="/" search={{}}>
              {t('common.backHome')}
            </Link>
          </Button>
        }
      />
    );
  }

  return (
    // The gutters are the route's rather than the specimen's, so the message
    // below sits exactly where the page it is waiting for will.
    //
    // The two axes answer different questions, which is why they step at
    // different widths. **Horizontally** these are the app's gutters —
    // `px-4 sm:px-8`, the same pair the header and the feed use — because the
    // header is `w-full` above every page and a fiche that indented further
    // than it read as the header changing shape on the way in. **Vertically**
    // they are this route's own: the page is exactly one screen and never
    // scrolls, so the padding is what the specimen has left to fit in, and it
    // opens up a breakpoint later than the gutters do.
    //
    // And the height is the route's too: one screen, less the header pinned
    // above it. `dvh` rather than `vh`, because on a phone the two differ by
    // the browser's own bar — and a fiche that fits in `vh` is a fiche whose
    // controls sit under that bar. Nothing here scrolls, so what the reader
    // sees is the whole page.
    <main className="mx-auto flex h-[calc(100dvh-var(--app-header))] w-full max-w-6xl flex-col px-4 py-4 sm:px-8 md:py-6">
      {sprite.data ? (
        <SpriteSpecimen
          sprite={sprite.data}
          ensureSession={ensureSession}
          // Computed here rather than in the component, for the reason the line
          // above gives: the shell reads the session, `features/sprite` does
          // not. It is what puts « Edit » on the page — and since « my
          // sprites » was replaced by a public gallery, this fiche is the only
          // way an author reaches the editor for a sprite already published.
          // The two things a fiche is read for, when it is the author reading
          // it. Assembled here rather than in the component for the reason the
          // line above gives, and for one more: `SetAvatarButton` writes to a
          // profile, `features/sprite` may not read `features/profile`, and
          // the route may read both.
          ownerActions={
            isOwner ? (
              <>
                <SetAvatarButton
                  spriteId={sprite.data.id}
                  status={sprite.data.status}
                />
                <PublishSpriteButton
                  spriteId={sprite.data.id}
                  title={sprite.data.title}
                  category={sprite.data.category}
                  status={sprite.data.status}
                />
              </>
            ) : undefined
          }
          // Download, share, copy the link, edit, delete, report, ban.
          // Composed here rather than in the specimen because it crosses
          // `features/sprite` and `features/report`, and one feature never
          // imports another — and because everything it is told about the
          // reader comes off the session, which only the shell may read.
          menu={
            <SpriteMenu
              spriteId={sprite.data.id}
              slug={sprite.data.slug}
              title={sprite.data.title}
              category={sprite.data.category}
              pixels={normalizeSprite(sprite.data.pixels)}
              isDraft={sprite.data.status === SPRITE_DRAFT}
              // What puts « Edit » and « Delete » in the menu. It matters more
              // than it sounds: the author's own list is a public gallery, with
              // no controls beside a tile, so without this line a published
              // sprite could be read by everyone and edited by nobody.
              isOwner={isOwner}
              // Off the session rather than asked for, so it costs no request —
              // and it is up to five minutes stale, `session.cookieCache` being
              // what answers it. A freshly promoted moderator sees the item
              // after a reload; the server would refuse the mutation anyway if
              // they were not one.
              canModerate={isModerator}
              canClaim={canClaim}
              banned={sprite.data.banned}
              // Not one's own drawing — the author can simply delete it — and
              // not a draft, which the server refuses to be told about anyway.
              canReport={!isOwner && sprite.data.status !== SPRITE_DRAFT}
              // Where a deletion leaves the author: the page they were reading
              // is the page that has just stopped existing.
              onDeleted={goToMyProfile}
              ensureSession={ensureSession}
            />
          }
          reportCount={
            isModerator ? (
              <ReportsDialog target={{ kind: 'sprite', id: sprite.data.id }} />
            ) : undefined
          }
          backTo={from ?? BACK_TO_HOME}
        />
      ) : (
        <p className="text-sm text-muted-foreground">{t('common.loading')}</p>
      )}
    </main>
  );
}
