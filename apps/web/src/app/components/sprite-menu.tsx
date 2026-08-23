import { useState } from 'react';
import { Link, useRouter } from '@tanstack/react-router';
import {
  BanIcon,
  ErrorText,
  FlagIcon,
  MenuItem,
  MenuSeparator,
  PencilIcon,
  SignatureIcon,
  TrashIcon,
  menuItemVariants,
} from '@repo/ui';
import type { Sprite } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';
import type { SpriteCategory } from '@repo/contract/sprite';

import { ShareMenu, ShareMenuItems } from '#/components/share-menu';
import { BanSpriteDialog } from '#/features/sprite/components/ban-sprite-dialog';
import { ClaimSpriteDialog } from '#/features/sprite/components/claim-sprite-dialog';
import { DeleteSpriteDialog } from '#/features/sprite/components/delete-sprite-dialog';
import { DownloadMenu } from '#/features/sprite/components/download-menu';
import { EditSpriteDialog } from '#/features/sprite/components/edit-sprite-dialog';
import { ReportDialog } from '#/features/report/components/report-dialog';

type SpriteMenuProps = {
  spriteId: string;
  slug: string;
  title: string;
  /** Read back by the edit dialog, which is the other thing it writes. */
  category: SpriteCategory;
  pixels: Sprite;
  /** Whether the address is one anybody else can open. */
  isDraft: boolean;
  /** Whether the reader drew this: it is what puts « Edit » and « Delete » here. */
  isOwner: boolean;
  /** Whether the reader may act on somebody else's drawing. */
  canModerate: boolean;
  /**
   * Whether « this one is mine » is on offer: an inherited drawing with no
   * author, read by somebody who is signed in and is not a guest.
   *
   * Decided by the route rather than derived here, like `isOwner` beside it —
   * this component holds booleans and dialogs, and the session is the shell's
   * to read.
   */
  canClaim: boolean;
  /**
   * Why this drawing is one only a moderator can see, or `null`.
   *
   * `'author'` is the case worth carrying rather than folding into a boolean:
   * the sprite is hidden because the account that drew it was closed, and
   * unbanning it *here* would undo the wrong ban — so there is nothing to offer
   * about it, and the badge on the page says so on its own.
   */
  banned: 'sprite' | 'author' | null;
  /** Whether reporting is on offer: never one's own drawing, never a draft. */
  canReport: boolean;
  /** Where the author lands once the drawing is gone — see `DeleteSpriteDialog`. */
  onDeleted: () => void | Promise<void>;
  ensureSession: () => Promise<string | null>;
};

/**
 * Everything a drawing can be done to that is not liking it or forking it:
 * taken away, passed on, corrected, destroyed, objected to, or taken out of the
 * world.
 *
 * In `app/components/` because it is the seam between three features —
 * `features/sprite` supplies the downloads and the author's own verbs,
 * `features/report` the dialog — and one feature never imports another. The
 * README calls this out: chrome that knows about a feature belongs to the
 * shell. The route hands it down to `SpriteSpecimen` as a slot.
 *
 * It is one control where the fiche had six. « Download » had its own menu,
 * « share » its own button, and « edit », « delete » and the moderator's ban
 * their own buttons in the row — on a page that does not scroll and has one row
 * for all of it, every verb with a button of its own was a verb competing with
 * the drawing for the screen. What is left outside are the two things a fiche
 * is *for*: releasing a draft, and wearing a drawing as a face.
 *
 * Every dialog is a sibling of the menu rather than a child of it: Ark dismisses
 * a menu on select, and a dialog mounted in its content would be torn down by
 * the very click meant to open it. The state that opens them lives here, which
 * is why this holds six booleans and no logic.
 */
export function SpriteMenu({
  spriteId,
  slug,
  title,
  category,
  pixels,
  isDraft,
  isOwner,
  canModerate,
  canClaim,
  banned,
  canReport,
  onDeleted,
  ensureSession,
}: SpriteMenuProps) {
  const { t } = useTranslations();
  const router = useRouter();
  const [downloadFailed, setDownloadFailed] = useState(false);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [moderating, setModerating] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [claiming, setClaiming] = useState(false);

  // Built from the route table rather than from the slug by hand. The button
  // this replaces assembled `/${slug}` itself and went on doing so after the
  // route moved to `/s/$slug`, so every link shared from this page led to a 404
  // — silently, because nothing checks a string. This cannot drift: the path is
  // typed, and a moved route is a compile error.
  const url = router.buildLocation({ to: '/s/$slug', params: { slug } }).href;
  const absolute = new URL(url, window.location.origin).toString();

  // Nothing to offer on a drawing that is out of the world because its author
  // is: that one is undone from their profile.
  const canBan = canModerate && banned !== 'author';

  return (
    <div className="flex items-center gap-2">
      {/* Outside the menu, which closes on select and would take the message
          with it. */}
      {downloadFailed && (
        <ErrorText size="xs">{t('sprite.detail.downloadError')}</ErrorText>
      )}

      <ShareMenu label={t('common.more')}>
        <DownloadMenu
          pixels={pixels}
          slug={slug}
          onFailed={setDownloadFailed}
        />

        {/* Nothing to pass on while the address answers a 404 to everyone but
            the one person looking at it. */}
        {!isDraft && (
          <>
            <MenuSeparator className="my-1 h-px bg-border" />
            <ShareMenuItems url={absolute} title={title} />
          </>
        )}

        {isOwner && (
          <>
            <MenuSeparator className="my-1 h-px bg-border" />
            {/* One word, two gestures, because there are two things left to
                edit and they are not the same size. A draft is still whole —
                the drawing included — and that is a screen, so this item is a
                link. A published sprite is a title and a category, and that is
                the dialog below: the drawing is final, and it is already on the
                page behind it. */}
            {isDraft ? (
              <MenuItem value="edit" asChild className={menuItemVariants()}>
                {/* `asChild`, so the anchor *is* the item: Ark merges the row's
                    classes and its `role="menuitem"` onto the link, which keeps
                    the address openable in a tab. */}
                <Link to="/sprites/$spriteId/edit" params={{ spriteId }}>
                  <PencilIcon className="size-4 shrink-0 opacity-70" />
                  <span>{t('common.edit')}</span>
                </Link>
              </MenuItem>
            ) : (
              <MenuItem
                value="edit"
                onSelect={() => setEditing(true)}
                className={menuItemVariants()}
              >
                <PencilIcon className="size-4 shrink-0 opacity-70" />
                <span>{t('common.edit')}</span>
              </MenuItem>
            )}

            <MenuItem
              value="delete"
              onSelect={() => setDeleting(true)}
              className={menuItemVariants()}
            >
              <TrashIcon className="size-4 shrink-0 opacity-70" />
              <span>{t('common.delete')}</span>
            </MenuItem>
          </>
        )}

        {/* Its own group, between the author's verbs and the two about
            something being wrong: claiming is neither. It is the one item here
            offered to somebody who is not the author *and* is not objecting —
            the drawing has no author yet, and this is the reader saying it was
            them. */}
        {canClaim && (
          <>
            <MenuSeparator className="my-1 h-px bg-border" />
            <MenuItem
              value="claim"
              onSelect={() => setClaiming(true)}
              className={menuItemVariants()}
            >
              <SignatureIcon className="size-4 shrink-0 opacity-70" />
              <span>{t('sprite.claim.action')}</span>
            </MenuItem>
          </>
        )}

        {/* The two verbs about something being wrong with the drawing, in one
            group: the reader's, and the moderator's answer to it. */}
        {(canReport || canBan) && (
          <MenuSeparator className="my-1 h-px bg-border" />
        )}

        {canReport && (
          /* Opens the dialog below rather than containing it: see the note on
             `ReportDialog`'s `open` prop for why the two are siblings. */
          <MenuItem
            value="report"
            onSelect={() => setReporting(true)}
            className={menuItemVariants()}
          >
            <FlagIcon className="size-4 shrink-0 opacity-70" />
            <span>{t('report.action')}</span>
          </MenuItem>
        )}

        {canBan && (
          <MenuItem
            value="ban"
            onSelect={() => setModerating(true)}
            className={menuItemVariants()}
          >
            <BanIcon className="size-4 shrink-0 opacity-70" />
            <span>
              {banned ? t('moderation.unbanSprite') : t('moderation.banSprite')}
            </span>
          </MenuItem>
        )}
      </ShareMenu>

      {isOwner && !isDraft && (
        <EditSpriteDialog
          spriteId={spriteId}
          title={title}
          category={category}
          open={editing}
          onOpenChange={setEditing}
        />
      )}

      {isOwner && (
        <DeleteSpriteDialog
          spriteId={spriteId}
          open={deleting}
          onOpenChange={setDeleting}
          onDeleted={onDeleted}
        />
      )}

      {canClaim && (
        <ClaimSpriteDialog
          spriteId={spriteId}
          open={claiming}
          onOpenChange={setClaiming}
        />
      )}

      {canBan && (
        <BanSpriteDialog
          spriteId={spriteId}
          banned={banned !== null}
          open={moderating}
          onOpenChange={setModerating}
        />
      )}

      <ReportDialog
        target={{ kind: 'sprite', id: spriteId }}
        ensureSession={ensureSession}
        open={reporting}
        onOpenChange={setReporting}
      />
    </div>
  );
}
