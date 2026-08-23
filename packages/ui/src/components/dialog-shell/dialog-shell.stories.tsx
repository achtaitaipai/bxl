import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { INITIAL_VIEWPORTS } from 'storybook/viewport';

import { Button } from '#components/button';
import { DialogShell } from '#components/dialog-shell';
import { DialogTitle } from '#components/dialog';

const meta = {
  title: 'Components/DialogShell',
  component: DialogShell,
  parameters: {
    layout: 'centered',
    viewport: { options: INITIAL_VIEWPORTS },
  },
  tags: ['autodocs'],
  args: {
    open: true,
    title: 'Who liked it',
    size: 'lg',
    align: 'center',
    height: 'taller',
    header: true,
    scroll: false,
    children: <p className="p-4 text-body">The content of the dialog.</p>,
  },
  argTypes: {
    align: { control: 'inline-radio', options: ['center', 'top'] },
    size: { control: 'inline-radio', options: ['md', 'lg', 'xl'] },
    height: { control: 'inline-radio', options: ['auto', 'tall', 'taller'] },
    trigger: { table: { disable: true } },
    contentRef: { table: { disable: true } },
  },
} satisfies Meta<typeof DialogShell>;

export default meta;

type Story = StoryObj<typeof meta>;

/** Held open, so the shape can be read without a click. */
export const Default: Story = {};

/** Opened from its own trigger, which is what a caller normally does. */
export const FromATrigger: Story = {
  render: function FromATriggerStory(args) {
    const [open, setOpen] = useState(false);

    return (
      <DialogShell
        {...args}
        open={open}
        onOpenChange={(details) => setOpen(details.open)}
        trigger={<Button variant="outline">Open</Button>}
      />
    );
  },
};

/**
 * `scroll` puts the children in the one part that moves, so the title and the
 * way out stay put. The shape the fiche's two lists wear.
 */
export const Scrolling: Story = {
  args: {
    size: 'md',
    height: 'tall',
    scroll: true,
    children: (
      <ul className="flex flex-col gap-3 text-body">
        {Array.from({ length: 24 }, (_, index) => (
          <li key={index}>Reader number {index + 1}</li>
        ))}
      </ul>
    ),
  },
};

/**
 * `align="top"` for a dialog whose content grows downward — a field with
 * suggestions under it walks up the screen if the box is centred on it. On a
 * phone it is the same statement: the sheet is hung from the top edge, and
 * swiped up rather than down.
 */
export const TopAligned: Story = {
  args: { align: 'top', size: 'xl', height: 'auto', title: 'Search' },
};

/**
 * The same shell under `sm`, where it is a sheet up from the bottom edge rather
 * than a plate in the middle of the screen — Ark's drawer, so it follows the
 * thumb and can be pushed back down. `size` and `height` are dropped: it is as
 * wide as the phone, and capped at a height of its own.
 *
 * The shape is chosen when the box opens, and left alone while it is up, so a
 * rotation cannot swap the machine under a half-filled form.
 */
export const OnAPhone: Story = {
  globals: { viewport: { value: 'iphonex' } },
};

/** …and the sheet that is hung from the top edge instead. */
export const OnAPhoneFromTheTop: Story = {
  args: { align: 'top', size: 'xl', height: 'auto', title: 'Search' },
  globals: { viewport: { value: 'iphonex' } },
};

/**
 * `header={false}` for a question rather than a titled list. The caller then
 * owns the `DialogTitle` — without one somewhere the dialog has no accessible
 * name, and nothing on screen says so.
 */
export const Headerless: Story = {
  args: {
    header: false,
    inset: true,
    height: 'auto',
    children: (
      <>
        <DialogTitle className="font-display text-3xl tracking-[0.005em] text-balance uppercase">
          Publish « fluffy-aardvark » ?
        </DialogTitle>
        <p className="text-body text-muted-foreground">
          Publishing makes the drawing final.
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Button>Publish</Button>
          <Button variant="ghost">Cancel</Button>
        </div>
      </>
    ),
  },
};
