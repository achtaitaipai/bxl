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
export const fr = {
  // App shell
  'app.name': 'Baxel',
  // The browser tab. Separator and order are part of the wording: a locale is
  // free to write them differently.
  'app.documentTitle': '{{page}} · {{app}}',

  // Header
  'header.newSprite': 'Dessiner un sprite',
  'header.signIn': 'Se connecter',
  'header.signUp': 'Créer un compte',
  'header.signOut': 'Se déconnecter',
  'header.markColor': 'Changer la couleur du carré',
  'header.myProfile': 'Mon profil',

  // Shared wording, reused across screens
  'common.loading': 'Chargement…',
  'common.pending': 'Merci de patienter…',
  'common.cancel': 'Annuler',
  'common.edit': 'Modifier',
  'common.delete': 'Supprimer',
  'common.backHome': "Retour à l'accueil",

  // Form validation — what `zodErrorMap` in apps/web maps zod's issues onto
  'common.required': 'Ce champ est obligatoire.',
  'common.invalid': 'Cette valeur est invalide.',
  'common.invalidEmail': 'Cette adresse e-mail est invalide.',
  'common.minLength': 'Au moins {{count}} caractères.',
  'common.maxLength': 'Au plus {{count}} caractères.',
  'common.retry': 'Réessayer',
  'common.networkError':
    'Connexion au serveur impossible. Vérifiez votre connexion, puis réessayez.',
  'common.close': 'Fermer',
  'common.showMore': 'Voir plus',
  'common.back': 'Retour',
  'common.nameAddressable':
    'Ce nom doit contenir au moins trois lettres ou chiffres.',

  // Sign in
  'auth.signIn.title': 'Se connecter',
  'auth.signIn.description': 'Content de vous revoir.',
  'auth.signIn.submit': 'Se connecter',
  'auth.signIn.failed': 'Connexion impossible.',
  'auth.signIn.noAccount': 'Pas encore de compte ?',
  'auth.signIn.createAccount': 'En créer un',
  'auth.signIn.guest': 'Continuer en invité',
  'auth.signIn.guestFailed': 'Connexion en invité impossible.',

  // Sign up
  'auth.signUp.title': 'Créer un compte',
  'auth.signUp.description': 'Ça prend quelques secondes.',
  'auth.signUp.submit': 'Créer mon compte',
  'auth.signUp.failed': 'Création du compte impossible.',
  'auth.signUp.hasAccount': 'Déjà inscrit ?',
  'auth.signUp.signIn': 'Se connecter',
  'auth.signUp.terms':
    "En créant un compte, vous acceptez les conditions d'utilisation — dont le fait que tout sprite publié est versé dans le domaine public sous licence CC0 1.0.",
  'auth.signUp.termsLink': 'Lire les conditions',

  // Auth form fields
  'auth.field.name': 'Nom',
  'auth.field.namePlaceholder': 'Ada',
  'auth.field.email': 'Adresse e-mail',
  'auth.field.emailPlaceholder': 'vous@exemple.fr',
  'auth.field.password': 'Mot de passe',

  // Rate limiting — Better Auth answers a 429 in English, these replace it.
  // The delay comes from its `X-Retry-After`, absent when it cannot be read.
  'auth.rateLimit.retry':
    'Trop de tentatives. Réessayez dans quelques instants.',
  'auth.rateLimit.retryIn':
    'Trop de tentatives. Réessayez dans {{seconds}} secondes.',
  'auth.error.invalidCredentials': 'Adresse e-mail ou mot de passe incorrect.',
  'auth.error.emailTaken': 'Un compte existe déjà avec cette adresse e-mail.',
  'auth.guest.name': 'Invité',

  // Sprite categories — keyed by the `SPRITE_CATEGORIES` enum values
  'sprite.category.travel-places': 'Voyages & lieux',
  'sprite.category.people': 'Personnes',
  'sprite.category.food-drink': 'Nourriture & boissons',
  'sprite.category.animals-nature': 'Animaux & nature',
  'sprite.category.objects': 'Objets',
  'sprite.category.symbols': 'Symboles',
  'sprite.category.tiles': 'Tuiles',
  'sprite.category.abstract': 'Abstrait',

  // Sprite card and list
  'sprite.card.byline': 'par {{author}}',
  'sprite.card.slug': '/{{slug}}',
  'sprite.list.error': 'Impossible de charger les sprites : {{message}}',
  // The one place the app lets itself joke, at the foot of a feed the reader
  // has got to the end of — and the one place it says `tu`, deliberately: the
  // line is an aside rather than the app addressing anyone, and the rest of
  // this file stays on `vous`.
  'sprite.list.end': "C'est fini... Va toucher de l'herbe :)",
  'sprite.list.moreError': 'Impossible de charger la suite : {{message}}',

  // Sprite form
  'sprite.form.title': 'Titre',
  'sprite.form.titlePlaceholder': 'Château fort',
  // An untouched artboard, which the schema refuses. Zod has no vocabulary for
  // that rule, so the wording is reached through the `rule` marker on it — see
  // `zodErrorMap` in apps/web.
  'sprite.form.pixelsRequired': 'Dessinez au moins un pixel.',
  'sprite.form.canvas': 'Grille de dessin',
  'sprite.form.palette': 'Couleur',
  'sprite.form.clear': 'Effacer le dessin',
  'sprite.form.grid': 'Repères',
  'sprite.form.transparent': 'Transparent',
  // The editor's second bar. Every one of these names a button with no text
  // but an icon, so the wording is both its tooltip and everything a screen
  // reader gets.
  'sprite.form.tools': 'Outils',
  'sprite.form.pen': 'Crayon',
  'sprite.form.fill': 'Pot de peinture',
  'sprite.form.move': 'Déplacer le dessin',
  // Not « Annuler » on its own: that is `common.cancel`, which the edit screen
  // renders as a button of its own a few centimetres away. Two controls with
  // the same name on one page is a coin toss for anyone not looking at it.
  'sprite.form.undo': 'Annuler la dernière action',
  'sprite.form.redo': 'Rétablir',
  'sprite.form.rotate': "Pivoter d'un quart de tour",
  // Named after what moves rather than after the axis it turns about: a
  // « miroir horizontal » swaps left and right.
  'sprite.form.mirrorHorizontal': 'Miroir horizontal',
  'sprite.form.mirrorVertical': 'Miroir vertical',
  // A verb rather than « Aléatoire »: the button draws over what is there, and
  // an adjective names a setting one might turn on rather than a thing about to
  // happen to the drawing.
  'sprite.form.random': 'Dessiner au hasard',
  // One of the sixty-four cells of the artboard, as a screen reader reads it.
  'sprite.form.cell': 'Ligne {{row}}, colonne {{column}}, {{color}}',
  'sprite.form.category': 'Catégorie',
  'sprite.form.deleteConfirm': 'Confirmer la suppression',
  'sprite.form.deletePending': 'Suppression…',
  'sprite.like.add': "J'aime",
  'sprite.like.remove': "Je n'aime plus",
  'sprite.like.count': "{{count}} j'aime",
  'sprite.like.signIn': 'Connectez-vous pour aimer ce sprite',
  'sprite.like.error': 'Vote impossible : {{message}}',
  'sprite.like.see': 'Voir qui a aimé',
  'sprite.like.empty': "Personne n'a encore aimé ce sprite.",

  // The palette, index-aligned with `PIXEL_COLOR_NAMES` in @repo/ui: a swatch
  // is a button with no text, so this is all a screen reader has to go on.
  'sprite.color.black': 'Noir',
  'sprite.color.white': 'Blanc',
  'sprite.color.grey': 'Gris',
  'sprite.color.blue': 'Bleu',
  'sprite.color.red': 'Rouge',
  'sprite.color.yellow': 'Jaune',
  'sprite.color.orange': 'Orange',
  'sprite.color.green': 'Vert',
  'sprite.color.pink': 'Rose',
  'sprite.color.brown': 'Marron',

  // The page a slug leads to — one screen, and a row of five controls under the
  // drawing. Four of them are icons, so each of these is both the tooltip and
  // everything a screen reader is given.
  //
  // « Repartir de ce dessin » names the gesture rather than the record it
  // leaves: what the reader does is start from someone's drawing, and « fork »
  // is a word for the row in the database.
  'sprite.detail.duplicate': 'Repartir de ce dessin',
  'sprite.detail.download': 'Télécharger en PNG',
  'sprite.detail.downloadError': 'Téléchargement impossible.',
  'sprite.detail.listError': 'Impossible de charger la liste : {{message}}',
  'sprite.detail.downloadSize': '{{size}} px',
  'sprite.detail.downloadNative': 'Taille native',
  'sprite.detail.share': 'Partager',
  // What an author may do to their own drawing from its page, and what either
  // gesture says when the server refuses it. « Publier » is here rather than in
  // a list, because a profile's gallery carries no controls beside a tile: a
  // drawing set aside is followed to its own page like any other.
  'sprite.detail.publish': 'Publier',
  'sprite.detail.publishError': 'Publication impossible : {{message}}',
  'sprite.detail.deleteError': 'Suppression impossible : {{message}}',
  // The word on a drawing nobody but its author can reach — on its page, and
  // read out for whoever cannot see the tile it fades on the gallery.
  'sprite.status.draft': 'Brouillon',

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
    "Une fois publié, ce dessin est à tout le monde : {{license}}, libre de reprise, de modification et d'usage.",
  'sprite.license.link': 'licence CC0 1.0',

  // The confirmation the publishing button opens, on the two screens that draw
  // — « Publier » when creating, « Enregistrer et publier » on a draft — and on
  // the draft's own page. The notice above is what it reads, at the moment it
  // is true rather than over an artboard nothing has been drawn on yet.
  //
  // Named after the drawing, since an author may have several on the go, and
  // the two ways out say which gesture they are rather than « oui » and
  // « non ».
  'sprite.publish.confirmTitle': 'Publier « {{title}} » ?',
  'sprite.publish.confirmSubmit': 'Publier pour de bon',
  'sprite.publish.confirmCancel': 'Revenir au dessin',
  'sprite.publish.confirmCategory': 'Catégorie : {{category}}',
  'sprite.fork.count': 'Repris {{count}} fois',
  'sprite.fork.see': 'Voir ce qui en a été tiré',
  'sprite.fork.empty': "Personne n'est encore reparti de ce dessin.",
  // …and the same parentage read the other way, on the fiche of the fork: the
  // drawing it was started from, as the link that leads to it. « D'après », the
  // word a cartel uses for a work made after another — the byline it sits in is
  // about where this drawing comes from, and this is the rest of that sentence.
  'sprite.fork.parent': "D'après {{title}}",
  // One label and no companion: a face is changed by wearing another drawing,
  // so the sprite already worn offers nothing rather than a way back.
  'sprite.avatar.set': 'En faire mon avatar',

  // Home — the public feed
  'home.title': 'Tous les sprites',

  // The line above the grid says where the reader is before it offers to move
  // them: how many sprites there are, under which category, in which order.
  // Each of the three is a segment that opens something, so each has to read on
  // its own — there is no label beside it to lean on any more.
  //
  // Two keys for the count rather than a plural rule: this wording is a flat
  // map with no machinery behind it, and French takes the singular from zero as
  // well as from one.
  'home.count': '{{count}} sprites',
  'home.countOne': '{{count}} sprite',
  // What the category segment says when nothing narrows the feed. Longer than
  // the chip that means the same thing, on purpose: the chip stands in a row of
  // categories, where « Toutes » can only be about those, while the segment
  // stands in a sentence and has to name what it is all of.
  'home.filterAllCategories': 'Toutes catégories',
  // The accessible name of that segment, and of the group of chips it opens.
  'home.filterLabel': 'Catégorie',
  'home.filterAll': 'Toutes',
  'home.sortLabel': 'Tri',
  // Keyed by the `SPRITE_SORTS` enum values, like the categories above.
  'home.sort.likes': 'Populaires',
  'home.sort.recent': 'Récents',
  'home.sort.color': 'Par couleur',
  'home.sort.random': 'Au hasard',
  // Last in the sort menu, and only there while « au hasard » is the sort:
  // picking the option already picked fires nothing, so redrawing the shuffle
  // needs an item of its own. It says the whole gesture rather than « encore »,
  // since nothing beside it says what is being redrawn.
  'home.reshuffle': 'Retirer au hasard',
  'home.empty': "Aucun sprite dans cette catégorie pour l'instant.",

  // The search takes the line's place rather than sitting beside it, so it needs
  // a word for opening it and one for putting it away — on top of the ones the
  // field itself carries.
  'home.searchOpen': 'Rechercher un sprite',
  'home.searchClose': 'Fermer la recherche',
  'home.searchLabel': 'Recherche',
  'home.searchPlaceholder': 'Rechercher un sprite…',
  'home.searchClear': 'Effacer la recherche',
  // What the query looks like once the field is closed on it: a segment of the
  // sentence like the two below it, quoted, with the clear button beside it. The
  // guillemets are the wording's rather than the component's — another language
  // quotes differently.
  'home.searchTerm': '« {{query}} »',
  'home.searchNoSuggestion': 'Aucune suggestion',
  'home.searchEmpty': 'Aucun sprite ne correspond à « {{query}} ».',

  // How big the grid draws its sprites: four steps behind one menu, each named
  // one by one, and the menu's own label naming what the four are about. Keyed
  // by the `SPRITE_TILE_SIZES` values in apps/web — the one control of the line
  // the server knows nothing about.
  //
  // Three of them are a thumbnail at three sizes and say so; the last is a step
  // of another kind, so it is named after what it does rather than after a
  // size that no longer means anything at one drawing per row.
  'home.sizeLabel': 'Taille des vignettes',
  'home.size.small': 'Petites vignettes',
  'home.size.medium': 'Vignettes moyennes',
  'home.size.large': 'Grandes vignettes',
  'home.size.full': 'Un sprite par ligne',
  'home.searchTitle': 'Rechercher un sprite',
  'home.searchSubmit': 'Rechercher',

  // New sprite
  // Only the tab wears it: the screen is the artboard, and the title an author
  // types on it is the one heading it has room for.
  'newSprite.title': 'Dessiner un sprite',
  'newSprite.submit': 'Publier',
  'newSprite.submitDraft': 'Enregistrer',

  // Edit sprite
  'editSprite.title': 'Modifier le sprite',
  // The address itself and nothing else: it sits in the cartel line beside the
  // category, where a word introducing it would be longer than the thing it
  // introduces — and where a path reads as one. Same shape as the one a card
  // prints, deliberately.
  'editSprite.slug': '/{{slug}}',
  'editSprite.submit': 'Enregistrer',
  'editSprite.notFoundTitle': 'Sprite introuvable',
  'editSprite.notFound':
    'Ce sprite est introuvable, ou il ne vous appartient pas.',
  'editSprite.back': 'Retour à mes sprites',
  'editSprite.publish': 'Enregistrer et publier',
  // Why the dialog that opens on a published sprite holds two fields and no
  // artboard — said as the state of the drawing rather than as a refusal, since
  // nothing here was asked for and turned down.
  'editSprite.finalDrawing':
    'Le dessin ne change plus. Seuls le titre et la catégorie restent modifiables.',

  // Terms — the page the two consent notices link to.
  //
  // The whole page, wording and all, because that is where user-facing text
  // lives here and a legal clause is no exception: the rule the app enforces in
  // `@repo/api` is written down once, in the reader's language, at an address
  // that can be linked to.
  'terms.title': "Conditions d'utilisation",
  'terms.intro':
    'Baxel est une galerie de sprites de huit pixels sur huit. En créant un compte, ou en publiant un dessin sans compte, vous acceptez ce qui suit.',
  'terms.license.title': 'Les sprites publiés sont dans le domaine public',
  'terms.license.body':
    "Tout sprite publié sur Baxel est placé sous licence CC0 1.0 Universal. Vous renoncez, dans la mesure permise par la loi, à vos droits sur le dessin : n'importe qui peut le copier, le modifier et l'utiliser, y compris à des fins commerciales, sans vous demander la permission ni vous créditer.",
  'terms.license.irrevocable':
    "Cette renonciation est définitive. Supprimer un sprite le retire de la galerie, mais ne reprend pas les droits sur les copies déjà faites. Un brouillon n'est sous aucune licence tant qu'il n'est pas publié : lui seul est encore entièrement à vous.",
  'terms.license.link': 'Lire le texte de la licence CC0 1.0',
  // No example named, and none to add later: a rule that puts one symbol
  // forward ranks the rest behind it, and every reader who came to argue starts
  // from that ranking. The category is the rule.
  //
  // Both halves of a sprite are covered, because a hateful drawing fits in
  // sixty-four pixels as easily as a hateful sentence fits in a title — and the
  // title is the free text of the two.
  'terms.conduct.title': 'Rien de haineux',
  'terms.conduct.body':
    "Les symboles de haine, les insultes et tout ce qui s'en prend à des personnes pour ce qu'elles sont n'ont pas leur place ici. Cela vaut pour le dessin comme pour le titre que vous lui donnez.",
  'terms.account.title': 'Votre compte',
  'terms.account.body':
    "Votre nom d'affichage est public, votre adresse e-mail ne l'est pas. Vous pouvez aussi dessiner en invité, sans compte : les règles ci-dessus valent de la même manière pour ce que vous publiez ainsi.",
  // Last, because it is what happens when the clauses above are not kept — and
  // the account, not only the sprite: a licence cannot be taken back, so the
  // only thing left to withdraw is the drawing from the gallery and the way in.
  'terms.moderation.title': 'Retrait',
  'terms.moderation.body':
    "Un sprite qui enfreint ces règles peut être retiré de la galerie sans préavis, et le compte qui l'a publié fermé. Le retrait vaut pour l'avenir : le dessin quitte la galerie, mais la renonciation faite en le publiant reste faite.",

  // Not found — an unknown URL, or a notFound() thrown by a route
  'notFound.title': 'Page introuvable',
  'notFound.description':
    "Cette adresse ne mène nulle part. Elle a peut-être changé, ou n'a jamais existé.",

  // Unhandled error — a throw during render or in a loader
  'appError.title': 'Une erreur est survenue',
  'appError.description':
    "Quelque chose s'est mal passé. Réessayez — si ça recommence, revenez plus tard.",
  'appError.retry': 'Réessayer',

  // Server-side errors, surfaced as-is by the client
  'error.sprite.notFound': 'Ce sprite est introuvable.',
  'error.sprite.malformedCursor': 'Curseur de pagination invalide.',
  'error.sprite.duplicatePixels':
    'Ce dessin existe déjà : chaque sprite est unique.',
  'error.sprite.finalPixels':
    "Le dessin d'un sprite publié est définitif : seuls son titre et sa catégorie restent modifiables.",
  'error.internal': 'Une erreur inattendue est survenue. Réessayez plus tard.',
  'error.rateLimited':
    'Trop de requêtes. Patientez un instant avant de réessayer.',
  'error.payloadTooLarge': 'Cette requête est trop volumineuse.',
  'error.profile.notFound': 'Ce profil est introuvable.',
  'error.profile.nameTaken': 'Ce nom est déjà pris.',
  'error.profile.nameUnaddressable':
    "Ce nom ne peut pas servir d'adresse. Ajoutez des lettres ou des chiffres.",
  'error.profile.avatarNotPublished':
    "Il faut publier ce dessin avant d'en faire son avatar.",
  'profile.title': 'Profil de {{name}}',
  'profile.tabSprites': 'Sprites',
  'profile.tabLikes': "J'aime",
  // « publié » would be a claim about a list that also holds this author's
  // brouillons when they are the one reading it — and an empty gallery has
  // neither, whoever is looking.
  'profile.spritesEmpty': "Aucun sprite pour l'instant.",
  'profile.likesEmpty': "Aucun sprite aimé pour l'instant.",
  'profile.countSprites': '{{count}} sprites',
  'profile.countLikes': "{{count}} j'aime",
  'profile.edit': 'Modifier le profil',
  'profile.editTitle': 'Modifier le profil',
  'profile.editSubmit': 'Enregistrer',
  'profile.editFailed': "Le profil n'a pas pu être enregistré.",
  'profile.fieldBio': 'Description',
  'profile.fieldBioPlaceholder': 'Quelques mots sur vous.',
  'profile.fieldLinks': 'Liens',
  'profile.fieldLinkPlaceholder': 'https://exemple.fr',
  'profile.linkAdd': 'Ajouter un lien',
  'profile.linkRemove': 'Retirer ce lien',
  'profile.fieldNameHint': 'Votre adresse publique : /u/{{handle}}',
} as const;
