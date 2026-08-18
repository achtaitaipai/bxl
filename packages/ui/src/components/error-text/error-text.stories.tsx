import type { Meta, StoryObj } from '@storybook/react-vite';

import { ErrorText } from '#components/error-text';

const meta = {
  title: 'Components/ErrorText',
  component: ErrorText,
  parameters: { layout: 'centered' },
  tags: ['autodocs'],
  args: {
    children: 'Something went wrong. Try again.',
    size: 'sm',
    boxed: false,
  },
  argTypes: {
    size: { control: 'inline-radio', options: ['sm', 'xs'] },
  },
} satisfies Meta<typeof ErrorText>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Sizes: Story = {
  render: (args) => (
    <div className="flex flex-col gap-3">
      <ErrorText {...args} size="sm" />
      <ErrorText {...args} size="xs" />
    </div>
  ),
};

/**
 * The framed shape a failure gets when it owns a whole form rather than
 * annotating one control.
 */
export const Boxed: Story = {
  args: { boxed: true },
};
