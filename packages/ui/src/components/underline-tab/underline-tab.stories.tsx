import type { Meta, StoryObj } from '@storybook/react-vite';

import { UnderlineTab } from '#components/underline-tab';

const meta = {
  title: 'Components/UnderlineTab',
  component: UnderlineTab,
  parameters: { layout: 'centered' },
  tags: ['autodocs'],
  args: {
    children: 'Characters',
    voice: 'plain',
    current: false,
  },
  argTypes: {
    voice: { control: 'inline-radio', options: ['plain', 'mono'] },
    asChild: { table: { disable: true } },
  },
} satisfies Meta<typeof UnderlineTab>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Current: Story = { args: { current: true } };

/** A row of them, which is the only way the two states are readable. */
export const Voices: Story = {
  render: (args) => (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-1">
        <UnderlineTab {...args} voice="plain" current>
          All categories
        </UnderlineTab>
        <UnderlineTab {...args} voice="plain">
          Characters
        </UnderlineTab>
        <UnderlineTab {...args} voice="plain">
          Objects
        </UnderlineTab>
      </div>
      <div className="flex items-center gap-1">
        <UnderlineTab {...args} voice="mono" current>
          Sprites
        </UnderlineTab>
        <UnderlineTab {...args} voice="mono">
          Likes
        </UnderlineTab>
      </div>
    </div>
  ),
};

/**
 * `asChild` for the case where the setting is an address rather than a filter —
 * a link carrying `aria-current`, not a button carrying `aria-pressed`.
 */
export const AsChild: Story = {
  render: (args) => (
    <UnderlineTab {...args} voice="mono" current asChild>
      <a href="#sprites" aria-current="page">
        Sprites
      </a>
    </UnderlineTab>
  ),
};
