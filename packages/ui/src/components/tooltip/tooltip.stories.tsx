import type { Meta, StoryObj } from '@storybook/react-vite';

import { Button } from '#components/button';
import { HeartIcon } from '#components/icons';
import { Tooltip } from '#components/tooltip';

const meta = {
  title: 'Components/Tooltip',
  component: Tooltip,
  parameters: { layout: 'centered' },
  tags: ['autodocs'],
  args: {
    label: 'Add to your likes',
    children: (
      <Button variant="ghost" aria-label="Add to your likes">
        <HeartIcon className="size-5" />
      </Button>
    ),
  },
} satisfies Meta<typeof Tooltip>;

export default meta;

type Story = StoryObj<typeof meta>;

/**
 * Hover or focus the control. Note the `aria-label` on the button: the tooltip
 * is the description, never the name.
 */
export const Default: Story = {};

/** `mono` for a label set in the capitals the app names things in. */
export const Mono: Story = { args: { mono: true, label: 'Download ×16' } };

/** It shows for the keyboard too, which the native `title` never did. */
export const OnAWordControl: Story = {
  args: {
    label: 'Sign in to like this drawing',
    children: <Button variant="outline">Sign in</Button>,
  },
};
