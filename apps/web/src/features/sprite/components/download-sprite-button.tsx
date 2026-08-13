import { useState } from 'react';
import { Button, spritePngBlob, type Sprite } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';

/**
 * How long the blob URL is kept alive after the click. Firefox and Safari read
 * the blob after the handler returns, and a revoked URL aborts the download in
 * silence — the anchor never throws, so nothing would tell the reader. Minutes
 * rather than a frame, because the cost of holding it is one image in memory
 * and the cost of dropping it early is a file that never arrives.
 */
const REVOKE_DELAY_MS = 60_000;

type DownloadSpriteButtonProps = {
  pixels: Sprite;
  /** Names the file — the address is what the reader knows the sprite by. */
  slug: string;
};

/**
 * The drawing as a PNG, rasterised in the browser at the click.
 *
 * A button rather than a link, and no round trip: the whole sprite is already
 * here as sixty-four characters, so the file is made where it is asked for.
 * `spritePngBlob` builds and drops its canvas inside the call — nothing of this
 * costs anything until someone presses it.
 */
export function DownloadSpriteButton({
  pixels,
  slug,
}: DownloadSpriteButtonProps) {
  const { t } = useTranslations();
  const [failed, setFailed] = useState(false);

  const download = async () => {
    setFailed(false);

    try {
      const blob = await spritePngBlob(pixels);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${slug}.png`;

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
      <Button variant="outline" onClick={() => void download()}>
        {t('sprite.detail.download')}
      </Button>

      {failed && (
        <p role="alert" className="text-sm text-destructive">
          {t('sprite.detail.downloadError')}
        </p>
      )}
    </>
  );
}
