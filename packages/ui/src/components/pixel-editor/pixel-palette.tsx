import type { KeyboardEvent } from 'react';
import { useRef } from 'react';

import {
  PIXEL_PALETTE,
  TRANSPARENT_INDEX,
} from '#components/pixel-editor/palette';
import { cn } from '#lib/tv';

/** The transparent swatch first, then the ten colours — the eleven of the mock. */
const SWATCHES = [TRANSPARENT_INDEX, ...PIXEL_PALETTE.keys()];

const STEPS: Record<string, number | undefined> = {
  ArrowRight: 1,
  ArrowDown: 1,
  ArrowLeft: -1,
  ArrowUp: -1,
};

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
  const groupRef = useRef<HTMLDivElement>(null);

  const select = (index: number) => {
    onChange(index);
    groupRef.current
      ?.querySelector<HTMLButtonElement>(`[data-index="${index}"]`)
      ?.focus();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = STEPS[event.key];

    if (!step) return;

    event.preventDefault();

    const current = SWATCHES.indexOf(value);
    const next = SWATCHES[(current + step + SWATCHES.length) % SWATCHES.length];

    select(next ?? value);
  };

  return (
    <div
      ref={groupRef}
      // A radiogroup rather than a toolbar: picking a colour is a single choice
      // among eleven, and that is what a screen reader should hear.
      role="radiogroup"
      aria-label={label}
      aria-disabled={disabled || undefined}
      className={className}
      onKeyDown={handleKeyDown}
    >
      {SWATCHES.map((index) => {
        const color = PIXEL_PALETTE[index];
        const checked = index === value;

        return (
          <button
            key={index}
            type="button"
            role="radio"
            data-index={index}
            disabled={disabled}
            aria-checked={checked}
            aria-label={colorLabels[index] ?? transparentLabel}
            title={colorLabels[index] ?? transparentLabel}
            // Roving tabindex, as the radio pattern asks: one tab stop for the
            // whole group, the arrows move within it.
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
