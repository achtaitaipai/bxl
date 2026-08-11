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

export const Disabled: Story = {
  decorators: [constrained],
  args: { defaultValue: TORII, disabled: true },
};
