import { useState } from 'react';
import { useRouter } from '@tanstack/react-router';
import type { ProfileDetail } from '@repo/api';
import {
  BanIcon,
  FlagIcon,
  MenuItem,
  MenuSeparator,
  PencilIcon,
  menuItemVariants,
} from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';

import { ShareMenu, ShareMenuItems } from '#/components/share-menu';
import { BanUserDialog } from '#/features/profile/components/ban-user-dialog';
import { ProfileEditDialog } from '#/features/profile/components/profile-edit-dialog';
import { ReportDialog } from '#/features/report/components/report-dialog';

type ProfileMenuProps = {
  /**
   * The whole profile, because the edit dialog behind « Edit » writes the whole
   * of it — see `updateProfileInput`.
   */
  profile: ProfileDetail;
  /** Whether the reader may close somebody else's account. */
  canModerate: boolean;
  /** Never on one's own profile: there is nothing to tell a moderator about it. */
  canReport: boolean;
  ensureSession: () => Promise<string | null>;
};

/**
 * The same menu as a sprite's, minus the things a profile has none of.
 *
 * No download: there is no file here — the avatar is a drawing with its own page
 * and its own menu, and offering « download » on a profile would be offering
 * somebody's face as a PNG. And no delete: an account is closed by a moderator,
 * not destroyed by its owner. What is left is editing it, the two ways of
 * passing an address on, objecting to what is at it, and shutting the door.
 *
 * In `app/components/` for the reason `SpriteMenu` gives: it composes
 * `features/report` into a page that belongs to `features/profile`, which only
 * the shell may do — and everything it is told about the reader comes off the
 * session, which only the shell may read.
 */
export function ProfileMenu({
  profile,
  canModerate,
  canReport,
  ensureSession,
}: ProfileMenuProps) {
  const { t } = useTranslations();
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [moderating, setModerating] = useState(false);
  const [reporting, setReporting] = useState(false);

  const url = router.buildLocation({
    to: '/u/$handle',
    params: { handle: profile.handle },
    search: {},
  }).href;
  const absolute = new URL(url, window.location.origin).toString();

  return (
    <>
      <ShareMenu label={t('common.more')}>
        <ShareMenuItems url={absolute} title={profile.name} />

        {/* `isMe` rather than anything off the session: answering it needs a
            handle the session deliberately does not carry, so the server is
            what says so. */}
        {profile.isMe && (
          <>
            <MenuSeparator className="my-1 h-px bg-border" />
            {/* Opens the dialog below rather than containing it: see the note
                on `ReportDialog`'s `open` prop for why the two are siblings. */}
            <MenuItem
              value="edit"
              onSelect={() => setEditing(true)}
              className={menuItemVariants()}
            >
              <PencilIcon className="size-4 shrink-0 opacity-70" />
              <span>{t('profile.edit')}</span>
            </MenuItem>
          </>
        )}

        {(canReport || canModerate) && (
          <MenuSeparator className="my-1 h-px bg-border" />
        )}

        {canReport && (
          <MenuItem
            value="report"
            onSelect={() => setReporting(true)}
            className={menuItemVariants()}
          >
            <FlagIcon className="size-4 shrink-0 opacity-70" />
            <span>{t('report.action')}</span>
          </MenuItem>
        )}

        {canModerate && (
          <MenuItem
            value="ban"
            onSelect={() => setModerating(true)}
            className={menuItemVariants()}
          >
            <BanIcon className="size-4 shrink-0 opacity-70" />
            <span>
              {profile.banned
                ? t('moderation.unbanUser')
                : t('moderation.banUser')}
            </span>
          </MenuItem>
        )}
      </ShareMenu>

      {profile.isMe && (
        <ProfileEditDialog
          profile={profile}
          open={editing}
          onOpenChange={setEditing}
        />
      )}

      {canModerate && (
        <BanUserDialog
          handle={profile.handle}
          banned={profile.banned}
          open={moderating}
          onOpenChange={setModerating}
        />
      )}

      <ReportDialog
        target={{ kind: 'user', handle: profile.handle }}
        ensureSession={ensureSession}
        open={reporting}
        onOpenChange={setReporting}
      />
    </>
  );
}
