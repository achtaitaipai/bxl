import { expect, test } from '@playwright/test';
import { t } from '@repo/i18n';
import { openAccount } from '#sign-in';
import { ficheDialog } from '#studio';
import { openSprite } from '#feed';

// The whole lifecycle rides on one account rather than signing in again: the
// sprite it draws is the only one this account owns, so publishing, editing and
// deleting it need no fixture of their own and leave the database as it was
// found.
test('a new account can open, draft, publish, edit and delete a sprite', async ({
  page,
  browser,
}) => {
  // Unique per run: the account outlives the test, and a second run must not
  // collide with the first on the email.
  const stamp = Date.now();
  const email = `e2e-${stamp}@example.test`;
  // A short stem, because the test renames this sprite by appending to its
  // title twice over and the sum still has to fit `TITLE_MAX_LENGTH`.
  const title = `E2E ${stamp}`;

  await page.goto('/sign-in');
  // Named on `/welcome` rather than left as drawn: `randomName()` is what the
  // account is actually called, and a spec cannot predict it — so it cannot
  // know the address to assert on. Naming it here buys one, and walks the
  // screen every new account sees on the way.
  await openAccount(page, { sub: `e2e-${stamp}`, email }, 'Ada e2e');

  // `/welcome` lands on the account's own profile — an address built from the
  // handle derived from the name just given — and the header only grows its
  // account menu once there is a session. The trigger is named after the
  // reader, so asserting on it says whose session it is and not merely that
  // there is one. The name rather than the address: the header reads it off the
  // profile, which is what keeps it current across a rename.
  await expect(page).toHaveURL(/\/u\//);
  const account = page.getByRole('navigation').getByRole('button', {
    name: 'Ada e2e',
  });
  await expect(account).toBeVisible();

  // Sign-out sits behind that menu, in a portal: nothing of it is in the DOM
  // until the trigger is opened. Opened here rather than at the end, where the
  // session is still needed — the point is that the way out exists.
  await account.click();
  await expect(
    page.getByRole('menuitem', { name: t('header.signOut') }),
  ).toBeVisible();
  // And so does the way to one's own profile, which the home page's filter no
  // longer offers: this menu is the only entrance left.
  await expect(
    page.getByRole('menuitem', { name: t('header.myProfile') }),
  ).toBeVisible();
  await page.keyboard.press('Escape');

  // Out of the header rather than off the page: drawing is offered from the
  // chrome on every screen but the sign-in page, and a profile with nothing on
  // it offers it a second time in its own empty state.
  await page
    .getByRole('banner')
    .getByRole('link', { name: t('header.newSprite') })
    .click();
  await expect(page).toHaveURL(/\/sprites\/new$/);

  // The answer the whole run hangs on: everything downstream that reads the
  // category back — the dialog that publishes, and the artboard a fork of this
  // drawing opens on — is asserting the value chosen below.
  const category = t('sprite.category.objects');

  // The drawing. Nothing refuses an untouched canvas any more, but publishing
  // one claims it: `sprite_pixels_unique` would let the first run of this spec
  // through and refuse every run after it, so these two clicks are what keep the
  // suite repeatable.
  //
  // Addressed by coordinates rather than by name — a cell's accessible name
  // carries the colour it currently holds, so it changes under the click. And
  // `getByLabel` does not reach it either: the canvas is a `div` with
  // `role="grid"`, which is not a labelable control.
  await page.getByRole('radio', { name: t('sprite.color.red') }).click();
  const canvas = page.getByRole('grid', { name: t('sprite.form.canvas') });
  const row = canvas.getByRole('row').nth(3);
  await row.getByRole('gridcell').nth(2).click();
  await row.getByRole('gridcell').nth(3).click();

  // The second bar, exercised on the drawing that is about to be submitted —
  // and put back exactly as it was found, because those two red pixels are what
  // the rest of this spec identifies the sprite by, and what
  // `sprite_pixels_unique` refuses a second copy of at the very end.
  const cell = (rowIndex: number, column: number) =>
    canvas.getByRole('row').nth(rowIndex).getByRole('gridcell').nth(column);
  const named = (rowIndex: number, column: number, color: string) =>
    t('sprite.form.cell', { row: rowIndex + 1, column: column + 1, color });

  await page.getByRole('radio', { name: t('sprite.form.fill') }).click();
  // The transparent ground is a single region, so one press floods everything
  // around the two pixels above.
  await cell(0, 0).click();
  await expect(cell(7, 7)).toHaveAccessibleName(
    named(7, 7, t('sprite.color.red')),
  );

  // One press back, not one pixel: the whole fill was one gesture.
  await page.getByRole('button', { name: t('sprite.form.undo') }).click();
  await expect(cell(7, 7)).toHaveAccessibleName(
    named(7, 7, t('sprite.form.transparent')),
  );

  // A quarter turn clockwise carries the pixel at row 4, column 3 to row 3,
  // column 5 — and undo carries it back, which is what leaves the drawing the
  // one the rest of this spec submits.
  await page.getByRole('button', { name: t('sprite.form.rotate') }).click();
  await expect(cell(2, 4)).toHaveAccessibleName(
    named(2, 4, t('sprite.color.red')),
  );
  await page.getByRole('button', { name: t('sprite.form.undo') }).click();
  await expect(cell(3, 2)).toHaveAccessibleName(
    named(3, 2, t('sprite.color.red')),
  );

  // Set aside rather than published, so the whole lifecycle starts where an
  // author's does. Which of the two buttons was pressed is the whole choice —
  // there is no field to fill in for it — and the press is what asks for the
  // two that are: the studio itself is the artboard and nothing else.
  await page
    .getByRole('button', { name: t('newSprite.submitDraft'), exact: true })
    .click();

  const saveDialog = ficheDialog(page);
  await expect(saveDialog).toBeVisible();
  // It opens on an empty line, with a die beside it that draws a name — two
  // words of the Glitch list and a hyphen. Asserted as a shape and not as a
  // value, it being random by design.
  const titleField = saveDialog.getByLabel(t('sprite.form.title'));
  await expect(titleField).toHaveValue('');
  await saveDialog
    .getByRole('button', { name: t('sprite.form.titleRandom') })
    .click();
  await expect(titleField).toHaveValue(/^[a-z]+-[a-z]+$/);

  await titleField.fill(title);
  await saveDialog
    .getByLabel(t('sprite.form.category'))
    .selectOption({ label: category });
  await saveDialog
    .getByRole('button', { name: t('newSprite.submitDraft'), exact: true })
    .click();

  await expect(page).toHaveURL(/\/u\//);
  await expect(page.getByRole('heading', { name: title })).toBeVisible();

  // The cell for the sprite just drawn — in the gallery, with everything else
  // this author has drawn: a drawing set aside is one of their drawings, shown
  // faded and to them alone. The account is one run old, so it owns nothing
  // else, but scoping says what the clicks are aimed at.
  const card = (name: string) =>
    page.getByRole('article').filter({ hasText: name });

  // What the fade says for whoever cannot see it, and the one assertion an
  // opacity can be made with: the cell carries the word, out of sight.
  const draftBadge = (name: string) =>
    card(name).getByText(t('sprite.status.draft'), { exact: true });

  await expect(draftBadge(title)).toBeVisible();

  // The address the author can already follow, and nobody else can — the one
  // assertion the whole feature exists for. A fresh context rather than a
  // second account: it costs no sign-up against the run's rate-limit budget,
  // and « a visitor with no session » is exactly what it has to be.
  await openSprite(page, card(title).getByRole('link', { name: title }));
  const publicUrl = page.url();

  // The vote is not offered here, and this is the one page where that could go
  // wrong: the author is signed in, reading their own draft, and the server
  // would refuse a like on a drawing nobody can reach.
  // Named after the gesture rather than after the count: on the fiche the
  // number is the control beside this one — it opens the list of who liked —
  // and this is the heart itself, which is what would be refused.
  // Exact, because « 0 likes » — the control beside it, which opens the list of
  // who liked — contains this name.
  const likeButton = page.getByRole('button', {
    name: t('sprite.like.add'),
    exact: true,
  });
  await expect(likeButton).toBeHidden();

  const visitor = await browser.newContext();
  const visitorPage = await visitor.newPage();
  await visitorPage.goto(publicUrl);
  await expect(
    visitorPage.getByRole('heading', { level: 1, name: t('notFound.title') }),
  ).toBeVisible();

  // Still on the draft's own page, which is where an author's controls live
  // now: the gallery behind it is a wall of drawings and nothing else, so this
  // is the one screen that offers to release the drawing or to destroy it.
  // Releasing it is the one gesture that kept a button of its own; the rest are
  // behind « ⋯ » — see `SpriteMenu`.
  await expect(
    page.getByRole('button', { name: t('sprite.detail.publish') }),
  ).toBeVisible();
  await page.getByRole('button', { name: t('common.more') }).click();
  await expect(
    page.getByRole('menuitem', { name: t('common.delete') }),
  ).toBeVisible();

  // That button publishes in one press and a confirmation; the edit screen
  // takes it further, and this spec goes through the latter — the failure mode
  // worth a browser is an edit that lands published without carrying what was
  // just typed. On a draft « Edit » is an item that is a link: the drawing is
  // still open, so it leads to the studio rather than to a dialog.
  await page.getByRole('menuitem', { name: t('common.edit') }).click();
  await expect(page).toHaveURL(/\/sprites\/[^/]+\/edit$/);

  // Publishing says what it costs here too, and it says it over the two fields
  // themselves — which is the assertion this whole detour exists for: the
  // dialog opens on what the draft was saved under, and what is edited in it is
  // what the save carries.
  await page
    .getByRole('button', { name: t('editSprite.publish'), exact: true })
    .click();
  const confirmDialog = ficheDialog(page, true);
  await expect(confirmDialog).toBeVisible();

  const editedTitle = `${title} (corrected)`;
  const confirmTitle = confirmDialog.getByLabel(t('sprite.form.title'));
  await expect(confirmTitle).toHaveValue(title);
  // The category the draft was put on, read back off the option the select is
  // resting on — its value is an enum this tier cannot import, so the wording
  // is what it has.
  await expect(
    confirmDialog
      .getByLabel(t('sprite.form.category'))
      .locator('option:checked'),
  ).toHaveText(category);

  await confirmTitle.fill(editedTitle);
  await confirmDialog
    .getByRole('button', { name: t('sprite.publish.confirmSubmit') })
    .click();

  await expect(page).toHaveURL(/\/u\//);
  await expect(page.getByRole('heading', { name: editedTitle })).toBeVisible();
  // Published, so the cell has stopped saying it is not: the marker is gone,
  // and the tile carries no control either way — a gallery is a wall of
  // drawings whatever the status of the row behind one.
  await expect(draftBadge(editedTitle)).toBeHidden();
  await expect(card(editedTitle).getByRole('button')).toHaveCount(0);

  await visitorPage.reload();
  await expect(
    visitorPage.getByRole('heading', { name: editedTitle }),
  ).toBeVisible();
  await visitor.close();

  // The detour through the public page: its « start from this drawing » hands
  // the drawing to the editor through the URL, and the artboard on the other
  // side is what this spec asserts. Nothing about the session is being tested
  // here — the studio is open to anybody now, and `guest-intent.spec.ts` is
  // where that is asserted. The two red pixels above are what identifies the
  // drawing as this one and not an empty canvas.
  await openSprite(page, page.getByRole('link', { name: editedTitle }));
  // Back, now that the drawing is somewhere a reader can meet it — the same
  // locator as above, so the pair says the vote follows the status.
  await expect(likeButton).toBeVisible();

  await page.getByRole('link', { name: t('sprite.detail.duplicate') }).click();
  await expect(page).toHaveURL(/\/sprites\/new\?sprite=/);

  const copied = page.getByRole('grid', { name: t('sprite.form.canvas') });
  await expect(
    copied.getByRole('row').nth(3).getByRole('gridcell').nth(2),
  ).toHaveAccessibleName(
    t('sprite.form.cell', {
      row: 4,
      column: 3,
      color: t('sprite.color.red'),
    }),
  );
  // …and renaming it is all this would do: the drawing is the one published
  // above, which `sprite_pixels_unique` allows exactly one sprite to hold. The
  // refusal is worded rather than a driver message, which is the whole point of
  // the check that precedes the insert.
  //
  // Two presses, not one: the page's button opens the dialog and the dialog's
  // publishes. Nothing leaves the browser until the second.
  await page
    .getByRole('button', { name: t('newSprite.submit'), exact: true })
    .click();
  const copyDialog = ficheDialog(page, true);
  await expect(copyDialog).toBeVisible();

  // The title and the category came over with the drawing: a fork is a version
  // of something, so the dialog opens on what its parent said rather than on
  // nothing, and the author edits from there. The category is read off the
  // option the select rests on, its value being an enum this tier cannot
  // import.
  const copyTitle = copyDialog.getByLabel(t('sprite.form.title'));
  await expect(copyTitle).toHaveValue(editedTitle);
  await expect(
    copyDialog.getByLabel(t('sprite.form.category')).locator('option:checked'),
  ).toHaveText(category);

  await copyTitle.fill(`${title} (copie)`);
  await copyDialog
    .getByRole('button', { name: t('sprite.publish.confirmSubmit') })
    .click();
  // Refused, and said in the dialog: it stays open on a failure, the values it
  // was refused still in it to be fixed and sent again.
  await expect(copyDialog.getByRole('alert')).toHaveText(
    t('error.sprite.duplicatePixels'),
  );
  await expect(page).toHaveURL(/\/sprites\/new\?sprite=/);

  // Back to the drawing, so the way out below is reachable: the plate is modal,
  // and the page behind it takes no clicks while it is up.
  await copyDialog
    .getByRole('button', { name: t('sprite.publish.confirmCancel') })
    .click();
  await expect(copyDialog).toBeHidden();

  // A button rather than a link: leaving the studio goes to an address built
  // from the author's handle, which the form has no way to look up on its own.
  // Exact, now that it is a button: the editor's toolbar is a row of buttons
  // too, and a name matched as a substring would reach into it.
  await page
    .getByRole('button', { name: t('common.cancel'), exact: true })
    .click();
  await expect(page).toHaveURL(/\/u\//);

  // Through the fiche, which is where a published sprite's author finds every
  // gesture now — the gallery on their profile carries no controls beside a
  // tile.
  await openSprite(page, page.getByRole('link', { name: editedTitle }));
  const spriteUrl = page.url();

  // « Edit » opens a dialog here rather than leading anywhere: past publication
  // the drawing is final, so what is left to edit is two fields, and they open
  // over the sprite rather than on a screen of their own.
  await page.getByRole('button', { name: t('common.more') }).click();
  await page.getByRole('menuitem', { name: t('common.edit') }).click();
  const editDialog = page.getByRole('dialog', { name: t('editSprite.title') });
  await expect(editDialog).toBeVisible();
  await expect(
    editDialog.getByText(t('editSprite.finalDrawing')),
  ).toBeVisible();
  // Which is the assertion the line above only says: there is no artboard in
  // here at all, so there is nothing to refuse.
  await expect(
    editDialog.getByRole('grid', { name: t('sprite.form.canvas') }),
  ).toBeHidden();

  const finalTitle = `${title} (tidied)`;
  const finalCategory = t('sprite.category.symbols');
  await editDialog.getByLabel(t('sprite.form.title')).fill(finalTitle);
  await editDialog
    .getByLabel(t('sprite.form.category'))
    .selectOption({ label: finalCategory });
  await editDialog
    .getByRole('button', { name: t('editSprite.submit') })
    .click();

  // Saved, and the page under it says so — both fields, since the dialog wrote
  // both. The address is untouched: the slug was derived once, on create, and a
  // retitling does not move it.
  await expect(editDialog).toBeHidden();
  await expect(page.getByRole('heading', { name: finalTitle })).toBeVisible();
  await expect(page.getByText(finalCategory)).toBeVisible();
  await expect(page).toHaveURL(spriteUrl);

  // And deleted from the same page, which is the one place a published sprite's
  // author acts on it. Two gestures still, but the second is a dialog now: an
  // item of a menu cannot arm itself the way the button it replaces did.
  await page.getByRole('button', { name: t('common.more') }).click();
  await page.getByRole('menuitem', { name: t('common.delete') }).click();
  await page
    .getByRole('alertdialog', { name: t('sprite.detail.deleteTitle') })
    .getByRole('button', { name: t('sprite.form.deleteConfirm') })
    .click();

  await expect(page).toHaveURL(/\/u\//);
  await expect(page.getByRole('heading', { name: finalTitle })).toBeHidden();
});
