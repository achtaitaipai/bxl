import { useState } from 'react';
import { useForm } from '@tanstack/react-form';
import { Button, DialogShell, ErrorText, Field, Textarea } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';
import {
  REPORT_MESSAGE_MAX_LENGTH,
  reportMessageInput,
} from '@repo/contract/report';

import {
  useReportSprite,
  useReportUser,
} from '#/features/report/api/report-target';
import { apiErrorMessage } from '#/utils/api-error';
import { zodValidator } from '#/utils/form-validation';

/**
 * What is being reported: a drawing by its id, or an account by its handle.
 *
 * A discriminated union rather than two components, because the dialog around
 * it is the same box with the same field — only the title, the schema and the
 * mutation differ, and all three follow from this one word.
 */
export type ReportTarget =
  { kind: 'sprite'; id: string } | { kind: 'user'; handle: string };

type ReportDialogProps = {
  target: ReportTarget;
  /**
   * Opens a session for a reader who has none, and answers with the reason when
   * it could not — see `LikeButton`, which takes the same prop for the same
   * reason. Reporting is the gesture that opens the session, rather than
   * something asked for in front of it.
   */
  ensureSession: () => Promise<string | null>;
  /**
   * Controlled from outside, and mandatory.
   *
   * The dialog is opened by an item of a menu, and it may not live inside that
   * menu: Ark dismisses the menu on select, and a dialog mounted in its content
   * would be torn down by the very click meant to open it. So the two are
   * siblings, and whoever holds them holds this.
   */
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/**
 * « Say what is wrong, and a moderator will read it. »
 *
 * One field, deliberately. A list of reasons to pick from would be faster to
 * fill and worth less to the person acting on it — what makes a report
 * actionable is the sentence, which is also why the contract sets a floor on its
 * length rather than accepting a bare click.
 */
export function ReportDialog({
  target,
  ensureSession,
  open,
  onOpenChange,
}: ReportDialogProps) {
  const { t } = useTranslations();

  return (
    <DialogShell
      open={open}
      onOpenChange={(details) => onOpenChange(details.open)}
      title={target.kind === 'sprite' ? t('report.sprite') : t('report.user')}
      closeLabel={t('common.close')}
      size="md"
      height="auto"
    >
      {/* Mounted only while open, so a dialog reopened after a send starts on an
          empty field rather than on the sentence already sent. */}
      {open && (
        <ReportForm
          target={target}
          ensureSession={ensureSession}
          onDone={() => onOpenChange(false)}
        />
      )}
    </DialogShell>
  );
}

function ReportForm({
  target,
  ensureSession,
  onDone,
}: {
  target: ReportTarget;
  ensureSession: () => Promise<string | null>;
  onDone: () => void;
}) {
  const { t } = useTranslations();
  const reportSprite = useReportSprite();
  const reportUser = useReportUser();
  const send = target.kind === 'sprite' ? reportSprite : reportUser;

  // The session's own failure, held here rather than in `useEnsureSession`: it
  // belongs to this press — the guest rate limiter's « try again in 43 seconds »
  // is about what the reader just did, not about a shared hook.
  const [openingSession, setOpeningSession] = useState(false);
  const [sessionFailure, setSessionFailure] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const form = useForm({
    defaultValues: { message: '' },
    // The message alone, which is all this form holds — the target comes from
    // the page. `reportMessageInput` is the very object both procedure inputs
    // extend, so the floor on the message is still the server's own and still
    // written once; validating either whole input here would fail on the key the
    // form does not have, against a field nothing is mounted at, and the form
    // would refuse to submit while showing nothing.
    validators: { onSubmit: zodValidator(reportMessageInput, t) },
    onSubmit: async ({ value }) => {
      setSessionFailure(null);
      setOpeningSession(true);
      const refused = await ensureSession();
      setOpeningSession(false);

      if (refused) {
        setSessionFailure(refused);

        return;
      }

      if (target.kind === 'sprite') {
        reportSprite.mutate(
          { id: target.id, message: value.message },
          { onSuccess: () => setSent(true) },
        );
      } else {
        reportUser.mutate(
          { handle: target.handle, message: value.message },
          { onSuccess: () => setSent(true) },
        );
      }
    },
  });

  // The whole body is replaced rather than a line added beside the field: there
  // is nothing left to do here, and leaving the form up invites a second send
  // the server would refuse anyway.
  if (sent) {
    return (
      <div className="flex flex-col gap-4 p-4">
        <p className="text-sm">{t('report.sent')}</p>
        <div className="flex justify-end">
          <Button variant="outline" size="sm" onClick={onDone}>
            {t('common.close')}
          </Button>
        </div>
      </div>
    );
  }

  const failure =
    sessionFailure ?? (send.error ? apiErrorMessage(t, send.error) : null);
  const pending = openingSession || send.isPending;

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
      className="flex min-h-0 flex-1 flex-col"
    >
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
        <p className="text-sm text-muted-foreground">
          {t('report.description')}
        </p>

        <form.Field name="message">
          {(field) => (
            <Field
              label={t('report.field')}
              as="textarea"
              required
              error={field.state.meta.errors[0]}
            >
              <Textarea
                name={field.name}
                rows={4}
                maxLength={REPORT_MESSAGE_MAX_LENGTH}
                placeholder={t('report.fieldPlaceholder')}
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
              />
            </Field>
          )}
        </form.Field>

        {/* The session's refusal and the server's, in the one place: they are
            two ways for the same press to fail, and the reader is owed one
            sentence rather than a layout that depends on which. */}
        {failure && (
          <ErrorText>{t('report.error', { message: failure })}</ErrorText>
        )}
      </div>

      <div className="flex justify-end gap-2 border-t border-foreground px-4 py-3">
        <Button variant="ghost" size="sm" type="button" onClick={onDone}>
          {t('common.cancel')}
        </Button>
        {/* Disabled while the session is being opened, as `LikeButton` is: Better
            Auth refuses a second anonymous sign-in only over a session that is
            already anonymous, so two presses from a reader with no cookie both
            succeed and the second guest inherits nothing. */}
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? t('common.pending') : t('report.submit')}
        </Button>
      </div>
    </form>
  );
}
