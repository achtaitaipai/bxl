import type { Decorator, Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

import { PixelEditor } from '#components/pixel-editor';
import { createEmptySprite } from '#components/pixel-editor/palette';

/** A real row from the previous editor's database — proof the encoding still decodes. */
const TORII =
  '00000000-444444--4----4-44444444-4----4--4----4--4----4--4----4-';

/**
 * The editor takes the width it is given, so every story needs a parent that
 * has one — here a page column, which is how it is actually used: nearly the
 * full width on a phone, a wide column on a desktop. It sits on the stories
 * rather than on the meta because `Widths` makes that very point, and a meta
 * decorator cannot be opted out of.
 */
const constrained: Decorator = (Story) => (
  <div className="w-full max-w-xl">
    <Story />
  </div>
);

const meta = {
  title: 'Components/PixelEditor',
  component: PixelEditor,
  parameters: { layout: 'padded' },
  tags: ['autodocs'],
  args: {
    disabled: false,
  },
  argTypes: {
    value: { table: { disable: true } },
  },
} satisfies Meta<typeof PixelEditor>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { decorators: [constrained] };

/**
 * The header's first control drops the rules off the artboard, for the strokes
 * they get in the way of. It is a preference rather than part of the drawing:
 * kept in `localStorage`, so it survives a reload and is shared by every editor
 * on the page — the two below toggle together.
 */
export const Rules: Story = {
  render: (args) => (
    <div className="flex flex-wrap items-start gap-6">
      <div className="w-72">
        <PixelEditor {...args} defaultValue={TORII} />
      </div>
      <div className="w-72">
        <PixelEditor {...args} defaultValue={TORII} />
      </div>
    </div>
  ),
};

/** The sprite is 64 characters, `-` for a transparent pixel and one digit per colour. */
export const WithValue: Story = {
  decorators: [constrained],
  args: { defaultValue: TORII },
};

/**
 * The width comes from the parent — there is no size prop. Both the grid and
 * the palette span it whole, so the two always line up.
 */
export const Widths: Story = {
  render: (args) => (
    <div className="flex flex-wrap items-start gap-6">
      <div className="w-64">
        <PixelEditor {...args} defaultValue={TORII} />
      </div>
      <div className="w-96">
        <PixelEditor {...args} defaultValue={TORII} />
      </div>
      <div className="w-lg">
        <PixelEditor {...args} defaultValue={TORII} />
      </div>
    </div>
  ),
};

/**
 * Controlled: the value below updates on every pixel a drag crosses, not once
 * the stroke ends.
 */
export const Controlled: Story = {
  decorators: [constrained],
  render: function Controlled(args) {
    const [sprite, setSprite] = useState(createEmptySprite());

    return (
      <div className="flex flex-col gap-3">
        <PixelEditor {...args} value={sprite} onValueChange={setSprite} />
        <code className="text-label break-all text-muted-foreground">
          {sprite}
        </code>
      </div>
    );
  },
};

/**
 * The second bar. Three tools on the left — pen, bucket, move — then undo and
 * redo, then the three transforms.
 *
 * The tools are a radiogroup rather than three toggles, because exactly one of
 * them is ever in hand. They differ in what a press means, and the artboard
 * says which one is coming: the pen tints the cell under the pointer, the
 * bucket outlines the whole region it would flood, and the move tool tints
 * nothing at all — it paints no colour, so promising one would be a lie. Try
 * the bucket on the transparent ground: it is one region, which is what makes
 * it the quickest way to lay a background down.
 *
 * The transforms are one-shots rather than modes, so they need no tool. The
 * move tool wraps rather than clips — drag the drawing off one edge and it
 * arrives at the other, which is what makes eight nudges the identity and a
 * misjudged drag nothing to regret. The arrow keys nudge it by one cell while
 * the tool is in hand, since a roving focus ring designates nothing when what
 * moves is the whole drawing.
 */
export const Tools: Story = {
  decorators: [constrained],
  args: { defaultValue: TORII },
};

/**
 * Undo is cut on the gesture, not on the write.
 *
 * The value below still changes on every pixel a drag crosses — that contract
 * has not moved — but a drag across ten of them is one thing the author did and
 * takes one press to take back. Draw a long diagonal, then press undo once: the
 * whole stroke goes, not its last pixel. Clearing, a transform and an arrow
 * nudge are each a step of their own.
 *
 * `Ctrl`/`Cmd`+`Z` and `Ctrl`/`Cmd`+`Shift`+`Z` do the same, and are listened
 * for on the editor rather than on the window — a text field on the same page
 * keeps its own undo.
 */
export const History: Story = {
  decorators: [constrained],
  render: function History(args) {
    const [sprite, setSprite] = useState(TORII);

    return (
      <div className="flex flex-col gap-3">
        <PixelEditor {...args} value={sprite} onValueChange={setSprite} />
        <code className="text-label break-all text-muted-foreground">
          {sprite}
        </code>
      </div>
    );
  },
};

export const Disabled: Story = {
  decorators: [constrained],
  args: { defaultValue: TORII, disabled: true },
};

/**
 * `layout="stage"` is the same instrument set down on a whole screen rather
 * than in a form: the decks come off the frame and stand at the edges of the
 * room, and the artboard takes whatever is left — capped by the height as much
 * as by the width, which is what the frame cannot do.
 *
 * It needs a parent with a height, since that is what it measures against —
 * here a box, on a page the space under the header. Narrow the window past
 * `sm` and the three decks stack under the drawing, where a thumb reaches them.
 */
export const Stage: Story = {
  parameters: { layout: 'fullscreen' },
  args: { defaultValue: TORII, layout: 'stage' },
  render: (args) => (
    <div className="h-[36rem] w-full bg-background">
      <PixelEditor {...args} />
    </div>
  ),
};
