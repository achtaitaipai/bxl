import type { Meta, StoryObj } from '@storybook/react-vite';

import { AvatarView } from '#components/avatar-view';

const meta = {
  title: 'Components/AvatarView',
  component: AvatarView,
  parameters: { layout: 'centered' },
  tags: ['autodocs'],
  args: {
    pixels: null,
    seed: 42,
    label: 'Avatar',
    className: 'w-16',
  },
} satisfies Meta<typeof AvatarView>;

export default meta;

type Story = StoryObj<typeof meta>;

/** No sprite picked: the drawing the seed produces, and every profile has one. */
export const Generated: Story = {};

/** Four seeds side by side — what the generator's range actually looks like. */
export const Seeds: Story = {
  render: (args) => (
    <div className="flex items-center gap-3">
      {[1, 7, 512, 90210].map((seed) => (
        <AvatarView {...args} key={seed} seed={seed} />
      ))}
    </div>
  ),
};

/** A sprite its owner picked, which is what the seed is a stand-in for. */
export const Picked: Story = {
  args: {
    pixels:
      '--0000--' +
      '-000000-' +
      '00500500' +
      '00000000' +
      '00400400' +
      '00044000' +
      '-000000-' +
      '--0000--',
  },
};

/** Beside a name, at the size a byline gives it. */
export const InAByline: Story = {
  render: (args) => (
    <p className="flex items-center gap-1.5 text-xs">
      <AvatarView {...args} label="" className="size-4" />
      by Alice Chuckle · 12 August 2026
    </p>
  ),
};
