import { Outlet, createFileRoute, redirect } from '@tanstack/react-router';

import { getSession } from '#/features/auth/api/session';

// Pathless layout route: every route file under `_authenticated/` inherits this
// guard, so protected pages never render for a signed-out visitor.
export const Route = createFileRoute('/_authenticated')({
  beforeLoad: async ({ context, location }) => {
    const session = await getSession(context.queryClient);

    if (!session) {
      throw redirect({
        to: '/sign-in',
        // Sign-in sends the visitor back where they were headed.
        search: { redirect: location.href },
      });
    }

    // Available to child routes through their own `context`.
    return { session };
  },
  component: () => <Outlet />,
});
