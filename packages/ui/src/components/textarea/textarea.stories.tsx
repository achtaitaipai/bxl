import type { Meta, StoryObj } from '@storybook/react-vite';

import { Field } from '#components/field';
import { Textarea } from '#components/textarea';

const meta = {
  title: 'Components/Textarea',
  component: Textarea,
  parameters: { layout: 'centered' },
  tags: ['autodocs'],
  args: {
    placeholder: 'Décrivez votre sprite…',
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
  args: { invalid: true, defaultValue: 'Trop court' },
};

export const Disabled: Story = {
  args: { disabled: true, defaultValue: 'Rédaction verrouillée.' },
};

/**
 * Wrapped in a `Field` with `as="textarea"`, so Ark wires the label and the
 * hint to the right control part.
 */
export const InAField: Story = {
  render: (args) => (
    <div className="flex flex-col gap-5">
      <Field
        label="Contenu"
        as="textarea"
        hint="Deux lignes suffisent."
        required
      >
        <Textarea {...args} />
      </Field>
      <Field
        label="Contenu"
        as="textarea"
        error="Au moins 3 caractères."
        required
      >
        <Textarea {...args} defaultValue="ok" />
      </Field>
    </div>
  ),
};
