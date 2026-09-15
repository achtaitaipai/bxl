import { DiceButton } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';

type RandomTitleButtonProps = {
  /** Handed the title drawn — the field's own `handleChange`. */
  onPick: (title: string) => void;
  disabled?: boolean;
};

/**
 * The die beside a title field that opens empty: one press, one title.
 *
 * It used to be drawn once and written into the field before anybody asked,
 * which made a suggestion look like an answer already given. An empty field
 * says plainly what it wants, and this is for whoever came here to draw and
 * would rather not stop to name the result — pressed as often as it takes, each
 * press a new pair. The roll is `DiceButton`'s; what it draws is this feature's.
 *
 * The word lists are fetched on the first roll rather than imported: this
 * button stands in `EditSpriteDialog`, which the fiche of every sprite mounts,
 * and 35 KB of words is a lot to ask of every visitor to a page for a button
 * only its author will ever see. Vite splits them into a chunk of their own,
 * and every roll after the first finds it loaded.
 */
export function RandomTitleButton({
  onPick,
  disabled,
}: RandomTitleButtonProps) {
  const { t } = useTranslations();

  return (
    <DiceButton
      label={t('sprite.form.titleRandom')}
      disabled={disabled}
      onRoll={() => {
        void import('#/features/sprite/random-title').then(
          ({ randomSpriteTitle }) => onPick(randomSpriteTitle()),
        );
      }}
    />
  );
}
