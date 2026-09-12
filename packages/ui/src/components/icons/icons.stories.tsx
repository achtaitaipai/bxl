import type { Meta, StoryObj } from '@storybook/react-vite';

import {
  BanIcon,
  BellIcon,
  ChevronDownIcon,
  CloseIcon,
  DownloadIcon,
  FlagIcon,
  GridIcon,
  HeartIcon,
  LinkIcon,
  MoreIcon,
  PencilIcon,
  PlusIcon,
  RemixIcon,
  SearchIcon,
  ShareIcon,
  SignatureIcon,
  TrashIcon,
} from '#components/icons';

/**
 * The app's own glyphs, drawn in-house rather than pulled from an icon pack —
 * chrome glyphs with square caps to match the pixel voice, quoted glyphs
 * (heart, share, remix) with the rounded caps they are known by. An icon has no
 * size of its own: the caller's `className` is where the dimension lives.
 */
const meta = {
  title: 'Components/Icons',
  component: SearchIcon,
  parameters: { layout: 'centered' },
  tags: ['autodocs'],
} satisfies Meta<typeof SearchIcon>;

export default meta;

type Story = StoryObj<typeof meta>;

const SET: { name: string; icon: React.ReactNode }[] = [
  { name: 'SearchIcon', icon: <SearchIcon className="size-5" /> },
  { name: 'CloseIcon', icon: <CloseIcon className="size-5" /> },
  { name: 'HeartIcon', icon: <HeartIcon className="size-5" /> },
  { name: 'ShareIcon', icon: <ShareIcon className="size-5" /> },
  { name: 'RemixIcon', icon: <RemixIcon className="size-5" /> },
  { name: 'BellIcon', icon: <BellIcon className="size-5" /> },
  { name: 'DownloadIcon', icon: <DownloadIcon className="size-5" /> },
  { name: 'PlusIcon', icon: <PlusIcon className="size-5" /> },
  { name: 'ChevronDownIcon', icon: <ChevronDownIcon className="size-5" /> },
  { name: 'GridIcon', icon: <GridIcon tracks={3} className="size-5" /> },
  { name: 'MoreIcon', icon: <MoreIcon className="size-5" /> },
  { name: 'LinkIcon', icon: <LinkIcon className="size-5" /> },
  { name: 'FlagIcon', icon: <FlagIcon className="size-5" /> },
  { name: 'PencilIcon', icon: <PencilIcon className="size-5" /> },
  { name: 'TrashIcon', icon: <TrashIcon className="size-5" /> },
  { name: 'BanIcon', icon: <BanIcon className="size-5" /> },
  { name: 'SignatureIcon', icon: <SignatureIcon className="size-5" /> },
];

/** The whole set, at one size, named. */
export const Default: Story = {
  render: () => (
    <div className="grid grid-cols-3 gap-4">
      {SET.map(({ name, icon }) => (
        <div
          key={name}
          className="flex flex-col items-center gap-2 border border-border p-4"
        >
          {icon}
          <span className="font-mono text-xs text-muted-foreground">
            {name}
          </span>
        </div>
      ))}
    </div>
  ),
};

/** Sized by the caller — the same glyph in the three sizes the app uses. */
export const Sizes: Story = {
  render: () => (
    <div className="flex items-center gap-4">
      <SearchIcon className="size-3" />
      <SearchIcon className="size-4" />
      <SearchIcon className="size-5" />
    </div>
  ),
};

/**
 * The two stateful glyphs, each before and after: the heart once the reader has
 * voted, the bell while something is waiting behind it.
 */
export const Stateful: Story = {
  render: () => (
    <div className="flex items-center gap-4 text-accent">
      <HeartIcon className="size-5" />
      <HeartIcon filled className="size-5" />
      <BellIcon className="size-5" />
      <BellIcon filled className="size-5" />
    </div>
  ),
};

/** One glyph at four densities — the grid-size control's four steps. */
export const Grid: Story = {
  render: () => (
    <div className="flex items-center gap-4">
      {[1, 2, 3, 4].map((tracks) => (
        <GridIcon key={tracks} tracks={tracks} className="size-4" />
      ))}
    </div>
  ),
};
