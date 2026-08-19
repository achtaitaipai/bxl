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

/** At rest: one quiet control. Click it to arm the act. */
export const Default: Story = {};

/**
 * Armed — the state the component exists for, reached by clicking, since it is
 * held internally and there is no prop that opens it.
 */
export const Armed: Story = {
  play: ({ canvasElement }) => {
    canvasElement.querySelector('button')?.click();
  },
};

/**
 * In flight. Both controls stop taking presses, and the destructive one says
 * what is happening — visible only once armed, which is why this story arms it
 * too.
 */
export const Pending: Story = {
  args: { pending: true },
  play: ({ canvasElement }) => {
    canvasElement.querySelector('button')?.click();
  },
};
