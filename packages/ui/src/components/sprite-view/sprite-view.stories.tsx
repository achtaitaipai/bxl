import type { Meta, StoryObj } from '@storybook/react-vite';

import { SpriteView } from '#components/sprite-view';
import { createEmptySprite } from '#components/pixel-editor/palette';

/** A real row from the previous editor's database — the same one the editor's stories use. */
const TORII =
  '00000000-444444--4----4-44444444-4----4--4----4--4----4--4----4-';

const HEART =
  '-44--44-444444444444444444444444-444444---4444-----44-----------';

const meta = {
  title: 'Components/SpriteView',
  component: SpriteView,
  parameters: { layout: 'padded' },
  tags: ['autodocs'],
  args: {
    value: TORII,
    label: 'Torii',
  },
  argTypes: {
    value: { table: { disable: true } },
  },
  decorators: [
    (Story) => (
      <div className="w-40">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof SpriteView>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/**
 * Every pixel transparent, which is what the editor starts from — and invisible
 * without something behind it. `pixel-checkerboard` is that something, put on
 * from the outside: the component draws opaque pixels and nothing else.
 */
export const Empty: Story = {
  args: {
    value: createEmptySprite(),
    label: '',
    className: 'pixel-checkerboard',
  },
};

/** No size prop: the parent sets a width and the square follows it. */
export const Sizes: Story = {
  decorators: [],
  render: (args) => (
    <div className="flex flex-wrap items-end gap-6">
      <div className="w-8">
        <SpriteView {...args} />
      </div>
      <div className="w-16">
        <SpriteView {...args} />
      </div>
      <div className="w-40">
        <SpriteView {...args} />
      </div>
    </div>
  ),
};

/**
 * A row written by an older schema, or by hand. `normalizeSprite` pads it to 64
 * and turns anything outside the alphabet transparent, so it renders rather
 * than throwing.
 */
export const Malformed: Story = {
  args: { value: '44zz44', label: 'Twelve characters' },
};

/** How the feed actually arranges them: a thumbnail beside its title. */
export const InAList: Story = {
  decorators: [],
  render: (args) => (
    <div className="flex flex-wrap gap-6">
      {[TORII, HEART, TORII, HEART, TORII, HEART].map((sprite, index) => (
        <div key={index} className="w-24">
          <SpriteView {...args} value={sprite} label={`Sprite ${index + 1}`} />
        </div>
      ))}
    </div>
  ),
};
