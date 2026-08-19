import type { Meta, StoryObj } from '@storybook/react-vite';

import { Button } from '#components/button';
import { DownloadIcon, HeartIcon } from '#components/icons';
import { Tooltip } from '#components/tooltip';

const meta = {
  title: 'Components/Tooltip',
  component: Tooltip,
  parameters: { layout: 'centered' },
  tags: ['autodocs'],
  args: {
    label: 'Add to your likes',
    mono: false,
    children: (
      <Button variant="ghost" aria-label="Add to your likes">
        <HeartIcon className="size-5" />
      </Button>
    ),
  },
  argTypes: {
    children: { table: { disable: true } },
    open: { table: { disable: true } },
    onOpenChange: { table: { disable: true } },
  },
} satisfies Meta<typeof Tooltip>;

export default meta;

type Story = StoryObj<typeof meta>;

/**
 * Held open, so the plate can be read without hovering. Note the `aria-label`
 * on the button underneath: the tooltip is the control's *description*, never
 * its name.
 */
export const Default: Story = {
  args: { defaultOpen: true },
};

/** As it actually behaves: hover the control, or tab to it. */
export const OnHover: Story = {
  render: (args) => (
    <div className="flex flex-col items-center gap-3">
      <Tooltip {...args} />
      <p className="text-label text-muted-foreground">
        Hover the heart, or press Tab to focus it.
      </p>
    </div>
  ),
};

/** `mono` for a label set in the capitals the app names things in. */
export const Mono: Story = {
  args: {
    mono: true,
    label: 'Download ×16',
    defaultOpen: true,
    children: (
      <Button variant="ghost" aria-label="Download">
        <DownloadIcon className="size-5" />
      </Button>
    ),
  },
};

/** A control that already has a name still gets its words spelt out. */
export const OnAWordControl: Story = {
  args: {
    label: 'Sign in to like this drawing',
    defaultOpen: true,
    children: <Button variant="outline">Sign in</Button>,
  },
};
