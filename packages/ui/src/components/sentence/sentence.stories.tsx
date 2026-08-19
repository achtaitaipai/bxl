import type { Meta, StoryObj } from '@storybook/react-vite';

import {
  SentenceDot,
  SentenceText,
  SentenceTrigger,
} from '#components/sentence';

const meta = {
  title: 'Components/Sentence',
  component: SentenceTrigger,
  parameters: { layout: 'centered' },
  tags: ['autodocs'],
  args: {
    children: 'Recent',
    caret: true,
  },
  argTypes: {
    label: { control: 'text' },
  },
} satisfies Meta<typeof SentenceTrigger>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/**
 * What the parts are for: a line that reports where the reader is, in which
 * three of the words open something.
 */
export const Line: Story = {
  render: () => (
    <p className="flex items-center">
      <SentenceText>248 sprites</SentenceText>
      <SentenceDot />
      <SentenceTrigger label="Category">All categories</SentenceTrigger>
      <SentenceDot />
      <SentenceTrigger label="Sort">Recent</SentenceTrigger>
    </p>
  ),
};

/**
 * `caret` off for a word that only reopens what it already says — a caret there
 * would promise a list that never comes.
 */
export const WithoutCaret: Story = {
  args: { children: '« aardvark »', caret: false },
};

/**
 * `label` is read out *before* the visible word rather than instead of it, so
 * the field and its setting are announced together.
 */
export const Labelled: Story = {
  args: { label: 'Sort' },
};

/**
 * The open state comes from whatever wears the trigger — Ark writes
 * `data-state="open"` on it, which firms the rule up and turns the caret.
 */
export const Open: Story = {
  render: (args) => <SentenceTrigger {...args} data-state="open" />,
};
