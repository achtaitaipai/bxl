import { useRef, useState, type ReactNode } from 'react';
import { useForm } from '@tanstack/react-form';
import {
  Button,
  DialogDescription,
  DialogShell,
  ErrorText,
  Field,
  Input,
  PIXEL_COLOR_NAMES,
  PixelEditor,
  Select,
} from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';
import { SPRITE_CATEGORIES, TITLE_MAX_LENGTH } from '@repo/contract/sprite';

import { CATEGORY_KEYS, COLOR_LABEL_KEYS } from '#/features/sprite/constants';
import { LicenseNotice } from '#/features/sprite/components/license-notice';
import { RandomTitleButton } from '#/features/sprite/components/random-title-button';
import {
  EMPTY_SPRITE,
  spriteFormInput,
  type SpriteFormState,
  type SpriteFormValues,
} from '#/features/sprite/form';
import { zodValidator } from '#/utils/form-validation';

/** One way out of the screen: what the button says, and what pressing it does. */
type SpriteStudioSubmit = {
  label: string;
  /**
   * Whether this is the gesture nothing takes back. It does not decide whether
   * the author is asked — every button here opens the same dialog, that being
   * where the title and the category are — but what the dialog says while they
   * answer: the licence they are releasing the drawing under, and a button that
   * says « for good » rather than « save ».
   */
  publishes?: boolean;
  onSubmit: (values: SpriteFormValues) => void;
};

type SpriteStudioProps = {
  /** Absent when starting from nothing; a drawing to carry on from otherwise. */
  defaultValues?: SpriteFormState;
  /** Names the screen for whoever hears it — see the heading below. */
  heading: string;
  /**
   * A few words of small capitals beside the buttons: what the sprite already
   * is, and where it already lives. Nothing on a drawing that has neither.
   */
  meta?: ReactNode;
  submit: SpriteStudioSubmit;
  /**
   * A second way to submit, beside the first — « Save » next to
   * « Publish » when creating, « Save and publish » next to
   * « Save » when editing a draft. Both send the same three values, so
   * neither can be a link out of the screen.
   */
  secondarySubmit?: SpriteStudioSubmit;
  pending: boolean;
  /** Server-side failure, reported where the gesture was made — in the dialog. */
  error: string | null;
  /** Extra controls beside the two submits — « Delete » when editing. */
  actions?: ReactNode;
  /**
   * Leaving without saving.
   *
   * A callback rather than the `<Link to="/my-sprites">` this used to be: the
   * way out is now the author's own profile, which is addressed by a handle
   * this feature is not allowed to look up — the route is, and it owns the
   * navigation for the same reason it owns every other one on this screen.
   */
  onCancel: () => void;
};

/**
 * The screen a sprite is drawn on: one artboard, given the whole page.
 *
 * The drawing is the subject here, so it gets the room and everything else gets
 * out of its way — which is now everything. The title and the category used to
 * be written at the top of the page, in the face and the small capitals the
 * fiche prints them in; they are asked for in a dialog instead, at the moment
 * one of the buttons is pressed. What they cost was three rows above the
 * artboard on every screen, and a phone is where that was paid: the artboard is
 * measured against what is left of the height, and the two fields were taking a
 * quarter of it from the one drawing they are about.
 *
 * So the page is a row of buttons and the editor under it. Nothing scrolls: the
 * artboard is measured against the space, not the other way round.
 *
 * The warning goes with them. Publishing is one-way, and this screen says so at
 * the moment it is true — in the dialog the publishing button opens, beside the
 * two fields it is asking for — rather than in a paragraph read before the
 * first pixel is drawn.
 *
 * Both screens that hold a drawing are this one. They differ by their two
 * buttons and by the line beside them, which is what the props above are: a new
 * sprite publishes or is set aside, an existing one is saved, and a draft can
 * still do both.
 *
 * Both screens hold something still open. A sprite that is out there is not, its
 * drawing being final, and it is not edited here at all — `EditSpriteDialog` is
 * the two fields it has left.
 */
export function SpriteStudio({
  defaultValues,
  heading,
  meta,
  submit,
  secondarySubmit,
  pending,
  error,
  actions,
  onCancel,
}: SpriteStudioProps) {
  const { t } = useTranslations();
  const titleRef = useRef<HTMLInputElement>(null);

  /*
   * Which button was pressed, and by being set at all, that the dialog is open.
   * One piece of state rather than an `open` beside it: there is no such thing
   * as this dialog asking on nobody's behalf, and what it says — its heading,
   * its licence, the word on its own button — is read off the gesture.
   */
  const [asking, setAsking] = useState<SpriteStudioSubmit | null>(null);

  const form = useForm({
    defaultValues: defaultValues ?? EMPTY_SPRITE,
    validators: { onSubmit: zodValidator(spriteFormInput, t) },
    onSubmit: ({ value }) => asking?.onSubmit(spriteFormInput.parse(value)),
  });

  return (
    // The landmark is the screen's, not a form's: every other route names its
    // content this way, the loading branch of the edit screen included.
    <main>
      <div
        /*
         * The screen, exactly: the header is pinned over it, and what is left is
         * what the artboard is sized against. Nothing here scrolls.
         *
         * The floor under it is for the one window that cannot keep that promise
         * — a phone held sideways leaves 340px, and an artboard given what is
         * left of that is not one anyone can aim at. Past this the page scrolls
         * instead. A height and a minimum rather than a minimum alone: the
         * editor measures its artboard in container units, which resolve against
         * nothing if this box has no definite height to give them.
         *
         * Two floors rather than one, and the lower is the phone's: held
         * upright it is never the window that cannot keep the promise, and
         * 35rem there is a floor above the screen — a page that scrolls on a
         * screen everything fits on. 26rem is the row of buttons above plus the
         * editor's own floor, which is the height at which there is still
         * something to draw on. `dvh` for the rest, so the promise is kept
         * against the window the phone actually has rather than against the one
         * it has with the URL bar out of the way.
         */
        className="flex h-[calc(100dvh-var(--app-header))] min-h-[26rem] w-full flex-col sm:min-h-[35rem]"
      >
        {/* The page has no visible heading — the one it would print is a field,
          and the field is in the dialog. So the heading is there for whoever
          hears the page rather than reads it. */}
        <h1 className="sr-only">{heading}</h1>

        {/* One row, and tight on a phone: the screen does not scroll, so every
          row taken here is a row the drawing does not get. */}
        <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 px-4 pt-2 sm:px-8 sm:pt-6">
          {/* What the sprite already is — a draft, an address — in the small
            capitals a category is set in everywhere else on the site. */}
          {meta && (
            <p className="min-w-0 font-mono text-label tracking-[0.16em] text-muted-foreground uppercase">
              {meta}
            </p>
          )}

          {/* Left to right, from the way out to the way on: the destructive
            control is as far from the primary button as the row is wide. */}
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {actions}
            {/* Quiet: leaving is not what this screen is for. */}
            <Button variant="ghost" onClick={onCancel}>
              {t('common.cancel')}
            </Button>
            {secondarySubmit && (
              <Button
                variant="outline"
                disabled={pending}
                onClick={() => setAsking(secondarySubmit)}
              >
                {secondarySubmit.label}
              </Button>
            )}
            <Button disabled={pending} onClick={() => setAsking(submit)}>
              {submit.label}
            </Button>
          </div>
        </div>

        <form.Field name="pixels">
          {(field) => (
            <PixelEditor
              layout="stage"
              // `flex-1` alone, and no `min-h-0` with it: the stage already sets
              // a floor of its own, which is both what lets this flex item shrink
              // past its content and what stops it shrinking into an artboard
              // nobody can aim at. A `min-h-0` here would be merged over that
              // floor — same Tailwind group, the caller's class winning — and the
              // guarantee would be gone without a class going missing anywhere
              // one could see it.
              className="flex-1"
              value={field.state.value}
              onValueChange={field.handleChange}
              aria-invalid={field.state.meta.errors[0] ? true : undefined}
              canvasLabel={t('sprite.form.canvas')}
              paletteLabel={t('sprite.form.palette')}
              clearLabel={t('sprite.form.clear')}
              gridLabel={t('sprite.form.grid')}
              transparentLabel={t('sprite.form.transparent')}
              toolsLabel={t('sprite.form.tools')}
              penLabel={t('sprite.form.pen')}
              fillLabel={t('sprite.form.fill')}
              moveLabel={t('sprite.form.move')}
              undoLabel={t('sprite.form.undo')}
              redoLabel={t('sprite.form.redo')}
              rotateLabel={t('sprite.form.rotate')}
              mirrorHorizontalLabel={t('sprite.form.mirrorHorizontal')}
              mirrorVerticalLabel={t('sprite.form.mirrorVertical')}
              randomLabel={t('sprite.form.random')}
              cellLabel={({ row, column, color }) =>
                t('sprite.form.cell', { row, column, color })
              }
              // The order comes from the palette itself, so the labels cannot
              // drift out of step with the swatches they name.
              colorLabels={PIXEL_COLOR_NAMES.map((name) =>
                t(COLOR_LABEL_KEYS[name]),
              )}
            />
          )}
        </form.Field>

        {/*
         * What the drawing is called and where it goes — asked at the moment
         * one of the buttons above is pressed, and over the drawing it is
         * about, which is on the page behind.
         *
         * A dialog rather than a cartel at the top of the screen, and that is
         * this screen's one real trade: the fields are two rows and a rule the
         * artboard is no longer measured against, at the price of a title an
         * author cannot re-read while drawing. It is worth it on a phone, where
         * those rows were a quarter of the height, and the fields are still
         * where the decision is made — nothing here is saved without passing
         * through them.
         *
         * Ark portals the plate, so the form below is not a form inside a form.
         */}
        <DialogShell
          open={asking !== null}
          onOpenChange={({ open }) => !open && setAsking(null)}
          title={
            asking?.publishes
              ? t('sprite.form.publishTitle')
              : t('sprite.form.saveTitle')
          }
          closeLabel={t('common.close')}
          size="md"
          height="auto"
        >
          {asking && (
            <form
              onSubmit={(event) => {
                event.preventDefault();

                // A refused title puts the caret back in it, which is the whole
                // answer to « what now » — and the one thing a message cannot
                // do. Only for the title: the category is refused on itself,
                // where it stands and in red.
                void form.handleSubmit().then(() => {
                  if (form.getFieldMeta('title')?.errors[0])
                    titleRef.current?.focus();
                });
              }}
              className="flex min-h-0 flex-1 flex-col"
              // The refusals are the app's own — worded by `@repo/i18n` and cut
              // from the very schema the procedure validates with. The
              // browser's would fire first, in its own language and its own
              // bubble, over the two fields these are about.
              noValidate
            >
              <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4">
                {/* What publishing costs, at the moment it is about to happen.
                  `DialogDescription`, so it is read out with the heading rather
                  than found later by someone tabbing through the fields. */}
                {asking.publishes && (
                  <DialogDescription asChild>
                    <LicenseNotice />
                  </DialogDescription>
                )}

                <form.Field name="title">
                  {(field) => (
                    <Field
                      label={t('sprite.form.title')}
                      required
                      error={field.state.meta.errors[0]}
                      action={
                        <RandomTitleButton
                          disabled={pending}
                          onPick={field.handleChange}
                        />
                      }
                    >
                      <Input
                        name={field.name}
                        ref={titleRef}
                        required
                        maxLength={TITLE_MAX_LENGTH}
                        value={field.state.value}
                        onBlur={field.handleBlur}
                        onChange={(event) =>
                          field.handleChange(event.target.value)
                        }
                      />
                    </Field>
                  )}
                </form.Field>

                <form.Field name="category">
                  {(field) => (
                    <Field
                      // The Ark part that wires a `<select>`, rather than the
                      // `input` this defaults to — see `Field`.
                      as="select"
                      label={t('sprite.form.category')}
                      error={field.state.meta.errors[0]}
                    >
                      <Select
                        name={field.name}
                        value={field.state.value}
                        onBlur={field.handleBlur}
                        // The options come from `SPRITE_CATEGORIES`, so the
                        // value is one.
                        onChange={(event) =>
                          field.handleChange(
                            event.target.value as SpriteFormState['category'],
                          )
                        }
                      >
                        {/* Nothing chosen, which is where the form opens and
                          what the schema refuses — see `SpriteFormState`.
                          Disabled rather than hidden: the list may not offer a
                          way back to an answer that is not one. */}
                        <option value="" disabled>
                          {t('sprite.form.category')}
                        </option>
                        {SPRITE_CATEGORIES.map((value) => (
                          <option key={value} value={value}>
                            {t(CATEGORY_KEYS[value])}
                          </option>
                        ))}
                      </Select>
                    </Field>
                  )}
                </form.Field>

                {/* Why a press did not become a sprite. Here rather than on the
                  page behind, because the dialog stays open on a refusal — the
                  values that were refused are still in it, to be fixed and sent
                  again. */}
                {error && <ErrorText>{error}</ErrorText>}
              </div>

              <div className="flex shrink-0 items-center justify-end gap-2 border-t border-foreground px-4 py-3">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setAsking(null)}
                >
                  {t('sprite.publish.confirmCancel')}
                </Button>
                {/* The word on it is the gesture's own, except where the
                  gesture is final: « Publish for good » is what the fiche's
                  own publishing button says, and the two are the same act. */}
                <Button type="submit" size="sm" disabled={pending}>
                  {pending
                    ? t('common.pending')
                    : asking.publishes
                      ? t('sprite.publish.confirmSubmit')
                      : asking.label}
                </Button>
              </div>
            </form>
          )}
        </DialogShell>
      </div>
    </main>
  );
}
