import type { Meta, StoryObj } from '@storybook/react-vite';

import { Badge } from '#components/badge';

const meta = {
  title: 'Components/Badge',
  component: Badge,
  parameters: { layout: 'centered' },
  tags: ['autodocs'],
  args: {
    children: 'Jeu de mots',
    variant: 'neutral',
  },
  argTypes: {
    variant: {
      control: 'inline-radio',
      options: ['neutral', 'accent', 'outline'],
    },
    asChild: { table: { disable: true } },
  },
} satisfies Meta<typeof Badge>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Variants: Story = {
  render: (args) => (
    <div className="flex items-center gap-2">
      <Badge {...args} variant="neutral">
        Neutral
      </Badge>
      <Badge {...args} variant="accent">
        Accent
      </Badge>
      <Badge {...args} variant="outline">
        Outline
      </Badge>
    </div>
  ),
};
