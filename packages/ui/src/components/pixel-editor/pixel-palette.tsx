import {
  PIXEL_PALETTE,
  TRANSPARENT_INDEX,
} from '#components/pixel-editor/palette';
import { useRovingRadio } from '#components/pixel-editor/use-roving-radio';
import { cn } from '#lib/tv';

/** The transparent swatch first, then the ten colours — the eleven of the mock. */
const SWATCHES = [TRANSPARENT_INDEX, ...PIXEL_PALETTE.keys()];

export type PixelPaletteProps = {
  value: number;
  onChange: (index: number) => void;
  disabled?: boolean;
  label: string;
  /** Index-aligned with `PIXEL_PALETTE`; the eraser names itself separately. */
  colorLabels: readonly string[];
  transparentLabel: string;
  className?: string;
  swatchClassName?: string;
};

export function PixelPalette({
  value,
  onChange,
  disabled,
  label,
  colorLabels,
  transparentLabel,
  className,
  swatchClassName,
}: PixelPaletteProps) {
  const { groupRef, select, onKeyDown } = useRovingRadio(
    SWATCHES,
    value,
    onChange,
  );

  return (
    <div
      ref={groupRef}
      // A radiogroup rather than a toolbar: picking a colour is a single choice
      // among eleven, and that is what a screen reader should hear.
      role="radiogroup"
      aria-label={label}
      aria-disabled={disabled || undefined}
      className={className}
      onKeyDown={onKeyDown}
    >
      {SWATCHES.map((index) => {
        const color = PIXEL_PALETTE[index];
        const checked = index === value;

        return (
          <button
            key={index}
            type="button"
            role="radio"
            data-value={index}
            disabled={disabled}
            aria-checked={checked}
            aria-label={colorLabels[index] ?? transparentLabel}
            title={colorLabels[index] ?? transparentLabel}
            // Roving tabindex, as the radio pattern asks: one tab stop for the
            // whole group, and `useRovingRadio` moves within it.
            tabIndex={checked ? 0 : -1}
            style={color ? { backgroundColor: color } : undefined}
            // Selection is styled from `aria-checked` in the slot rather than
            // branched on here: the state a screen reader is told and the state
            // the eye is shown then cannot drift apart.
            className={cn(swatchClassName, !color && 'pixel-checkerboard')}
            onClick={() => select(index)}
          />
        );
      })}
    </div>
  );
}
