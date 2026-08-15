import {
  Button,
  Dialog,
  DialogBackdrop,
  DialogContent,
  DialogDescription,
  DialogPortal,
  DialogPositioner,
  DialogTitle,
} from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';
import type { SpriteCategory } from '@repo/contract/sprite';

import { CATEGORY_KEYS } from '#/features/sprite/constants';
import { LicenseNotice } from '#/features/sprite/components/license-notice';

type PublishConfirmDialogProps = {
  /**
   * What is about to go out — and, by being there at all, that the question is
   * open. One prop rather than an `open` beside the values, because there is no
   * such thing as this dialog asking about nothing.
   */
  sprite: { title: string; category: SpriteCategory } | null;
  pending: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

/**
 * The question publishing asks, wherever it is asked from.
 *
 * Two screens open it — the studio, off the button that publishes what is on
 * the artboard, and the fiche, off the button that releases a draft — and what
 * it costs has to be said once and said the same. Written here rather than
 * copied into both: nothing would catch the two drifting apart, and they are
 * about the same irreversible gesture.
 *
 * It reads back the two things the author is committing to, because publishing
 * fixes both: the title becomes the address, and the category is the shelf
 * readers browse the drawing on. Neither is on screen behind the backdrop on
 * every route that opens this — and on the one where they are, they are a field
 * and a select, which is precisely what this is the last chance to re-read.
 */
export function PublishConfirmDialog({
  sprite,
  pending,
  onConfirm,
  onCancel,
}: PublishConfirmDialogProps) {
  const { t } = useTranslations();

  return (
    <Dialog
      open={sprite !== null}
      onOpenChange={({ open }) => !open && onCancel()}
    >
      <DialogPortal>
        <DialogBackdrop className="fixed inset-0 z-50 bg-foreground/50" />
        <DialogPositioner className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <DialogContent className="flex w-full max-w-lg flex-col gap-4 border border-foreground bg-surface p-6 outline-none">
            {sprite && (
              <>
                <DialogTitle className="font-display text-3xl tracking-[0.005em] text-balance uppercase">
                  {t('sprite.publish.confirmTitle', { title: sprite.title })}
                </DialogTitle>

                {/* Under the title, in the small capitals a category is set in
                    everywhere else on the site — the cartel of the studio and
                    the line under the drawing on the fiche. */}
                <p className="-mt-2 font-mono text-label tracking-[0.16em] text-muted-foreground uppercase">
                  {t('sprite.publish.confirmCategory', {
                    category: t(CATEGORY_KEYS[sprite.category]),
                  })}
                </p>

                <DialogDescription asChild>
                  <LicenseNotice message={t('sprite.license.notice')} />
                </DialogDescription>

                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <Button disabled={pending} onClick={onConfirm}>
                    {t('sprite.publish.confirmSubmit')}
                  </Button>
                  <Button variant="ghost" onClick={onCancel}>
                    {t('sprite.publish.confirmCancel')}
                  </Button>
                </div>
              </>
            )}
          </DialogContent>
        </DialogPositioner>
      </DialogPortal>
    </Dialog>
  );
}
