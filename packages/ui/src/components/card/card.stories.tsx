import type { Meta, StoryObj } from '@storybook/react-vite';

import { Card } from '#components/card';

const meta = {
  title: 'Components/Card',
  component: Card,
  parameters: { layout: 'centered' },
  tags: ['autodocs'],
  args: {
    children: 'Card',
  },
  argTypes: {
    asChild: { table: { disable: true } },
  },
} satisfies Meta<typeof Card>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};
