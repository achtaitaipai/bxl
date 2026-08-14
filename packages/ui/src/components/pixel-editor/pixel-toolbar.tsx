import type { KeyboardEvent } from 'react';
import { useRef } from 'react';

import {
  DicesIcon,
  FlipHorizontalIcon,
  FlipVerticalIcon,
  MoveIcon,
  PaintBucketIcon,
  PencilIcon,
  Redo2Icon,
  RotateCwIcon,
  Undo2Icon,
} from 'lucide-react';

import { Button } from '#components/button';

/**
 * What a press on the artboard does. The eraser is deliberately not one of
 * them — it is the transparent swatch, and has been since before there were
 * tools: a colour that happens to paint nothing needs no mode of its own, and
 * making it one would give the palette and the toolbar two ways to say it.
 */
export const PIXEL_TOOLS = ['pen', 'fill', 'move'] as const;

export type PixelTool = (typeof PIXEL_TOOLS)[number];

const TOOL_ICONS = {
  pen: PencilIcon,
  fill: PaintBucketIcon,
  move: MoveIcon,
} satisfies Record<PixelTool, typeof PencilIcon>;

const STEPS: Record<string, number | undefined> = {
  ArrowRight: 1,
  ArrowDown: 1,
  ArrowLeft: -1,
  ArrowUp: -1,
};

export type PixelToolbarProps = {
  tool: PixelTool;
  onToolChange: (tool: PixelTool) => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onRotate: () => void;
  onMirror: (axis: 'horizontal' | 'vertical') => void;
  /**
   * Whether there is a drawing to turn or reflect at all. The same reading as
   * `canUndo` one group to the left, and as the clear button in the header: a
   * live control next to a blank artboard reads as if it did something, and an
   * empty sprite is its own rotation.
   */
  canTransform: boolean;
  /**
   * Draws a whole sprite over whatever is there. No `canRandom` beside it:
   * unlike a rotation, this one has something to say on a blank artboard — it
   * is the only control here that does.
   */
  onRandom: () => void;
  disabled?: boolean;
  toolsLabel: string;
  /** Named by tool rather than positionally: three is few enough to say so. */
  toolLabels: Record<PixelTool, string>;
  undoLabel: string;
  redoLabel: string;
  rotateLabel: string;
  mirrorHorizontalLabel: string;
  mirrorVerticalLabel: string;
  randomLabel: string;
  className?: string;
  groupClassName?: string;
  actionClassName?: string;
  toolClassName?: string;
  dividerClassName?: string;
  children?: never;
};

export function PixelToolbar({
  tool,
  onToolChange,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  onRotate,
  onMirror,
  canTransform,
  onRandom,
  disabled,
  toolsLabel,
  toolLabels,
  undoLabel,
  redoLabel,
  rotateLabel,
  mirrorHorizontalLabel,
  mirrorVerticalLabel,
  randomLabel,
  className,
  groupClassName,
  actionClassName,
  toolClassName,
  dividerClassName,
}: PixelToolbarProps) {
  const toolsRef = useRef<HTMLDivElement>(null);

  const select = (next: PixelTool) => {
    onToolChange(next);
    toolsRef.current
      ?.querySelector<HTMLButtonElement>(`[data-tool="${next}"]`)
      ?.focus();
  };

  // The same roving arrows as the palette, for the same reason: one tab stop
  // for a group that is one choice.
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = STEPS[event.key];

    if (!step) return;

    event.preventDefault();

    const current = PIXEL_TOOLS.indexOf(tool);
    const next =
      PIXEL_TOOLS[(current + step + PIXEL_TOOLS.length) % PIXEL_TOOLS.length];

    select(next ?? tool);
  };

  return (
    <div className={className}>
      {/* A radiogroup rather than a set of toggles: exactly one tool is in hand,
       * and three independent pressed buttons would let a screen reader believe
       * otherwise. The same shape as the palette one row down. */}
      <div
        ref={toolsRef}
        role="radiogroup"
        aria-label={toolsLabel}
        aria-disabled={disabled || undefined}
        className={groupClassName}
        onKeyDown={handleKeyDown}
      >
        {PIXEL_TOOLS.map((name) => {
          const Icon = TOOL_ICONS[name];
          const checked = name === tool;

          return (
            <Button
              key={name}
              variant="ghost"
              size="md"
              role="radio"
              data-tool={name}
              aria-checked={checked}
              aria-label={toolLabels[name]}
              title={toolLabels[name]}
              tabIndex={checked ? 0 : -1}
              className={toolClassName}
              disabled={disabled}
              onClick={() => select(name)}
            >
              <Icon className="size-4.5" aria-hidden="true" />
            </Button>
          );
        })}
      </div>

      <div aria-hidden="true" className={dividerClassName} />

      {/* Not toggles and not a group: two one-shot actions, whose whole state is
       * whether there is anything left to step through. */}
      <div className={groupClassName}>
        <Button
          variant="ghost"
          size="md"
          aria-label={undoLabel}
          title={undoLabel}
          className={actionClassName}
          disabled={disabled || !canUndo}
          onClick={onUndo}
        >
          <Undo2Icon className="size-4.5" aria-hidden="true" />
        </Button>
        <Button
          variant="ghost"
          size="md"
          aria-label={redoLabel}
          title={redoLabel}
          className={actionClassName}
          disabled={disabled || !canRedo}
          onClick={onRedo}
        >
          <Redo2Icon className="size-4.5" aria-hidden="true" />
        </Button>
      </div>

      <div aria-hidden="true" className={dividerClassName} />

      <div className={groupClassName}>
        <Button
          variant="ghost"
          size="md"
          aria-label={rotateLabel}
          title={rotateLabel}
          className={actionClassName}
          disabled={disabled || !canTransform}
          onClick={onRotate}
        >
          <RotateCwIcon className="size-4.5" aria-hidden="true" />
        </Button>
        <Button
          variant="ghost"
          size="md"
          aria-label={mirrorHorizontalLabel}
          title={mirrorHorizontalLabel}
          className={actionClassName}
          disabled={disabled || !canTransform}
          onClick={() => onMirror('horizontal')}
        >
          <FlipHorizontalIcon className="size-4.5" aria-hidden="true" />
        </Button>
        <Button
          variant="ghost"
          size="md"
          aria-label={mirrorVerticalLabel}
          title={mirrorVerticalLabel}
          className={actionClassName}
          disabled={disabled || !canTransform}
          onClick={() => onMirror('vertical')}
        >
          <FlipVerticalIcon className="size-4.5" aria-hidden="true" />
        </Button>
      </div>

      <div aria-hidden="true" className={dividerClassName} />

      {/* Its own group rather than a fourth icon among the transforms: those
       * three keep the drawing and only move it about, whereas this one throws
       * it away. The divider is the whole warning — undo is one group to the
       * left, and a confirmation for something a press of it takes back would
       * be in the way far more often than it would help. */}
      <div className={groupClassName}>
        <Button
          variant="ghost"
          size="md"
          aria-label={randomLabel}
          title={randomLabel}
          className={actionClassName}
          disabled={disabled}
          onClick={onRandom}
        >
          <DicesIcon className="size-4.5" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
