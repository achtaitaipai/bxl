import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';

import { DiceButton, type DiceButtonProps } from '#components/dice-button';
import { Field } from '#components/field';
import { Input } from '#components/input';

const meta = {
  title: 'Components/DiceButton',
  component: DiceButton,
  parameters: { layout: 'centered' },
  tags: ['autodocs'],
  args: {
    label: 'Pick a name at random',
    disabled: false,
    onRoll: () => {},
  },
} satisfies Meta<typeof DiceButton>;

export default meta;

type Story = StoryObj<typeof meta>;

/** Alone, at rest on its five. Press it to roll. */
export const Default: Story = {};

/**
 * Where it is meant to stand: joined to a field through `Field`'s `action`,
 * filling it in as it lands. The field opens empty.
 */
export const InAField: Story = {
  render: (args) => <Demo {...args} />,
};

const NAMES = [
  'fluffy-aardvark',
  'mire-cabin',
  'acute-silene',
  'factual-paneer',
  'glossy-kettle',
];

function Demo(args: DiceButtonProps) {
  const [value, setValue] = useState('');

  return (
    <Field
      label="Title"
      required
      className="w-80"
      action={
        <DiceButton
          {...args}
          onRoll={() =>
            setValue(NAMES[Math.floor(Math.random() * NAMES.length)] ?? '')
          }
        />
      }
    >
      <Input value={value} onChange={(event) => setValue(event.target.value)} />
    </Field>
  );
}
