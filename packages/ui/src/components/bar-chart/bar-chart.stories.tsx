import type { Meta, StoryObj } from '@storybook/react-vite';

import { BarChart, type BarChartDatum } from '#components/bar-chart';

/** A made-up month: a weekly swell, and a quiet day now and then. */
function month(length: number): BarChartDatum[] {
  return Array.from({ length }, (_, day) => {
    const value = Math.round(6 + 5 * Math.sin(day / 1.1) + (day % 5));
    const quiet = day % 9 === 4;

    return {
      key: String(day),
      value: quiet ? 0 : value,
      label: `Day ${day + 1}: ${quiet ? 0 : value}`,
    };
  });
}

const meta = {
  title: 'Components/BarChart',
  component: BarChart,
  parameters: { layout: 'padded' },
  tags: ['autodocs'],
  args: {
    data: month(30),
    label: 'Sprites published, one bar per day over the last 30 days',
    axis: ['Day 1', 'Day 30'],
    className: 'max-w-sm',
  },
} satisfies Meta<typeof BarChart>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Week: Story = {
  args: { data: month(7), axis: ['Day 1', 'Day 7'] },
};

export const Quarter: Story = {
  args: { data: month(90), axis: ['Day 1', 'Day 90'] },
};

export const Split: Story = {
  args: {
    label: 'Visitors, one bar per day over the last 30 days',
    legend: ['New', 'Returning'],
    data: month(30).map((datum) => ({
      ...datum,
      share: Math.floor(datum.value / 3),
    })),
  },
};

export const Empty: Story = {
  args: { data: month(30).map((datum) => ({ ...datum, value: 0 })) },
};
