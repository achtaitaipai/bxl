import type { Meta, StoryObj } from '@storybook/react-vite';

import { ConfirmDialog } from '#components/confirm-dialog';

const meta = {
  title: 'Components/ConfirmDialog',
  component: ConfirmDialog,
  parameters: { layout: 'centered' },
  tags: ['autodocs'],
  args: {
    open: true,
    title: 'Delete this drawing',
    confirmLabel: 'Confirm the deletion',
    pendingLabel: 'Deleting…',
    cancelLabel: 'Cancel',
    pending: false,
    variant: 'destructive',
    onOpenChange: () => {},
    onConfirm: () => {},
  },
  argTypes: {
    variant: {
      control: 'inline-radio',
      options: ['solid', 'outline', 'ghost', 'destructive'],
    },
  },
} satisfies Meta<typeof ConfirmDialog>;

export default meta;

type Story = StoryObj<typeof meta>;

/** The bare question: a title and its two answers. */
export const Default: Story = {};

/** With what the act costs said under it, for one nothing takes back. */
export const WithADescription: Story = {
  args: {
    description:
      'The drawing goes for good, and its address stops answering. Nothing puts it back.',
  },
};

/** In flight: both controls stop taking presses and the act says so. */
export const Pending: Story = {
  args: { pending: true },
};

/**
 * Refused. The dialog stays open with the question on it, so the gesture can be
 * tried again where it was asked for.
 */
export const Failed: Story = {
  args: { error: 'Could not delete: the server refused.' },
};
