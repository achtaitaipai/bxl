import { useState } from 'react';
import { useRouter } from '@tanstack/react-router';
import {
  ErrorText,
  FlagIcon,
  MenuItem,
  MenuSeparator,
  menuItemVariants,
} from '@repo/ui';
import type { Sprite } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';

import { ShareMenu, ShareMenuItems } from '#/components/share-menu';
import { DownloadMenuItems } from '#/features/sprite/components/download-menu-items';
import { ReportDialog } from '#/features/report/components/report-dialog';

type SpriteMenuProps = {
  spriteId: string;
  slug: string;
  title: string;
  pixels: Sprite;
  /** Whether reporting is on offer: never one's own drawing, never a draft. */
  canReport: boolean;
  /** Whether the address is one anybody else can open. */
  isDraft: boolean;
  ensureSession: () => Promise<string | null>;
};

/**
 * Everything a reader can do with a drawing that is not liking it or forking it:
 * take it away, pass it on, or object to it.
 *
 * In `app/components/` because it is the seam between two features —
 * `features/sprite` supplies the download items, `features/report` the dialog —
 * and one feature never imports another. The README calls this out: chrome that
 * knows about a feature belongs to the shell. The route hands it down to
 * `SpriteSpecimen` as a slot, the way it already hands down `ownerActions`.
 *
 * It replaces two icon buttons on a page that does not scroll. « Download » had
 * its own menu and « share » its own button, and both were competing with the
 * drawing for the one row of controls the fiche has.
 */
export function SpriteMenu({
  spriteId,
  slug,
  title,
  pixels,
  canReport,
  isDraft,
  ensureSession,
}: SpriteMenuProps) {
  const { t } = useTranslations();
  const router = useRouter();
  const [reporting, setReporting] = useState(false);
  const [downloadFailed, setDownloadFailed] = useState(false);

  // Built from the route table rather than from the slug by hand. The button
  // this replaces assembled `/${slug}` itself and went on doing so after the
  // route moved to `/s/$slug`, so every link shared from this page led to a 404
  // — silently, because nothing checks a string. This cannot drift: the path is
  // typed, and a moved route is a compile error.
  const url = router.buildLocation({ to: '/s/$slug', params: { slug } }).href;
  const absolute = new URL(url, window.location.origin).toString();

  return (
    <div className="flex items-center gap-2">
      {/* Outside the menu, which closes on select and would take the message
          with it. */}
      {downloadFailed && (
        <ErrorText size="xs">{t('sprite.detail.downloadError')}</ErrorText>
      )}

      <ShareMenu label={t('common.more')}>
        <DownloadMenuItems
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

        {canReport && (
          <>
            <MenuSeparator className="my-1 h-px bg-border" />
            {/* Opens the dialog below rather than containing it: see the note on
                `ReportDialog`'s `open` prop for why the two are siblings. */}
            <MenuItem
              value="report"
              onSelect={() => setReporting(true)}
              className={menuItemVariants()}
            >
              <FlagIcon className="size-4 shrink-0 opacity-70" />
              <span>{t('report.action')}</span>
            </MenuItem>
          </>
        )}
      </ShareMenu>

      <ReportDialog
        target={{ kind: 'sprite', id: spriteId }}
        ensureSession={ensureSession}
        open={reporting}
        onOpenChange={setReporting}
      />
    </div>
  );
}
