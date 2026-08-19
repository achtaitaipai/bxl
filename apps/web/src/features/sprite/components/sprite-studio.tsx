import { useId, useRef, useState, type ReactNode } from 'react';
import { useForm } from '@tanstack/react-form';
import { Button, PIXEL_COLOR_NAMES, PixelEditor, Select } from '@repo/ui';
import { useTranslations } from '@repo/i18n/react';
import { SPRITE_CATEGORIES, TITLE_MAX_LENGTH } from '@repo/contract/sprite';

import { CATEGORY_KEYS, COLOR_LABEL_KEYS } from '#/features/sprite/constants';
import { PublishConfirmDialog } from '#/features/sprite/components/publish-confirm-dialog';
import {
  EMPTY_SPRITE,
  spriteFormInput,
  type SpriteFormState,
  type SpriteFormValues,
} from '#/features/sprite/form';
import { zodValidator } from '#/utils/form-validation';

/** Which of the two submit buttons was pressed, as the browser reports it. */
const SECONDARY_SUBMIT = 'secondary';

/** One way out of the screen: what the button says, and what pressing it does. */
type SpriteStudioSubmit = {
  label: string;
  /**
   * Asks first, over the drawing about to go out. For the gesture that
   * publishes and no other — it is the only one nothing takes back, and a
   * confirmation on a save would be a toll rather than a warning.
   */
  confirm?: boolean;
  onSubmit: (values: SpriteFormValues) => void;
};

type SpriteStudioProps = {
  /** Absent when starting from nothing; a drawing to carry on from otherwise. */
  defaultValues?: SpriteFormState;
  /** Names the screen for whoever hears it — see the heading below. */
  heading: string;
  /**
   * A few words of small capitals beside the category: what the sprite already
   * is, and where it already lives. Nothing on a drawing that has neither.
   */
  meta?: ReactNode;
  submit: SpriteStudioSubmit;
  /**
   * A second way to submit, beside the first — « Save » next to
   * « Publish » when creating, « Save and publish » next to
   * « Save » when editing a draft. Both validate the same drawing, so
   * neither can be a link out of the form.
   */
  secondarySubmit?: SpriteStudioSubmit;
  pending: boolean;
  /** Server-side failure for the whole screen. */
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
 * The drawing is the subject here, so it gets the room and everything else
 * gets out of its way — the title is written where it will be read rather than
 * under a « Title » label, the category is a line of small capitals beside it,
 * and the editor's own decks float at the edges of what is left. Nothing
 * scrolls: the artboard is measured against the space, not the other way round.
 *
 * What that leaves out is the warning. Publishing is one-way, and this screen
 * says so at the moment it is true — in the confirmation the publishing button
 * opens, which reads the title and the category back over the drawing they
 * belong to — rather than in a paragraph read before the first pixel is drawn.
 *
 * Both screens that hold a drawing are this one. They differ by their two
 * buttons and by the line under the title, which is what the props above are:
 * a new sprite publishes or is set aside, an existing one is saved, and a draft
 * can still do both.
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
  // One line for every message the screen can show — see it, below the cartel.
  const messagesId = useId();
  const titleRef = useRef<HTMLInputElement>(null);

  // Which button submitted, read off the event that starts the submission and
  // consumed by the handler it starts — so there is no window in which it is
  // stale. A piece of state would rerender the screen for something no field
  // and no label reads.
  const secondary = useRef(false);
  /*
   * The submission waiting on a confirmation, and the dialog's own open state:
   * the values that passed validation, and what to do with them once the
   * author has said yes.
   *
   * Held rather than re-read on confirm — the values are the ones the button
   * was pressed on, and the artboard behind an open dialog can no longer be
   * drawn on anyway.
   */
  const [confirming, setConfirming] = useState<{
    values: SpriteFormValues;
    run: (values: SpriteFormValues) => void;
  } | null>(null);

  const form = useForm({
    defaultValues: defaultValues ?? EMPTY_SPRITE,
    validators: { onSubmit: zodValidator(spriteFormInput, t) },
    // Validation first, the question second: an author who has forgotten the
    // title is told so rather than asked to confirm publishing it.
    onSubmit: ({ value }) => {
      const values = spriteFormInput.parse(value);
      const action =
        secondary.current && secondarySubmit ? secondarySubmit : submit;

      if (action.confirm) setConfirming({ values, run: action.onSubmit });
      else action.onSubmit(values);
    },
  });

  return (
    // The landmark is the screen's, not the form's: a `<form>` is a region a
    // screen reader can be told to skip, and here it is the whole page. Every
    // other route names its content this way, the loading branch of the edit
    // screen included — so the landmark must not come and go with the query.
    <main>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          // The button that started this submission, which the browser hands over
          // rather than the form having to remember a click. `Enter` in a field
          // names the first submit button, so a keyboard submit is the primary
          // one — as it reads.
          const { submitter } = event.nativeEvent;
          secondary.current =
            submitter instanceof HTMLButtonElement &&
            submitter.value === SECONDARY_SUBMIT;

          // A refused title puts the caret back in it, which is the whole answer
          // to « what now » — and the one thing a message cannot do. Only for the
          // title: the other two controls are refused on themselves, the category
          // in red where it stands and the drawing in red around the artboard,
          // and neither has a caret to put anywhere.
          void form.handleSubmit().then(() => {
            if (form.getFieldMeta('title')?.errors[0])
              titleRef.current?.focus();
          });
        }}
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
         */
        className="flex h-[calc(100dvh-var(--app-header))] min-h-[35rem] w-full flex-col"
        noValidate
      >
        {/* The page has no visible heading — the title an author types is the
          only one it has room for, and it is a field. So the heading is there
          for whoever hears the page rather than reads it. */}
        <h1 className="sr-only">{heading}</h1>

        {/* Tight on a phone, where every row taken here is a row the drawing
          does not get: the screen does not scroll, so the cartel and the
          artboard are dividing one height between them. */}
        <div className="flex shrink-0 flex-col gap-2 px-4 pt-3 sm:flex-row sm:items-start sm:justify-between sm:gap-6 sm:px-8 sm:pt-6">
          <div className="min-w-0 flex-1">
            <form.Field name="title">
              {(field) => (
                <>
                  {/* No `<label>`: the field is the page's title, set where it
                    will be read, and a word above it would be the form coming
                    back. The name is carried for a screen reader instead. */}
                  <input
                    name={field.name}
                    aria-label={t('sprite.form.title')}
                    aria-invalid={field.state.meta.errors[0] ? true : undefined}
                    aria-errormessage={
                      field.state.meta.errors[0] ? messagesId : undefined
                    }
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.target.value)}
                    maxLength={TITLE_MAX_LENGTH}
                    placeholder={t('sprite.form.titlePlaceholder')}
                    required
                    ref={titleRef}
                    // Typed in the face the fiche will print it in, and in the
                    // same capitals — `uppercase` is a rendering, so what is
                    // stored is still what was typed. The rule under it is the
                    // whole field: an input with a border would be a form field
                    // again, and a bare line reads as a place to write.
                    //
                    // That rule is also where the field says it was refused: the
                    // one line it has, in the one colour nothing else here uses.
                    className="w-full border-0 border-b border-border bg-transparent pb-1 font-display text-3xl tracking-[0.005em] uppercase outline-none placeholder:text-border focus:border-foreground aria-invalid:border-destructive sm:text-5xl"
                  />
                </>
              )}
            </form.Field>

            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
              <form.Field name="category">
                {(field) => (
                  /*
                   * The select laid over a copy of the word it shows, and given
                   * that copy's width.
                   *
                   * A native select sizes itself to its widest option, and WebKit
                   * measures that option without the letter-spacing and the
                   * capitals this one is set in — so the box comes out narrower
                   * than the line it paints, and the chevron lands on the last
                   * letter of « Travel & places ». The span beneath is ordinary
                   * text, which every engine measures the way it draws it; its
                   * right padding is the room the chevron needs.
                   *
                   * Out of flow, so the select's own idea of its width is not in
                   * the running at all — and the box is the word it is showing
                   * rather than the longest word in the list, in every browser
                   * alike.
                   */
                  <span className="relative flex h-6 items-center">
                    <span
                      aria-hidden
                      className="invisible pr-8 font-mono text-label tracking-[0.16em] whitespace-nowrap uppercase"
                    >
                      {field.state.value
                        ? t(CATEGORY_KEYS[field.state.value])
                        : t('sprite.form.category')}
                    </span>
                    <Select
                      name={field.name}
                      aria-label={t('sprite.form.category')}
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      // The options come from `SPRITE_CATEGORIES`, so the value is one.
                      onChange={(event) =>
                        field.handleChange(
                          event.target.value as SpriteFormState['category'],
                        )
                      }
                      invalid={field.state.meta.errors[0] ? true : undefined}
                      aria-errormessage={
                        field.state.meta.errors[0] ? messagesId : undefined
                      }
                      // The cartel's own line, in the small capitals the fiche
                      // sets a category in — a select that reads as a caption
                      // until it is clicked. Refused, it says so in its own
                      // colour: the border it would normally redden is not
                      // drawn here.
                      className="absolute inset-0 h-6 w-full border-transparent bg-transparent pl-0 font-mono text-label tracking-[0.16em] text-muted-foreground uppercase hover:text-foreground data-invalid:border-transparent data-invalid:text-destructive"
                    >
                      {/* Nothing chosen, which is where the form opens and what
                        the schema refuses — see `SpriteFormState`. Disabled
                        rather than hidden: the list may not offer a way back to
                        an answer that is not one. */}
                      <option value="" disabled>
                        {t('sprite.form.category')}
                      </option>
                      {SPRITE_CATEGORIES.map((value) => (
                        <option key={value} value={value}>
                          {t(CATEGORY_KEYS[value])}
                        </option>
                      ))}
                    </Select>
                  </span>
                )}
              </form.Field>

              {/* What the sprite already is — a draft, an address — in the same
                line and the same small capitals as the category, since it is
                the same kind of thing said about the same drawing. */}
              {meta && (
                <p className="font-mono text-label tracking-[0.16em] text-muted-foreground uppercase">
                  {meta}
                </p>
              )}
            </div>

            {/*
             * Everything the screen has to say about the values on it, on one
             * line that is always there.
             *
             * Always, and one: the artboard is measured against the height this
             * cartel leaves it, so a message appearing under the title would
             * resize the drawing under it — and the two an empty screen
             * submits at once would resize it twice. The line is reserved
             * instead, and the messages share it.
             *
             * Under the artboard is not an option either: a line of red across
             * the stage would be over the very thing it is asking for.
             *
             * `role="alert"` on a node that is already in the document, so its
             * content is announced when it changes. Every control that can be
             * refused points at it through `aria-errormessage` — one line, so
             * whichever is asked reads the whole of it.
             */}
            <form.Subscribe
              selector={(state) =>
                [
                  state.fieldMeta.title?.errors[0],
                  state.fieldMeta.category?.errors[0],
                  state.fieldMeta.pixels?.errors[0],
                ]
                  .filter(Boolean)
                  .join(' · ')
              }
            >
              {(fieldMessages) => {
                const message = [fieldMessages, error]
                  .filter(Boolean)
                  .join(' · ');

                return (
                  // A fixed height rather than a minimum, and a flex box rather
                  // than a line of text: an inline-block in a line box is as tall
                  // as the box makes it, which is not the same number empty and
                  // full. The row has to be the same either way.
                  <p
                    id={messagesId}
                    role="alert"
                    className="mt-1 flex h-6 items-center"
                  >
                    {/* Printed on the colour rather than in it: the screen is
                      black on concrete, so a red block is the one thing on it
                      that cannot be taken for part of the furniture. The span
                      is what carries the ground, so an empty line paints
                      nothing at all — and the row is held open above. */}
                    {message && (
                      <span className="inline-block bg-destructive px-2 py-0.5 text-xs font-medium text-destructive-foreground">
                        {message}
                      </span>
                    )}
                  </p>
                );
              }}
            </form.Subscribe>
          </div>

          {/* Left to right, from the way out to the way on: the destructive
            control is as far from the primary button as the row is wide. */}
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {actions}
            {/* Quiet: leaving is not what this screen is for. `type="button"`
                spelled out, because this sits inside the form and a button with
                no type submits it — which is the opposite of cancelling. */}
            <Button type="button" variant="ghost" onClick={onCancel}>
              {t('common.cancel')}
            </Button>
            {secondarySubmit && (
              // `value` is what the handler above reads back off the submitter.
              // No `name` with it: this is never posted, the form being submitted
              // in JavaScript.
              <Button
                type="submit"
                value={SECONDARY_SUBMIT}
                variant="outline"
                disabled={pending}
              >
                {secondarySubmit.label}
              </Button>
            )}
            <Button type="submit" disabled={pending}>
              {pending ? t('common.pending') : submit.label}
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
              aria-errormessage={
                field.state.meta.errors[0] ? messagesId : undefined
              }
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

        {/* What publishing costs, at the moment it is about to happen and over
          the drawing it is about to happen to — the title and the category
          included, which on this screen are the two controls the backdrop has
          just covered. Not a second submit: the form has already validated and
          parsed by the time this opens, so the confirmation only has to
          decide. */}
        <PublishConfirmDialog
          sprite={confirming?.values ?? null}
          pending={pending}
          onConfirm={() => {
            confirming?.run(confirming.values);
            setConfirming(null);
          }}
          onCancel={() => setConfirming(null)}
        />
      </form>
    </main>
  );
}
