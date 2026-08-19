import type { Meta, StoryObj } from '@storybook/react-vite';

import { Field } from '#components/field';
import { FormCard } from '#components/form-card';
import { Input } from '#components/input';

const meta = {
  title: 'Components/FormCard',
  component: FormCard,
  parameters: { layout: 'fullscreen' },
  tags: ['autodocs'],
  args: {
    title: 'Sign in',
    description: 'Pick up where you left off.',
    submitLabel: 'Sign in',
    pendingLabel: 'One moment…',
    pending: false,
    onSubmit: (event) => event.preventDefault(),
    footer: 'No account yet? Sign up.',
    children: (
      <>
        <Field label="Email">
          <Input type="email" name="email" autoComplete="email" />
        </Field>
        <Field label="Password">
          <Input type="password" name="password" />
        </Field>
      </>
    ),
  },
} satisfies Meta<typeof FormCard>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** In flight: the submit button says so and stops taking presses. */
export const Pending: Story = { args: { pending: true } };

/**
 * A failure that owns the whole form. It is mounted *with* its message rather
 * than living in a box that stays put — `role="alert"` only announces what
 * arrives after it.
 */
export const WithError: Story = {
  args: { error: 'Those credentials do not match an account.' },
};

/** `consent` qualifies the button above it; `secondary` is another way in. */
export const WithConsentAndSecondary: Story = {
  args: {
    consent: (
      <p className="text-center text-xs text-muted-foreground">
        By signing up you accept the terms.
      </p>
    ),
    secondary: (
      <button type="button" className="text-sm text-muted-foreground underline">
        Continue as a guest
      </button>
    ),
  },
};
