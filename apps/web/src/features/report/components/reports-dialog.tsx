import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { AvatarView, ErrorText, FlagIcon, Tooltip } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';

import { ListDialog, ListDialogMore } from '#/components/list-dialog';
import {
  useSpriteReportCountQuery,
  useSpriteReportsQuery,
  useUserReportCountQuery,
  useUserReportsQuery,
} from '#/features/report/api/get-reports';
import type { ReportTarget } from '#/features/report/components/report-dialog';
import { formatReportDate } from '#/features/report/format';
import { apiErrorMessage } from '#/utils/api-error';

/** The avatar and the name, laid out the same whether or not they are a link. */
const FACE_CLASS = 'flex min-w-0 flex-1 items-center gap-3';

type ReportsDialogProps = {
  target: ReportTarget;
};

/**
 * The number of reports, and what was said behind it.
 *
 * Rendered only for a moderator — the route decides that, being the one tier
 * allowed to read the session — and only when the number is not zero. That is
 * the one place this differs from `ForksDialog`, which shows its nought on
 * purpose: a fork count is a property of the drawing, worth stating even when it
 * is none, and this is a queue signal. A `0` beside every sprite a moderator
 * opens is a badge that means « nothing to do » on almost every page, which is
 * the definition of noise.
 *
 * The count comes from its own query rather than from the page's payload, so
 * a reader who is not a moderator is served no column about reports at all.
 */
export function ReportsDialog({ target }: ReportsDialogProps) {
  const { t } = useTranslations();
  const [open, setOpen] = useState(false);

  // Two pairs of hooks rather than one taking a target, because a hook cannot
  // be called conditionally: both are asked, and the one that is not this
  // target's is disabled — which costs nothing, `enabled: false` never leaving.
  const isSprite = target.kind === 'sprite';
  const spriteId = isSprite ? target.id : '';
  const handle = isSprite ? '' : target.handle;

  const spriteCount = useSpriteReportCountQuery(spriteId, isSprite);
  const userCount = useUserReportCountQuery(handle, !isSprite);
  const spriteReports = useSpriteReportsQuery(spriteId, isSprite && open);
  const userReports = useUserReportsQuery(handle, !isSprite && open);

  const total = (isSprite ? spriteCount.data : userCount.data)?.total ?? 0;
  const reports = isSprite ? spriteReports : userReports;
  const items = reports.data?.pages.flatMap((page) => page.items) ?? [];

  if (total === 0) return null;

  const label =
    total === 1
      ? t('report.countOne', { count: total })
      : t('report.count', { count: total });

  return (
    <ListDialog
      open={open}
      onOpenChange={setOpen}
      title={label}
      trigger={
        <Tooltip label={t('report.see')}>
          <button
            type="button"
            aria-label={label}
            // Icon *and* number in one control, where the likes and the forks
            // are two: those are a gesture beside its tally — the heart acts,
            // the number opens the list. There is nothing to do to a report
            // count, so a bare number here would be a third figure in the row
            // with nothing saying what it counts. The flag says it.
            //
            // And the one count on the page drawn in the warning colour: it is
            // the only one that is not a compliment, and a moderator opening a
            // page should find it without reading the row.
            className="flex cursor-pointer items-center gap-1.5 px-2 py-2 font-mono text-sm tabular-nums text-destructive underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            <FlagIcon className="size-4" />
            {total}
          </button>
        </Tooltip>
      }
    >
      {reports.isPending ? (
        <p className="text-sm text-muted-foreground">{t('common.loading')}</p>
      ) : /* Only when nothing is on screen does the error get to be the whole
             answer, as in `LikersDialog`: an infinite query keeps the pages it
             holds when a *next* one fails. */
      items.length === 0 ? (
        reports.isError ? (
          <ErrorText>
            {t('report.listError', {
              message: apiErrorMessage(t, reports.error),
            })}
          </ErrorText>
        ) : (
          <p className="text-sm text-muted-foreground">{t('report.empty')}</p>
        )
      ) : (
        <ul className="flex flex-col divide-y divide-border">
          {items.map((entry) => {
            const face = (
              <>
                <AvatarView
                  pixels={entry.reporter.avatar.pixels}
                  seed={entry.reporter.avatar.seed}
                  // Decoration: the name beside it is the row's own label.
                  label=""
                  className="size-8 shrink-0"
                />
                <span className="min-w-0 flex-1 truncate text-sm">
                  {entry.reporter.name}
                </span>
              </>
            );

            return (
              <li key={entry.id} className="flex flex-col gap-1.5 py-3">
                <div className="flex items-center gap-3">
                  {/* An account with no profile row has no address to point at,
                      so it renders as the same row without the link. */}
                  {entry.reporter.handle ? (
                    <Link
                      to="/u/$handle"
                      params={{ handle: entry.reporter.handle }}
                      search={{}}
                      className={`${FACE_CLASS} hover:underline`}
                    >
                      {face}
                    </Link>
                  ) : (
                    <span className={FACE_CLASS}>{face}</span>
                  )}
                  <span className="shrink-0 font-mono text-label tracking-[0.12em] text-muted-foreground uppercase">
                    {formatReportDate(entry.reportedAt)}
                  </span>
                </div>

                {/* The sentence, which is the whole reason this dialog exists —
                    the number above only says that somebody bothered.
                    `whitespace-pre-line` because the newlines are the writer's,
                    and `break-words` because nothing stops them typing one very
                    long word into a box. */}
                <p className="pl-11 text-sm whitespace-pre-line break-words text-foreground">
                  {entry.message}
                </p>
              </li>
            );
          })}
        </ul>
      )}

      <ListDialogMore
        hasMore={Boolean(reports.hasNextPage)}
        pending={reports.isFetchingNextPage}
        onMore={() => void reports.fetchNextPage()}
        error={
          // Only a failure of the *next* page: the first one's is the body's
          // above, and showing both would say it twice.
          reports.data && reports.error
            ? apiErrorMessage(t, reports.error)
            : null
        }
      />
    </ListDialog>
  );
}
