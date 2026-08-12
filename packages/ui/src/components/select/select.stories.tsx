import type { Meta, StoryObj } from '@storybook/react-vite';

import { Field } from '#components/field';
import { Select } from '#components/select';

const options = (
  <>
    <option value="travel-places">Voyages &amp; lieux</option>
    <option value="people">Personnes</option>
    <option value="animals-nature">Animaux &amp; nature</option>
    <option value="tiles">Tuiles</option>
  </>
);

const meta = {
  title: 'Components/Select',
  component: Select,
  parameters: { layout: 'centered' },
  tags: ['autodocs'],
  args: {
    size: 'md',
    disabled: false,
    invalid: false,
    children: options,
  },
  argTypes: {
    size: { control: 'inline-radio', options: ['sm', 'md', 'lg'] },
    asChild: { table: { disable: true } },
    children: { table: { disable: true } },
  },
  decorators: [
    (Story) => (
      <div className="w-80">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Select>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Sizes: Story = {
  render: (args) => (
    <div className="flex flex-col gap-3">
      <Select {...args} size="sm" />
      <Select {...args} size="md" />
      <Select {...args} size="lg" />
    </div>
  ),
};

export const Invalid: Story = {
  args: { invalid: true },
};

export const Disabled: Story = {
  args: { disabled: true },
};

/** Wrapped in a `Field` with `as="select"`. */
export const InAField: Story = {
  render: (args) => (
    <Field
      label="Catégorie"
      as="select"
      hint="Choisissez la plus proche."
      required
    >
      <Select {...args} />
    </Field>
  ),
};
