import type { Meta, StoryObj } from '@storybook/react-vite';

import { Button } from '#components/button';
import { MessageScreen } from '#components/message-screen';

const meta = {
  title: 'Components/MessageScreen',
  component: MessageScreen,
  parameters: { layout: 'fullscreen' },
  tags: ['autodocs'],
  args: {
    title: 'Nothing at this address',
    description: 'The page you asked for is not one of ours.',
  },
} satisfies Meta<typeof MessageScreen>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** `actions` is the way out — one, or a few side by side. */
export const WithActions: Story = {
  args: {
    actions: (
      <>
        <Button>Try again</Button>
        <Button variant="outline">Back to the home page</Button>
      </>
    ),
  },
};

/** `children` sits between the sentence and the way out. */
export const WithDetail: Story = {
  args: {
    title: 'An error occurred',
    description: 'Something went wrong. Try again.',
    actions: <Button>Try again</Button>,
    children: (
      <pre className="mt-6 overflow-x-auto rounded-field bg-muted p-3 text-left text-xs text-muted-foreground">
        TypeError: cannot read properties of undefined
      </pre>
    ),
  },
};
