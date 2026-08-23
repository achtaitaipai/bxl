import { useState } from 'react';
import { useRouter } from '@tanstack/react-router';
import { FlagIcon, MenuItem, MenuSeparator, menuItemVariants } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';

import { ShareMenu, ShareMenuItems } from '#/components/share-menu';
import { ReportDialog } from '#/features/report/components/report-dialog';

type ProfileMenuProps = {
  handle: string;
  name: string;
  /** Never on one's own profile: there is nothing to tell a moderator about it. */
  canReport: boolean;
  ensureSession: () => Promise<string | null>;
};

/**
 * The same menu as a sprite's, minus the thing a profile has none of.
 *
 * No download: there is no file here — the avatar is a drawing with its own page
 * and its own menu, and offering « download » on a profile would be offering
 * somebody's face as a PNG. What is left is the two ways of passing an address
 * on, and the way of objecting to what is at it.
 *
 * In `app/components/` for the reason `SpriteMenu` gives: it composes
 * `features/report` into a page that belongs to `features/profile`, which only
 * the shell may do.
 */
export function ProfileMenu({
  handle,
  name,
  canReport,
  ensureSession,
}: ProfileMenuProps) {
  const { t } = useTranslations();
  const router = useRouter();
  const [reporting, setReporting] = useState(false);

  const url = router.buildLocation({
    to: '/u/$handle',
    params: { handle },
    search: {},
  }).href;
  const absolute = new URL(url, window.location.origin).toString();

  return (
    <>
      <ShareMenu label={t('common.more')}>
        <ShareMenuItems url={absolute} title={name} />

        {canReport && (
          <>
            <MenuSeparator className="my-1 h-px bg-border" />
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
        target={{ kind: 'user', handle }}
        ensureSession={ensureSession}
        open={reporting}
        onOpenChange={setReporting}
      />
    </>
  );
}
