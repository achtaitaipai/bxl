import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';

import { UnderlineTab } from '#components/underline-tab';

const CATEGORIES = ['All categories', 'Characters', 'Objects', 'Symbols'];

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

/**
 * One of these on its own is a word with nothing under it — the rule only says
 * something next to the tabs that do not have it. So the default story is the
 * row: click one and the selection moves.
 *
 * The `voice` control drives the whole row.
 */
export const Default: Story = {
  render: function DefaultStory(args) {
    const [selected, setSelected] = useState(1);

    return (
      <div className="flex items-center gap-1">
        {CATEGORIES.map((label, index) => (
          <UnderlineTab
            key={label}
            voice={args.voice}
            aria-pressed={index === selected}
            current={index === selected}
            onClick={() => setSelected(index)}
          >
            {label}
          </UnderlineTab>
        ))}
      </div>
    );
  },
};

/** The two states side by side, which is the only way either is legible. */
export const States: Story = {
  render: (args) => (
    <div className="flex items-center gap-1">
      <UnderlineTab {...args} current>
        Current
      </UnderlineTab>
      <UnderlineTab {...args} current={false}>
        Not current
      </UnderlineTab>
    </div>
  ),
};

/**
 * Two registers, same behaviour: running text for a word standing in a
 * sentence, mono capitals for a section label.
 */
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
 * links carrying `aria-current`, not buttons carrying `aria-pressed`.
 */
export const AsChild: Story = {
  render: (args) => (
    <nav className="flex items-center gap-1">
      <UnderlineTab {...args} voice="mono" current asChild>
        <a href="#sprites" aria-current="page">
          Sprites
        </a>
      </UnderlineTab>
      <UnderlineTab {...args} voice="mono" asChild>
        <a href="#likes">Likes</a>
      </UnderlineTab>
    </nav>
  ),
};
