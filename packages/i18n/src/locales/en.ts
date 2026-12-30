/**
 * The whole wording of the app, in one flat map of dotted keys.
 *
 * Flat rather than nested: a key is a single string, so it can be grepped from
 * anywhere and passed around without walking an object. `as const` is what
 * gives `t()` its literal types — both the key union and the `{{param}}` names
 * are read straight off these values.
 *
 * Placeholders use `{{name}}`; every one of them becomes a required argument of
 * `t()` at the call site.
 */
export const en = {
  // App shell
  'app.name': 'Baxel',
  // The browser tab. Separator and order are part of the wording: a locale is
  // free to write them differently.
  'app.documentTitle': '{{page}} · {{app}}',
  // The three below are read by machines rather than drawn on a screen: they go
  // into the head of index.html at build time, and what reads them is a search
  // engine or the crawler behind a pasted link. Wording all the same — the
  // sentence a stranger meets first is wording whoever it is addressed to.
  //
  // The tagline stands in for `{{page}}` in the title above, so the document a
  // crawler is handed says what this is and not only what it is called: every
  // one of them reads the boot title, and none of them runs the router that
  // would have replaced it.
  'app.tagline': 'A gallery of 8×8 pixel drawings',
  // Under 160 characters, which is where a search result stops quoting.
  'app.description':
    'A public gallery of pixel drawings, eight by eight. Draw one in the browser, publish it under its own address, and it joins a feed anyone can browse.',
  // The preview image's alternative text, read aloud on a card in Slack or
  // Mastodon by the only readers who never see the picture.
  'app.previewAlt': "A wall of drawings made on Baxel's eight by eight canvas.",

  // Header
  'header.newSprite': 'Draw',
  'header.signIn': 'Sign in',
  'header.signUp': 'Create an account',
  'header.signOut': 'Sign out',
  'header.markColor': 'Change the colour of the square',
  'header.myProfile': 'My profile',
  'header.stats': 'Stats',
  'header.terms': 'Terms of use',

  // Shared wording, reused across screens
  'common.loading': 'Loading…',
  'common.pending': 'One moment…',
  'common.cancel': 'Cancel',
  'common.edit': 'Edit',
  'common.delete': 'Delete',
  'common.backHome': 'Back to the home page',

  // Form validation — what `zodErrorMap` in apps/web maps zod's issues onto
  'common.required': 'This field is required.',
  'common.invalid': 'This value is invalid.',
  'common.invalidEmail': 'This email address is invalid.',
  'common.minLength': 'At least {{count}} characters.',
  'common.maxLength': 'At most {{count}} characters.',
  'common.retry': 'Try again',
  'common.networkError':
    'Could not reach the server. Check your connection, then try again.',
  'common.close': 'Close',
  'common.showMore': 'Show more',
  'common.back': 'Back',
  'common.nameAddressable':
    'This name must contain at least three letters or digits.',
  'common.more': 'More',
  'common.share': 'Share',
  'common.copyLink': 'Copy link',
  'common.copied': 'Copied',
  'common.copyError': 'Could not copy the link.',

  // Sign in — one door, so signing in and opening an account are the same
  // gesture, and the screen says so by having one button rather than by having
  // a sentence about it. There is no `description` beside `title` any more: two
  // named buttons and the licence line under them left it explaining what the
  // page was already showing.
  //
  // A guest is the exception, and gets a pair of its own. Their question is not
  // « why sign in » but « do I lose what I drew », which nothing on screen
  // answers — so that one is worth a sentence. They do not lose it.
  'auth.signIn.title': 'Sign in',
  'auth.signIn.google': 'Continue with Google',
  'auth.signIn.googleFailed': 'Could not sign you in with Google.',
  'auth.signIn.guest': 'Continue as a guest',
  'auth.signIn.guestFailed': 'Could not sign you in as a guest.',
  // The fine print of the whole page rather than of one button, which is why
  // the licence comes first: a sprite is released by the gesture that publishes
  // it, and a guest publishes. Only the second clause is about accounts, and
  // subordinating the first to it — « by opening an account, you accept … —
  // including the fact that » — said the licence was a consequence of signing
  // up. It is not; it is true of both doors.
  'auth.signIn.terms':
    'Every drawing published here is released into the public domain under the CC0 1.0 licence, and opening an account means accepting the terms of use.',
  'auth.signIn.termsLink': 'Read the terms',
  // The guest door's own sentence, which the page had nowhere to say while the
  // terms sat between the two buttons. It is the fact `guest-upgrade.spec.ts`
  // proves, told before the choice rather than after it.
  'auth.signIn.guestNote':
    'Draw now and open an account later — whatever you drew comes with you.',
  'auth.signIn.upgradeTitle': 'Create an account',
  'auth.signIn.upgradeDescription':
    'Your drawings, your likes and the name you go by come with you — this session becomes the account.',
  'auth.signIn.banned': 'This account has been closed.',

  // Welcome — the first screen of a new account, and an offer rather than a
  // gate: it already has the name it was drawn, and « Skip » keeps it.
  //
  // The description names the drawing before the name, because the drawing is
  // the half of the account nobody expected and the half nothing else will ever
  // ask about: it is minted once and never redrawn. See `AVATAR_SEED_MAX` in
  // `@repo/contract/profile`.
  'welcome.title': 'Welcome',
  'welcome.description':
    'The drawing is yours and nobody else has it. The name is one we picked — keep it, or say what you would rather be called.',
  'welcome.submit': 'That is my name',
  'welcome.skip': 'Keep the one I have',

  // Auth form fields
  'auth.field.name': 'Name',
  'auth.field.namePlaceholder': 'Ada',

  // Rate limiting — Better Auth answers a 429 with wording of its own, these
  // replace it. The delay comes from its `X-Retry-After`, absent when it cannot
  // be read.
  'auth.rateLimit.retry': 'Too many attempts. Try again in a moment.',
  'auth.rateLimit.retryIn':
    'Too many attempts. Try again in {{seconds}} seconds.',
  // The adjective is drawn from `NAME_ADJECTIVES` in `@repo/auth` — it is what
  // tells two guests apart without a number, and the name is their address.
  'auth.guest.name': '{{adjective}} Guest',
  // The one thing a guest is never told anywhere else, and the fact
  // `packages/auth/README.md` states about them: the cookie in this browser is
  // the whole of their account. Worded as what is true rather than as a threat
  // — the way out is one button away, and `auth.signIn.upgradeDescription` is
  // what greets them once they take it.
  'auth.guest.notice.title': 'You are drawing as a guest',
  'auth.guest.notice.body':
    'This browser is the only thing tying you to what you have drawn. Open an account and it comes with you.',
  // What `useEnsureSession` says when it could not read the session at all,
  // which is neither « you are signed in » nor « you are not » — so it refuses
  // to act rather than opening a guest over whoever is already there. Worded as
  // the fact and not as a reassurance: the gesture did not go through, and the
  // reader is the one who decides to press again.
  //
  // Passive, and that is what it is for: this is slotted into a sentence the
  // button owns — « Could not vote: … » on the fiche — and « Could not check … »
  // there would open the same two words twice.
  'auth.session.unreadable': 'Your session could not be checked.',

  // Sprite categories — keyed by the `SPRITE_CATEGORIES` enum values
  'sprite.category.travel-places': 'Travel & places',
  'sprite.category.people': 'People',
  'sprite.category.food-drink': 'Food & drink',
  'sprite.category.animals-nature': 'Animals & nature',
  'sprite.category.objects': 'Objects',
  'sprite.category.symbols': 'Symbols',
  'sprite.category.tiles': 'Tiles',
  'sprite.category.abstract': 'Abstract',

  // Sprite card and list
  'sprite.card.byline': 'by {{author}}',
  // The byline of a drawing this gallery inherited from the version before it,
  // whose sprites were made under one shared account and carry no author. It
  // takes no `{{author}}` because there is none to name: the server sends
  // `author: null` rather than a placeholder, and this is the one sentence that
  // stands in for the name — wording, where the absence itself is data.
  'sprite.card.bylineUnknown': 'author unknown',
  'sprite.card.slug': '/{{slug}}',
  'sprite.list.error': 'Could not load the drawings: {{message}}',
  // The one place the app lets itself joke, at the foot of a feed the reader
  // has got to the end of — and the one place it drops the register the rest of
  // this file keeps.
  'sprite.list.end': 'That’s all of them… go touch some grass :)',
  'sprite.list.moreError': 'Could not load the rest: {{message}}',

  // Sprite form
  'sprite.form.title': 'Title',
  'sprite.form.canvas': 'Drawing grid',
  'sprite.form.palette': 'Colour',
  'sprite.form.clear': 'Clear the drawing',
  'sprite.form.grid': 'Guides',
  'sprite.form.transparent': 'Transparent',
  // The editor's second bar. Every one of these names a button with no text
  // but an icon, so the wording is both its tooltip and everything a screen
  // reader gets.
  'sprite.form.tools': 'Tools',
  'sprite.form.pen': 'Pencil',
  'sprite.form.fill': 'Paint bucket',
  'sprite.form.move': 'Move the drawing',
  'sprite.form.undo': 'Undo',
  'sprite.form.redo': 'Redo',
  'sprite.form.rotate': 'Rotate a quarter turn',
  // Named after what moves rather than after the axis it turns about: a
  // horizontal mirror swaps left and right.
  'sprite.form.mirrorHorizontal': 'Horizontal mirror',
  'sprite.form.mirrorVertical': 'Vertical mirror',
  // A verb rather than « Random »: the button draws over what is there, and an
  // adjective names a setting one might turn on rather than a thing about to
  // happen to the drawing.
  'sprite.form.random': 'Draw at random',
  // One of the sixty-four cells of the artboard, as a screen reader reads it.
  'sprite.form.cell': 'Row {{row}}, column {{column}}, {{color}}',
  'sprite.form.category': 'Category',
  'sprite.form.deleteConfirm': 'Confirm the deletion',
  'sprite.form.deletePending': 'Deleting…',
  'sprite.form.saveTitle': 'Name this drawing',
  'sprite.form.publishTitle': 'Publish this drawing',
  // « name » rather than « title »: the field it stands beside is labelled
  // « Title », and a button spelling the same word would be found by every
  // lookup of that field by its label — a screen reader's and a spec's alike.
  'sprite.form.titleRandom': 'Pick a name at random',
  'sprite.like.add': 'Like',
  'sprite.like.remove': 'Unlike',
  // Two keys for the count rather than a plural rule, as on the feed below:
  // this wording is a flat map with no machinery behind it.
  'sprite.like.count': '{{count}} likes',
  'sprite.like.countOne': '{{count}} like',
  'sprite.like.error': 'Could not vote: {{message}}',
  'sprite.like.see': 'See who liked it',
  'sprite.like.empty': 'Nobody has liked this drawing yet.',
  'sprite.like.liked': 'Liked',

  // The palette, index-aligned with `PIXEL_COLOR_NAMES` in @repo/ui: a swatch
  // is a button with no text, so this is all a screen reader has to go on.
  'sprite.color.black': 'Black',
  'sprite.color.white': 'White',
  'sprite.color.grey': 'Grey',
  'sprite.color.blue': 'Blue',
  'sprite.color.red': 'Red',
  'sprite.color.yellow': 'Yellow',
  'sprite.color.orange': 'Orange',
  'sprite.color.green': 'Green',
  'sprite.color.pink': 'Pink',
  'sprite.color.brown': 'Brown',

  // The page a slug leads to — one screen, and a row of five controls under the
  // drawing. Four of them are icons, so each of these is both the tooltip and
  // everything a screen reader is given.
  //
  // « Remix » names the gesture rather than the record it leaves: it is the word
  // the reader already has for making something of someone else's work, and
  // « fork » is a word for the row in the database.
  'sprite.detail.duplicate': 'Remix this drawing',
  'sprite.detail.download': 'Download as PNG',
  'sprite.detail.downloadError': 'Could not download.',
  'sprite.detail.listError': 'Could not load the list: {{message}}',
  'sprite.detail.downloadSize': '{{size}} px',
  'sprite.detail.downloadNative': 'Native size',
  'sprite.detail.share': 'Share',
  // What an author may do to their own drawing from its page, and what either
  // gesture says when the server refuses it. « Publish » is here rather than in a
  // list, because a profile's gallery carries no controls beside a tile: a
  // drawing set aside is followed to its own page like any other.
  'sprite.detail.publish': 'Publish',
  'sprite.detail.publishError': 'Could not publish: {{message}}',
  'sprite.detail.deleteError': 'Could not delete: {{message}}',
  // The question deleting asks, now that it is asked from a menu: the two
  // clicks a button could arm itself with are gone, so the dialog says what the
  // gesture costs before it names it again on its own button.
  'sprite.detail.deleteTitle': 'Delete this drawing',
  'sprite.detail.deleteWarning':
    'It goes for good, and its address stops answering. Nothing puts it back.',
  // The word on a drawing nobody but its author can reach — on its page, and
  // read out for whoever cannot see the tile it fades on the gallery.
  'sprite.status.draft': 'Draft',
  // …and the word on one nobody but a moderator can. It reads the same on a
  // drawing banned in its own right and on one whose author was closed: the
  // reader of that word is the person who did it, and the control beside it is
  // what says which of the two can be undone here.
  'sprite.status.banned': 'Banned',

  // What publishing does, said wherever a button does it: the create screen,
  // the edit screen of a draft, and the draft's own page. All three ask over
  // the drawing itself, and the link after any of them goes to the same page.
  //
  // Said as what the drawing becomes rather than as what its author gives up:
  // the facts are the same either way, but a sentence that only counts the
  // losses reads as a warning against the one button on the screen.
  //
  // `{{license}}` is where the link to the terms goes — the name of the licence
  // itself, mid-sentence, rather than an invitation trailing after the full
  // stop. The two keys are one sentence: the second has to read as its subject.
  'sprite.license.notice':
    'Once published, this drawing belongs to everyone: {{license}}, free to reuse, to modify and to build on.',
  'sprite.license.link': 'the CC0 1.0 licence',

  // The confirmation the publishing button opens, on the two screens that draw
  // — « Publish » when creating, « Save and publish » on a draft — and on the
  // draft's own page. The notice above is what it reads, at the moment it is
  // true rather than over an artboard nothing has been drawn on yet.
  //
  // Named after the drawing, since an author may have several on the go, and
  // the two ways out say which gesture they are rather than « yes » and « no ».
  'sprite.publish.confirmTitle': 'Publish “{{title}}”?',
  'sprite.publish.confirmSubmit': 'Publish for good',
  'sprite.publish.confirmCancel': 'Back to the drawing',
  'sprite.publish.confirmCategory': 'Category: {{category}}',
  'sprite.fork.count': '{{count}} remixes',
  'sprite.fork.countOne': '{{count}} remix',
  'sprite.fork.see': 'See the remixes',
  'sprite.fork.empty': 'Nobody has remixed this drawing yet.',
  // …and the same parentage read the other way, on the fiche of the fork: the
  // drawing it was remixed from, as the link that leads to it. The same word as
  // the button that made it, so the two ends of the gesture read as one — the
  // byline it sits in is about where this drawing comes from, and this is the
  // rest of that sentence.
  'sprite.fork.parent': 'Remix of {{title}}',
  // One label and no companion: a face is changed by wearing another drawing,
  // so the sprite already worn offers nothing rather than a way back.
  'sprite.avatar.set': 'Make it my avatar',
  // « This one is mine »: the drawings the gallery inherited from the version
  // before it carry no author, and this is the one way a row gains one after
  // the fact. Nobody can check the claim, which is why the question is put in
  // those words and why the answers are yes and no rather than a verb and a way
  // out — what is being asked for is not a confirmation, it is somebody's word.
  'sprite.claim.action': 'Claim this drawing',
  'sprite.claim.title': 'Promise you drew this one?',
  'sprite.claim.description':
    'It becomes yours: your name goes under it, and it is yours to edit or delete. Nothing takes that back.',
  'sprite.claim.confirm': 'Yes, I drew it',
  'sprite.claim.cancel': 'No',
  'sprite.claim.pending': 'Claiming…',
  'sprite.claim.error': 'Could not claim it: {{message}}',

  // The line under the title on a card in Slack, Discord or Mastodon, written
  // by the server rather than drawn on a screen — see apps/server/src/preview.ts.
  // A whole sentence rather than the title and `sprite.card.byline` joined with
  // a comma, because the join is wording too: the order of the two halves and
  // what sits between them are a locale's to decide. A drawing this gallery
  // inherited has no author to name, and takes `app.description` instead —
  // there is no sentence to write about nobody.
  'sprite.preview.description': '{{title}}, by {{author}}',

  // Home — the public feed
  'home.title': 'Every drawing',

  // The line above the grid says where the reader is: how many sprites there
  // are, under which search and category, in which order. The choosing is the
  // sidebar's, whose sections are headed by the labels below.
  //
  // Two keys for the count rather than a plural rule: this wording is a flat
  // map with no machinery behind it, and one is the only count that takes the
  // singular.
  'home.count': '{{count}} drawings',
  'home.countOne': '{{count}} drawing',
  // What the line and the sidebar say when no category narrows the feed —
  // naming what it is all of, since in the line nothing beside it does.
  'home.filterAllCategories': 'All categories',
  // The heading of the sidebar's categories, and the name of their group.
  'home.filterLabel': 'Category',
  'home.sortLabel': 'Sort',
  // Keyed by the `SPRITE_SEARCH_SORTS` enum values, like the categories above.
  // The first is only offered during a search.
  'home.sort.match': 'Best match',
  'home.sort.likes': 'Popular',
  'home.sort.recent': 'Recent',
  'home.sort.color': 'By colour',
  'home.sort.random': 'At random',
  // Last in the sort menu, and only there while « at random » is the sort:
  // picking the option already picked fires nothing, so redrawing the shuffle
  // needs an item of its own. It says the whole gesture rather than « again »,
  // since nothing beside it says what is being redrawn.
  'home.reshuffle': 'Shuffle again',
  'home.empty': 'No drawing in this category yet.',

  // The search is a field that is always there, so all it needs to say of itself
  // is its name, what goes in it and how to empty it. « Open » is the folded
  // sidebar's button, which unfolds onto the field.
  'home.searchOpen': 'Search for a drawing',
  'home.searchLabel': 'Search',
  'home.searchPlaceholder': 'Search for a drawing…',
  'home.searchClear': 'Clear the search',
  // The query as that button's tooltip quotes it. The quotation marks are the
  // wording's rather than the component's — another language quotes differently.
  'home.searchTerm': '“{{query}}”',
  // Two halves of one line: what was searched for in place of a misspelt query,
  // and the button that refuses the correction.
  'home.searchCorrected': 'Showing results for “{{query}}”.',
  'home.searchExact': 'Search for “{{query}}” instead',
  'home.searchEmpty': 'No drawing matches “{{query}}”.',
  // Before a few words that do find something, each of them a button: what it
  // says is what it searches for.
  'home.searchTry': 'Try',
  'home.searchIdea.cat': 'cat',
  'home.searchIdea.flag': 'flag',
  'home.searchIdea.monster': 'monster',
  'home.searchIdea.food': 'food',

  // How big the grid draws its sprites: four steps behind one menu, each named
  // one by one, and the menu's own label naming what the four are about. Keyed
  // by the `SPRITE_TILE_SIZES` values in apps/web — the one control of the line
  // the server knows nothing about.
  //
  // Three of them are a thumbnail at three sizes and say so; the last is a step
  // of another kind, so it is named after what it does rather than after a
  // size that no longer means anything at one drawing per row.
  'home.sizeLabel': 'Thumbnail size',
  'home.size.small': 'Small thumbnails',
  'home.size.medium': 'Medium thumbnails',
  'home.size.large': 'Large thumbnails',
  'home.size.full': 'One drawing per row',
  // The panel the feed is browsed from: a sidebar from `lg` up, a sheet below.
  // « Browse » rather than « Filters », because it holds the search, the sort
  // and the size as much as the category — and because the home is a place to
  // wander rather than to query. The keys keep their first name.
  'home.filtersTitle': 'Browse',
  'home.filtersOpen': 'Unfold the panel',
  'home.filtersCollapse': 'Fold the panel away',
  'home.filtersClose': 'Close the panel',
  'home.filtersReset': 'Clear the filters',
  'home.filterClear': 'Show every category',

  // New sprite
  // Only the tab wears it: the screen is the artboard, and the title an author
  // types on it is the one heading it has room for.
  'newSprite.title': 'New drawing',
  'newSprite.submit': 'Publish',
  'newSprite.submitDraft': 'Save',

  // Edit sprite
  'editSprite.title': 'Edit the drawing',
  // The address itself and nothing else: it sits in the cartel line beside the
  // category, where a word introducing it would be longer than the thing it
  // introduces — and where a path reads as one. Same shape as the one a card
  // prints, deliberately.
  'editSprite.slug': '/{{slug}}',
  'editSprite.submit': 'Save',
  'editSprite.notFoundTitle': 'Drawing not found',
  'editSprite.notFound': 'This drawing cannot be found, or it is not yours.',
  'editSprite.back': 'Back to my drawings',
  'editSprite.publish': 'Save and publish',
  // Why the dialog that opens on a published sprite holds two fields and no
  // artboard — said as the state of the drawing rather than as a refusal, since
  // nothing here was asked for and turned down.
  'editSprite.finalDrawing':
    'The drawing changes no more. Only the title and the category can still be edited.',

  // Terms — the page the two consent notices link to.
  //
  // The whole page, wording and all, because that is where user-facing text
  // lives here and a legal clause is no exception: the rule the app enforces in
  // `@repo/api` is written down once, in the reader's language, at an address
  // that can be linked to.
  'terms.title': 'Terms of use',
  'terms.intro':
    'Baxel is a gallery of drawings eight pixels by eight. By creating an account, or by publishing a drawing without one, you accept what follows.',
  'terms.license.title': 'Published drawings are in the public domain',
  'terms.license.body':
    'Every drawing published on Baxel is placed under the CC0 1.0 Universal licence. You waive, as far as the law allows, your rights over the drawing: anyone may copy it, modify it and use it, including for commercial purposes, without asking your permission or crediting you.',
  'terms.license.irrevocable':
    'This waiver is final. Deleting a drawing removes it from the gallery, but does not take back the rights over the copies already made. A draft is under no licence for as long as it is not published: it alone is still entirely yours.',
  'terms.license.link': 'Read the text of the CC0 1.0 licence',
  // No example named, and none to add later: a rule that puts one symbol
  // forward ranks the rest behind it, and every reader who came to argue starts
  // from that ranking. The category is the rule.
  //
  // Both halves of a sprite are covered, because a hateful drawing fits in
  // sixty-four pixels as easily as a hateful sentence fits in a title — and the
  // title is the free text of the two.
  'terms.conduct.title': 'Nothing hateful',
  'terms.conduct.body':
    'Hate symbols, insults and anything that goes after people for who they are have no place here. This holds for the drawing as much as for the title you give it.',
  'terms.account.title': 'Your account',
  'terms.account.body':
    'Your display name is public, your email address is not. You can also draw as a guest, without an account: the rules above hold in the same way for what you publish that way.',
  // Last, because it is what happens when the clauses above are not kept — and
  // the account, not only the sprite: a licence cannot be taken back, so the
  // only thing left to withdraw is the drawing from the gallery and the way in.
  'terms.moderation.title': 'Removal',
  'terms.moderation.body':
    'A drawing that breaks these rules may be removed from the gallery without notice, and the account that published it closed. Removal holds for the future: the drawing leaves the gallery, but the waiver made in publishing it stays made.',
  // After the clauses, because it is not one: nothing here is accepted by
  // publishing. It is on this page all the same, because this is where the
  // other licence is spelled out, and a reader told the drawings are CC0 is one
  // sentence away from asking what the code is under.
  'terms.source.title': 'The code is open',
  'terms.source.body':
    'Baxel itself is open source, under the MIT licence: the code that runs this gallery can be read, copied and reused. That licence covers the code only — the drawings are under CC0, as said above.',
  'terms.source.link': 'Read the code, or report a bug, on GitHub',

  // Not found — an unknown URL, or a notFound() thrown by a route
  'notFound.title': 'Page not found',
  'notFound.description':
    'This address leads nowhere. It may have changed, or it may never have existed.',

  // Unhandled error — a throw during render or in a loader
  'appError.title': 'An error occurred',
  'appError.description':
    'Something went wrong. Try again — if it happens again, come back later.',
  'appError.retry': 'Try again',

  // Server-side errors, surfaced as-is by the client
  'error.sprite.notFound': 'This drawing cannot be found.',
  'error.sprite.malformedCursor': 'Invalid pagination cursor.',
  'error.sprite.duplicatePixels':
    'This drawing already exists: every drawing is unique.',
  'error.sprite.finalPixels':
    'A published drawing is final: only its title and its category can still be edited.',
  'error.sprite.claimAsGuest':
    'A guest cannot claim a drawing — open an account first.',
  'error.internal': 'An unexpected error occurred. Try again later.',
  'error.rateLimited': 'Too many requests. Wait a moment before trying again.',
  'error.payloadTooLarge': 'This request is too large.',
  'error.profile.notFound': 'This profile cannot be found.',
  'error.profile.nameTaken': 'This name is already taken.',
  'error.profile.nameUnaddressable':
    'This name cannot serve as an address. Add letters or digits.',
  'error.profile.avatarNotPublished':
    'This drawing has to be published before it can become an avatar.',
  'error.notification.notFound': 'That notification is not there.',
  // The one refusal a moderator can actually meet. Everything else this
  // interface offers them has already been checked by the fact that they were
  // offered it.
  'error.moderation.moderatorAccount':
    "A moderator's account cannot be closed from here.",
  'error.report.self': 'You cannot report your own work.',
  'error.report.duplicate': 'You have already reported this.',
  'error.report.tooMany':
    'You have reported a lot of things lately. Try again in a while.',
  'error.report.malformedCursor': 'Invalid pagination cursor.',
  'profile.title': '{{name}}’s profile',
  'profile.tabSprites': 'Drawings',
  'profile.tabLikes': 'Likes',
  // « Published » would be a claim about a list that also holds this author's
  // drafts when they are the one reading it — and an empty gallery has neither,
  // whoever is looking.
  'profile.spritesEmpty': 'No drawing yet.',
  'profile.likesEmpty': 'No liked drawing yet.',
  'profile.countSprites': '{{count}} drawings',
  'profile.countSpritesOne': '{{count}} drawing',
  'profile.countLikes': '{{count}} likes',
  'profile.countLikesOne': '{{count}} like',
  'profile.edit': 'Edit the profile',
  'profile.editTitle': 'Edit the profile',
  'profile.editSubmit': 'Save',
  'profile.editFailed': 'The profile could not be saved.',
  'profile.fieldBio': 'Description',
  'profile.fieldBioPlaceholder': 'A few words about you.',
  'profile.fieldLinks': 'Links',
  'profile.fieldLinkPlaceholder': 'https://example.com',
  'profile.linkAdd': 'Add a link',
  'profile.linkRemove': 'Remove this link',
  'profile.fieldNameHint': 'Your public address: /u/{{handle}}',
  // On a page only a moderator can open — see `sprite.status.banned`.
  'profile.status.banned': 'Banned',
  'notification.title': 'Notifications',
  'notification.bell': 'Notifications',
  'notification.empty': 'Nothing yet. This is where what concerns you lands.',
  'notification.error': 'Could not load your notifications: {{message}}',
  'notification.seeAll': 'See all notifications',
  'notification.unread': 'Unread',
  'notification.like': '{{actor}} liked {{sprite}}',
  'notification.fork': '{{actor}} remixed your {{sprite}} into {{fork}}',
  'notification.badge': '{{count}} unread notifications',
  'notification.badgeOne': '{{count}} unread notification',
  'notification.report': '{{actor}} reported {{target}}',
  // Moderation. Every one of these is on a page a moderator is already reading,
  // so none of them names what it is about — « this sprite », not the title.
  //
  // Each act is named twice: once on the item of the « ⋯ » menu it is reached
  // from, and once on the button of the dialog that item opens. Both name the
  // act rather than answering « yes », the way `ConfirmDialog` asks for — the
  // second label is what a moderator who has stopped to think reads.
  //
  // The two unbans ask as well, which they did not when they were buttons: an
  // item of a menu has nowhere to say « working… » and nowhere to report a
  // refusal, and the dialog is what carries both. What is left of the old
  // asymmetry is the wording — undoing a ban is offered as putting something
  // back, not as a second ban.
  //
  // « Close this account » rather than « Ban this user »: it is what happens —
  // the drawings go, the profile goes, the door shuts — and `terms.moderation`
  // already promised it in those words.
  'moderation.banSprite': 'Ban this drawing',
  'moderation.banSpriteConfirm': 'Really ban it',
  'moderation.unbanSprite': 'Unban this drawing',
  'moderation.unbanSpriteConfirm': 'Put it back',
  'moderation.banUser': 'Close this account',
  'moderation.banUserConfirm': 'Really close it',
  'moderation.unbanUser': 'Reopen this account',
  'moderation.unbanUserConfirm': 'Open it again',
  'moderation.cancel': 'Keep it',
  'moderation.pending': 'Working…',
  'moderation.error': 'Could not do that: {{message}}',
  'report.action': 'Report',
  'report.sprite': 'Report this drawing',
  'report.user': 'Report this profile',
  'report.description':
    'Say in a few words what is wrong. A moderator will read it.',
  'report.field': 'What is wrong',
  'report.fieldPlaceholder': 'A few words about what is wrong.',
  'report.submit': 'Send the report',
  'report.sent': 'Thank you — a moderator will look at it.',
  'report.error': 'Could not send the report: {{message}}',
  'report.count': '{{count}} reports',
  'report.countOne': '{{count}} report',
  'report.see': 'See the reports',
  'report.empty': 'Nothing has been reported here.',
  'report.listError': 'Could not load the reports: {{message}}',
  'stats.title': 'Stats',
  'stats.sprites': 'Drawings published',
  'stats.likes': 'Likes',
  'stats.accounts': 'New accounts',
  'stats.visits': 'Visits',
  'stats.range': 'Last {{days}} days',
  'stats.today': '{{count}} today',
  'stats.utc': 'One bar per day, counted in UTC.',
  'stats.chart': '{{metric}}, one bar per day over the last {{days}} days',
  'stats.bar': '{{day}}: {{count}}',
  'stats.error': 'Could not load the stats: {{message}}',
  'stats.allTime': 'Since the beginning',
  'stats.totalAccounts': 'Accounts',
  'stats.authors': 'Active authors',
  'stats.conversion': '{{rate}} of new visitors',
  'stats.newVisitors': 'New',
  'stats.returningVisitors': 'Returning',
  'stats.barVisits': '{{day}}: {{count}}, {{returning}} returning',
  'stats.categories': 'By category',
  'stats.categoriesChart':
    'Drawings published per category over the last {{days}} days',
  'stats.topSprites': 'Most liked over the period',
  'stats.topSpritesEmpty': 'Nothing was liked over this period.',
  'stats.likesGained': '{{count}} likes',
  'stats.likesGainedOne': '{{count}} like',
  'stats.referrers': 'Where visitors come from',
  'stats.referrersChart': 'Arrivals per site over the last {{days}} days',
  'stats.referrersEmpty': 'Nobody arrived from another site over this period.',
  'stats.referrersOthers': 'Other sites',
} as const;
