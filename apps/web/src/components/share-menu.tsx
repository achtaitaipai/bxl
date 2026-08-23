import { useState, type ReactNode } from 'react';
import {
  Button,
  ErrorText,
  LinkIcon,
  Menu,
  MenuContent,
  MenuItem,
  MenuPortal,
  MenuPositioner,
  MenuTrigger,
  MoreIcon,
  ShareIcon,
  Tooltip,
  menuContentVariants,
  menuItemVariants,
} from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';

/**
 * How long « Copied » stays on the item before it goes back to being a verb.
 *
 * This app has no toast, and deliberately: every failure and every
 * acknowledgement is rendered where the gesture was. So the item reports on
 * itself — long enough to be read, short enough that a menu reopened a minute
 * later does not still claim something just happened.
 */
const COPIED_MS = 2_000;

type ShareMenuProps = {
  /** Names the trigger, for a screen reader and for the tooltip. */
  label: string;
  children: ReactNode;
};

/**
 * The « ⋯ » a page hangs its secondary verbs off.
 *
 * In the shared tier because two features open one — a sprite and a profile —
 * and one feature never imports another. What goes *in* it is the caller's:
 * this is the trigger, the portal and the box, and nothing about sprites.
 *
 * It gathers what used to be a row of icon buttons beside the drawing. A fiche
 * is one screen that does not scroll, and every verb that earned its own button
 * was a verb competing with the drawing for it.
 */
export function ShareMenu({ label, children }: ShareMenuProps) {
  return (
    <Menu
      aria-label={label}
      positioning={{ placement: 'bottom-end', gutter: 8 }}
    >
      <MenuTrigger asChild>
        <Tooltip label={label}>
          <Button variant="ghost" size="md" aria-label={label}>
            <MoreIcon className="size-5" />
          </Button>
        </Tooltip>
      </MenuTrigger>
      <MenuPortal>
        <MenuPositioner>
          <MenuContent className={menuContentVariants({ width: 'lg' })}>
            {children}
          </MenuContent>
        </MenuPositioner>
      </MenuPortal>
    </Menu>
  );
}

type ShareMenuItemsProps = {
  /**
   * The whole address, built by the caller from the route table rather than
   * assembled here.
   *
   * It is why this takes a URL and not a slug: the button this replaces built
   * `/${slug}` by hand, and went on doing so after the route moved to
   * `/s/$slug` — so every link shared from the site led to a 404, silently. A
   * caller that goes through `buildLocation` cannot make that mistake again.
   */
  url: string;
  /** What the share sheet offers as the name of the thing. */
  title: string;
};

/**
 * Two ways to pass an address on, for a menu that already exists.
 *
 * A fragment rather than a component with a box, because Ark's menu wants its
 * items as direct children of the content — a wrapper between the two takes
 * them out of the keyboard order.
 */
export function ShareMenuItems({ url, title }: ShareMenuItemsProps) {
  const { t } = useTranslations();
  // Read once, when the component first renders: this app has no SSR, so
  // `navigator` is here from the first paint, and a capability does not change
  // under a mounted menu.
  const [canShare] = useState(
    () =>
      typeof navigator !== 'undefined' && typeof navigator.share === 'function',
  );
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);

  const share = async () => {
    try {
      await navigator.share({ title, url });
    } catch {
      // Deliberately silent. Nearly every rejection here is the reader closing
      // the sheet, which is not a failure and needs no telling; the rest are the
      // platform's own refusals, and there is nothing a message would help with.
    }
  };

  const copy = async () => {
    setFailed(false);

    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), COPIED_MS);
    } catch {
      // Unlike the share sheet, this one is worth reporting: an insecure context
      // or a denied permission fails without the reader doing anything, and a
      // « Copy link » that quietly copies nothing is worse than one that says so.
      setFailed(true);
    }
  };

  return (
    <>
      {/* Absent where the Web Share API is, rather than disabled: a machine
          without a share sheet is offered the line below instead, which is the
          whole reason « copy » is here at all. */}
      {canShare && (
        <MenuItem
          value="share"
          onSelect={() => void share()}
          className={menuItemVariants()}
        >
          <ShareIcon className="size-4 shrink-0 opacity-70" />
          <span>{t('common.share')}</span>
        </MenuItem>
      )}

      {/* `closeOnSelect={false}`, which is what lets the item report on itself:
          a menu that shut on the click would take the acknowledgement with it. */}
      <MenuItem
        value="copy"
        closeOnSelect={false}
        onSelect={() => void copy()}
        className={menuItemVariants()}
      >
        <LinkIcon className="size-4 shrink-0 opacity-70" />
        <span>{copied ? t('common.copied') : t('common.copyLink')}</span>
      </MenuItem>

      {failed && (
        <ErrorText size="xs" className="px-3 py-1">
          {t('common.copyError')}
        </ErrorText>
      )}
    </>
  );
}
