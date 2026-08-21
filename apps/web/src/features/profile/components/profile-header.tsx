import type { ReactNode } from 'react';
import type { ProfileDetail } from '@repo/api';
import { AvatarView } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';

import { ProfileEditDialog } from '#/features/profile/components/profile-edit-dialog';

type ProfileHeaderProps = {
  profile: ProfileDetail;
  /**
   * What a moderator may do to this account, beside what its owner may do to
   * it. A slot rather than a flag, for the reason the sprite's own page gives:
   * only a route may read the session, and only a route may compose two
   * features.
   */
  moderationActions?: ReactNode;
};

/**
 * Who this page is about: the drawing, the name, the address, and what little
 * they chose to say.
 *
 * The two counts are the tabs' own numbers, printed here rather than in the tab
 * labels — a tab whose label changes width when a page loads is a tab that moves
 * under the pointer.
 */
export function ProfileHeader({
  profile,
  moderationActions,
}: ProfileHeaderProps) {
  const { t } = useTranslations();

  return (
    <header className="flex flex-col gap-4 sm:flex-row sm:items-start">
      {/* Square and pixel-sharp, like every other drawing on the site — no
          circle. An avatar here is a sprite, and rounding one would crop the
          corners its author drew. */}
      <AvatarView
        pixels={profile.avatar.pixels}
        seed={profile.avatar.seed}
        // Decorative: the name is right beside it.
        label=""
        className="w-20 shrink-0 border border-border sm:w-24"
      />

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h1 className="text-2xl leading-tight font-bold sm:text-3xl">
            {profile.name}
          </h1>
          <p className="font-mono text-sm text-muted-foreground">
            @{profile.handle}
          </p>
          {/* Only ever on a page a moderator is reading: for everybody else,
              including its owner, this address answers a 404. */}
          {profile.banned && (
            <p className="font-mono text-label tracking-[0.16em] text-destructive uppercase">
              {t('profile.status.banned')}
            </p>
          )}
        </div>

        {profile.bio && (
          // `whitespace-pre-line` rather than a paragraph per line: the field is
          // prose and the newlines in it are the author's own.
          <p className="mt-2 max-w-prose text-sm whitespace-pre-line text-foreground">
            {profile.bio}
          </p>
        )}

        {profile.links.length > 0 && (
          <ul className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
            {profile.links.map((url) => (
              <li key={url}>
                <a
                  href={url}
                  // `noopener` closes the reverse-window handle a new tab would
                  // otherwise hand the destination; `noreferrer` keeps this
                  // profile out of its logs. `nofollow` because these are
                  // addresses anyone can put on a page nobody vetted.
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className="font-mono text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                >
                  {hostOf(url)}
                </a>
              </li>
            ))}
          </ul>
        )}

        <p className="mt-3 font-mono text-label tracking-[0.16em] text-muted-foreground uppercase">
          {profile.spriteCount === 1
            ? t('profile.countSpritesOne', { count: profile.spriteCount })
            : t('profile.countSprites', { count: profile.spriteCount })}{' '}
          ·{' '}
          {profile.likeCount === 1
            ? t('profile.countLikesOne', { count: profile.likeCount })
            : t('profile.countLikes', { count: profile.likeCount })}
        </p>
      </div>

      {/* One box for both, so a moderator reading their own page does not get
          two columns of controls: a person is at most one of these two things
          in almost every case, and the layout should not depend on it. */}
      {(profile.isMe || moderationActions) && (
        <div className="flex shrink-0 flex-col items-end gap-2">
          {moderationActions}
          {profile.isMe && <ProfileEditDialog profile={profile} />}
        </div>
      )}
    </header>
  );
}

/**
 * The label a link wears: its host, without the `www.`.
 *
 * Computed rather than stored — see the note on `PROFILE_LINKS_MAX` in
 * `@repo/contract/profile`. A renamed site relabels itself, and nobody can write
 * « my site » over an address that is not.
 *
 * The `URL` constructor cannot throw on what the contract lets through, which
 * validates the scheme and the host before this ever sees the string. The
 * fallback is there for the row a migration or a fixture wrote around it.
 */
function hostOf(url: string): string {
  try {
    return new URL(url).host.replace(/^www\./, '');
  } catch {
    return url;
  }
}
