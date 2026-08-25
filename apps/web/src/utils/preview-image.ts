/**
 * The card a shared link to this site shows, as the three facts about it that
 * more than one place needs.
 *
 * Read by `vite.config.ts`, which declares them in the head, and by
 * `scripts/preview-assets.ts`, which draws the file. The head promises a size
 * so a card can reserve the right box before the picture arrives, and a promise
 * the file does not keep is a card that reflows in front of the reader.
 *
 * The address is under `public/` rather than imported as an asset, and
 * deliberately: Vite would fingerprint an import, and a fingerprint is the one
 * thing this URL must not have. Slack and Facebook hold an unfurl for weeks —
 * the address in a card scraped today is fetched again long after the deploy
 * that renamed it, and a hashed name that has been replaced is a 404 where the
 * picture was.
 */
export const PREVIEW_IMAGE_PATH = '/og.png';

/**
 * 1.91:1, the ratio every unfurler crops its wide card from, at the size they
 * all name. Under 600 wide some of them fall back to the small square card
 * instead, which shows a gallery at the size of a favicon.
 */
export const PREVIEW_IMAGE_WIDTH = 1200;
export const PREVIEW_IMAGE_HEIGHT = 630;
