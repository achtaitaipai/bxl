import type { Meta, StoryObj } from '@storybook/react-vite';

import { ConfirmButton } from '#components/confirm-button';

const meta = {
  title: 'Components/ConfirmButton',
  component: ConfirmButton,
  parameters: { layout: 'centered' },
  tags: ['autodocs'],
  args: {
    label: 'Delete',
    confirmLabel: 'Really delete',
    pendingLabel: 'Deleting…',
    cancelLabel: 'Cancel',
    pending: false,
    variant: 'destructive',
    size: 'sm',
    onConfirm: () => {},
  },
  argTypes: {
    variant: {
      control: 'inline-radio',
      options: ['solid', 'outline', 'ghost', 'destructive'],
    },
    size: { control: 'inline-radio', options: ['sm', 'md', 'lg'] },
  },
} satisfies Meta<typeof ConfirmButton>;

export default meta;

type Story = StoryObj<typeof meta>;

/** Click once to arm it, once more to carry the act out. */
export const Default: Story = {};

/** While the act is in flight, both controls stop taking presses. */
export const Pending: Story = { args: { pending: true } };
