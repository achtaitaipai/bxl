import { Link } from '@tanstack/react-router';
import { useTranslations } from '@repo/i18n/react';

type LicenseNoticeProps = {
  /**
   * The sentence that runs before the link. It varies with the screen — one
   * drawing about to go out on the create and edit screens, a list of drafts on
   * « mes sprites » — where the link after it never does.
   */
  message: string;
};

/**
 * What publishing costs, printed beside the button that does it.
 *
 * Wherever a control publishes, this sits next to it: the create screen, the
 * edit screen of a draft, and the list where a draft can go out in one click.
 * Not a checkbox — a box that has to be ticked before the only button on the
 * screen works is a toll rather than a choice, and it would say nothing the
 * sentence does not. What makes the release real is that it is legible at the
 * moment of the gesture, and that the server records it on the row.
 *
 * The link goes to the terms rather than to the deed itself: the reader wants
 * to know what publishing here does, and the page says that before handing
 * them CC0's own text.
 */
export function LicenseNotice({ message }: LicenseNoticeProps) {
  const { t } = useTranslations();

  return (
    <p className="text-sm text-muted-foreground">
      {message}{' '}
      <Link to="/conditions" className="text-foreground hover:underline">
        {t('sprite.license.link')}
      </Link>
    </p>
  );
}
