import type { Meta, StoryObj } from '@storybook/react-vite';

import { Field } from '#components/field';
import { Textarea } from '#components/textarea';

const meta = {
  title: 'Components/Textarea',
  component: Textarea,
  parameters: { layout: 'centered' },
  tags: ['autodocs'],
  args: {
    placeholder: 'Describe your sprite…',
    size: 'md',
    disabled: false,
    invalid: false,
  },
  argTypes: {
    size: { control: 'inline-radio', options: ['sm', 'md', 'lg'] },
    asChild: { table: { disable: true } },
  },
  decorators: [
    (Story) => (
      <div className="w-96">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Textarea>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Sizes: Story = {
  render: (args) => (
    <div className="flex flex-col gap-3">
      <Textarea {...args} size="sm" placeholder="Small" />
      <Textarea {...args} size="md" placeholder="Medium" />
      <Textarea {...args} size="lg" placeholder="Large" />
    </div>
  ),
};

export const Invalid: Story = {
  args: { invalid: true, defaultValue: 'Too short' },
};

export const Disabled: Story = {
  args: { disabled: true, defaultValue: 'Editing locked.' },
};

/**
 * Wrapped in a `Field` with `as="textarea"`, so Ark wires the label and the
 * hint to the right control part.
 */
export const InAField: Story = {
  render: (args) => (
    <div className="flex flex-col gap-5">
      <Field
        label="Content"
        as="textarea"
        hint="Two lines are enough."
        required
      >
        <Textarea {...args} />
      </Field>
      <Field
        label="Content"
        as="textarea"
        error="At least 3 characters."
        required
      >
        <Textarea {...args} defaultValue="ok" />
      </Field>
    </div>
  ),
};
