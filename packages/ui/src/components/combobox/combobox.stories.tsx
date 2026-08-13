import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

import {
  Combobox,
  type ComboboxItem,
  type ComboboxProps,
} from '#components/combobox';

const CATEGORIES: ComboboxItem[] = [
  { value: 'travel-places', label: 'Voyages & lieux' },
  { value: 'people', label: 'Personnes' },
  { value: 'food-drink', label: 'Nourriture & boissons' },
  { value: 'animals-nature', label: 'Animaux & nature' },
  { value: 'objects', label: 'Objets' },
  { value: 'symbols', label: 'Symboles' },
  { value: 'tiles', label: 'Tuiles' },
];

const SearchIcon = () => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="square"
  >
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </svg>
);

/**
 * The component never filters — it renders the list it is handed. In the app
 * that list comes back from the server; here the narrowing happens locally, so
 * the stories behave the way the real one does. `items` is the pool it draws
 * from, which is what lets a story hand it an empty one.
 */
function Demo({ items, ...props }: ComboboxProps<ComboboxItem>) {
  const [value, setValue] = useState('');
  const query = value.trim().toLowerCase();

  return (
    <Combobox
      {...props}
      items={items.filter((item) => item.label.toLowerCase().includes(query))}
      inputValue={value}
      onInputValueChange={setValue}
    />
  );
}

const meta = {
  title: 'Components/Combobox',
  component: Combobox,
  parameters: { layout: 'centered' },
  tags: ['autodocs'],
  args: {
    items: CATEGORIES,
    label: 'Catégorie',
    placeholder: 'Rechercher une catégorie…',
    emptyMessage: 'Aucune suggestion',
    clearLabel: 'Effacer la recherche',
    icon: <SearchIcon />,
    size: 'md',
    labelHidden: false,
    disabled: false,
  },
  argTypes: {
    size: { control: 'inline-radio', options: ['sm', 'md', 'lg'] },
    items: { table: { disable: true } },
    icon: { table: { disable: true } },
    children: { table: { disable: true } },
    asChild: { table: { disable: true } },
  },
  render: (args) => <Demo {...args} />,
  decorators: [
    (Story) => (
      <div className="w-80">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Combobox<ComboboxItem>>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Sizes: Story = {
  render: (args) => (
    <div className="flex flex-col gap-4">
      <Demo {...args} size="sm" />
      <Demo {...args} size="md" />
      <Demo {...args} size="lg" />
    </div>
  ),
};

/** Named by the bar it sits in rather than by a line of its own. */
export const LabelHidden: Story = { args: { labelHidden: true } };

/** Nothing leads the input, so the text starts at the border. */
export const WithoutIcon: Story = { args: { icon: undefined } };

/** What a query nothing matches looks like. */
export const Empty: Story = { args: { items: [] } };

export const Disabled: Story = { args: { disabled: true } };

/**
 * A row is whatever `children` returns — here a swatch and a count, the way the
 * app puts a sprite's drawing next to its title.
 */
export const CustomItem: Story = {
  args: {
    children: (item) => (
      <>
        <span
          aria-hidden
          className="size-6 shrink-0 border border-border bg-muted"
        />
        <span className="min-w-0 flex-1 truncate">{item.label}</span>
        <span className="shrink-0 text-muted-foreground">7</span>
      </>
    ),
  },
};
