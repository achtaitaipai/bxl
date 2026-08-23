import {
  MenuItem,
  PIXEL_GRID_SIZE,
  menuItemVariants,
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
 * poster. 64 sits in the middle and is what this used to download when it was a
 * button with no menu, so a reader who never opens one gets the file they used
 * to get.
 */
const DOWNLOAD_SCALES = [1, 16, 64, 128];

type DownloadMenuItemsProps = {
  pixels: Sprite;
  /** Names the file — the address is what the reader knows the sprite by. */
  slug: string;
  /**
   * Reported upwards rather than rendered here.
   *
   * The menu closes on select, taking anything inside it with it — so the one
   * place a failure can be shown is beside the trigger, which belongs to
   * whoever opened this. It used to be this component's own `<ErrorText>`, and
   * that only worked while the whole menu was this component's too.
   */
  onFailed: (failed: boolean) => void;
};

/**
 * The drawing as a PNG, rasterised in the browser at the click, at whichever
 * size was asked for.
 *
 * Four items rather than one, because « download » is four questions in one on a
 * drawing eight pixels across: a sprite sheet wants the eight, a message wants
 * something big enough to see. No round trip for any of them — the whole sprite
 * is already here as sixty-four characters, so the file is made where it is
 * asked for. `spritePngBlob` builds and drops its canvas inside the call.
 *
 * A fragment of `MenuItem`s rather than a menu of its own: these now share one
 * with « share », « copy link » and « report », and Ark wants its items as
 * direct children of the content — a wrapper between the two takes them out of
 * the keyboard order.
 */
export function DownloadMenuItems({
  pixels,
  slug,
  onFailed,
}: DownloadMenuItemsProps) {
  const { t } = useTranslations();

  const download = async (scale: number) => {
    onFailed(false);

    try {
      const blob = await spritePngBlob(pixels, scale);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      // The size is in the name: a reader downloading two of them ends up with
      // two files rather than « rocket (1).png ».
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
      onFailed(true);
    }
  };

  return (
    <>
      {DOWNLOAD_SCALES.map((scale) => (
        <MenuItem
          key={scale}
          value={`download-${scale}`}
          onSelect={() => void download(scale)}
          className={menuItemVariants({ align: 'split' })}
        >
          <span>
            {t('sprite.detail.downloadSize', {
              size: PIXEL_GRID_SIZE * scale,
            })}
          </span>
          {/* Said of the first alone: every other step is this one multiplied,
              and naming them all « ×16 » would be arithmetic rather than a
              choice. */}
          {scale === 1 && (
            <span className="font-mono text-label tracking-[0.12em] uppercase opacity-60">
              {t('sprite.detail.downloadNative')}
            </span>
          )}
        </MenuItem>
      ))}
    </>
  );
}
