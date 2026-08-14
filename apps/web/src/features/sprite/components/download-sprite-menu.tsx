import { useState } from 'react';
import {
  Button,
  Menu,
  MenuContent,
  MenuItem,
  MenuPortal,
  MenuPositioner,
  MenuTrigger,
  PIXEL_GRID_SIZE,
  spritePngBlob,
  type Sprite,
} from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';

/**
 * How long the blob URL is kept alive after the click. Firefox and Safari read
 * the blob after the handler returns, and a revoked URL aborts the download in
 * silence — the anchor never throws, so nothing would tell the reader. Minutes
 * rather than a frame, because the cost of holding it is one image in memory
 * and the cost of dropping it early is a file that never arrives.
 */
const REVOKE_DELAY_MS = 60_000;

/**
 * What one sprite pixel becomes, in image pixels.
 *
 * Powers of two, so a pixel lands on whole device pixels at every step and the
 * edges stay hard. The first is the drawing itself, eight pixels across — the
 * file a game engine wants and the one nothing else offers; the last is a
 * poster. 64 sits in the middle and is what this button downloaded when it had
 * no menu, so a reader who never opens one gets the file they used to get.
 */
const DOWNLOAD_SCALES = [1, 16, 64, 128];

type DownloadSpriteMenuProps = {
  pixels: Sprite;
  /** Names the file — the address is what the reader knows the sprite by. */
  slug: string;
};

/**
 * The drawing as a PNG, rasterised in the browser at the click, at whichever
 * size was asked for.
 *
 * A menu rather than a button, because « télécharger » is four questions in one
 * on a drawing eight pixels across: a sprite sheet wants the eight, a message
 * wants something big enough to see. No round trip for any of them — the whole
 * sprite is already here as sixty-four characters, so the file is made where it
 * is asked for. `spritePngBlob` builds and drops its canvas inside the call.
 */
export function DownloadSpriteMenu({ pixels, slug }: DownloadSpriteMenuProps) {
  const { t } = useTranslations();
  const [failed, setFailed] = useState(false);

  const download = async (scale: number) => {
    setFailed(false);

    try {
      const blob = await spritePngBlob(pixels, scale);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      // The size is in the name: a reader downloading two of them ends up with
      // two files rather than « fusee (1).png ».
      link.download = `${slug}-${PIXEL_GRID_SIZE * scale}.png`;

      // In the document rather than detached: a click on an anchor that is not
      // in the tree does nothing in some browsers, and it costs one frame.
      document.body.append(link);
      link.click();
      link.remove();

      // Not straight away: the download is handed to the browser, which has not
      // finished reading the blob when the handler returns. A timeout rather
      // than an animation frame, which a background tab never runs.
      setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS);
    } catch {
      // Nothing here is the reader's doing — no context, no encoder — so the
      // message says what did not happen and nothing more.
      setFailed(true);
    }
  };

  return (
    <>
      <Menu
        aria-label={t('sprite.detail.download')}
        positioning={{ placement: 'bottom-end', gutter: 8 }}
      >
        <MenuTrigger asChild>
          <Button
            variant="ghost"
            size="md"
            aria-label={t('sprite.detail.download')}
            title={t('sprite.detail.download')}
          >
            <DownloadIcon />
          </Button>
        </MenuTrigger>
        <MenuPortal>
          <MenuPositioner>
            <MenuContent className="menu-content z-50 min-w-52 border border-foreground bg-surface p-1 outline-none">
              {DOWNLOAD_SCALES.map((scale) => (
                <MenuItem
                  key={scale}
                  value={String(scale)}
                  onSelect={() => void download(scale)}
                  className="flex cursor-pointer items-baseline justify-between gap-6 px-3 py-2 text-label font-medium tracking-[0.02em] outline-none data-highlighted:bg-foreground data-highlighted:text-primary-foreground"
                >
                  <span>
                    {t('sprite.detail.downloadSize', {
                      size: PIXEL_GRID_SIZE * scale,
                    })}
                  </span>
                  {/* Said of the first alone: every other step is this one
                      multiplied, and naming them all « ×16 » would be arithmetic
                      rather than a choice. */}
                  {scale === 1 && (
                    <span className="font-mono text-label tracking-[0.12em] uppercase opacity-60">
                      {t('sprite.detail.downloadNative')}
                    </span>
                  )}
                </MenuItem>
              ))}
            </MenuContent>
          </MenuPositioner>
        </MenuPortal>
      </Menu>

      {failed && (
        <p role="alert" className="text-sm text-destructive">
          {t('sprite.detail.downloadError')}
        </p>
      )}
    </>
  );
}

/** An arrow coming down into a tray. Inline, like the four others. */
function DownloadIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-5"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M12 3v11m0 0 4-4m-4 4-4-4" />
      <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
    </svg>
  );
}
