import { useMutation, useQueryClient } from '@tanstack/react-query';

import { trpc } from '#/lib/trpc';

/**
 * « Look at this », for a drawing and for an account.
 *
 * Two hooks rather than one taking a target, mirroring the two procedures they
 * call — and `useBanSprite` / `useBanUser` next door, for the same reason: what
 * they have in common is a verb, not a shape.
 *
 * Both invalidate the whole `report` path rather than patching a count. A
 * moderator is not usually the person who just reported something, so there is
 * no number on this reader's screen to keep in step — and on the rare page where
 * there is, refetching one integer is cheaper than the machinery to move it.
 */
function useInvalidateReports() {
  const queryClient = useQueryClient();

  return () =>
    queryClient.invalidateQueries({ queryKey: trpc.report.pathKey() });
}

export function useReportSprite() {
  const invalidateReports = useInvalidateReports();

  return useMutation(
    trpc.report.sprite.mutationOptions({
      onSuccess: () => invalidateReports(),
    }),
  );
}

export function useReportUser() {
  const invalidateReports = useInvalidateReports();

  return useMutation(
    trpc.report.user.mutationOptions({ onSuccess: () => invalidateReports() }),
  );
}
