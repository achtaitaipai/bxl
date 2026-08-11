import type { Meta, StoryObj } from '@storybook/react-vite';

import { Field } from '#components/field';
import { Input } from '#components/input';

const meta = {
  title: 'Components/Input',
  component: Input,
  parameters: { layout: 'centered' },
  tags: ['autodocs'],
  args: {
    placeholder: 'you@example.com',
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
      <div className="w-80">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Input>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Sizes: Story = {
  render: (args) => (
    <div className="flex flex-col gap-3">
      <Input {...args} size="sm" placeholder="Small" />
      <Input {...args} size="md" placeholder="Medium" />
      <Input {...args} size="lg" placeholder="Large" />
    </div>
  ),
};

export const Invalid: Story = {
  args: { invalid: true, defaultValue: 'not-an-email' },
};

export const Disabled: Story = {
  args: { disabled: true, defaultValue: 'you@example.com' },
};

/**
 * Wrapped in a `Field`, which supplies the label, the hint or error text, and
 * the accessibility wiring between them.
 */
export const InAField: Story = {
  render: (args) => (
    <div className="flex flex-col gap-5">
      <Field label="Email" hint="We never share it." required>
        <Input {...args} type="email" />
      </Field>
      <Field label="Email" error="This address is already registered." required>
        <Input {...args} type="email" defaultValue="taken@example.com" />
      </Field>
    </div>
  ),
};
