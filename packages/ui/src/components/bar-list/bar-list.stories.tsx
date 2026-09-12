import type { Meta, StoryObj } from '@storybook/react-vite';

import { BarList } from '#components/bar-list';

const meta = {
  title: 'Components/BarList',
  component: BarList,
  parameters: { layout: 'padded' },
  tags: ['autodocs'],
  args: {
    className: 'max-w-sm',
    'aria-label': 'Sprites published per category',
    data: [
      { key: 'animals-nature', label: 'Animals & nature', value: 12 },
      { key: 'objects', label: 'Objects', value: 9 },
      { key: 'people', label: 'People', value: 5 },
      { key: 'food-drink', label: 'Food & drink', value: 3 },
      { key: 'tiles', label: 'Tiles', value: 1 },
      { key: 'abstract', label: 'Abstract', value: 0 },
    ],
  },
} satisfies Meta<typeof BarList>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Empty: Story = {
  args: {
    data: [
      { key: 'animals-nature', label: 'Animals & nature', value: 0 },
      { key: 'objects', label: 'Objects', value: 0 },
    ],
  },
};
