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
  'header.myJokes': 'Mes blagues',
  'header.newJoke': 'Ajouter une blague',
  'header.signIn': 'Se connecter',
  'header.signUp': 'Créer un compte',
  'header.signOut': 'Se déconnecter',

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

  // Joke categories — keyed by the `JOKE_CATEGORIES` enum values
  'joke.category.dad-joke': 'Blague de papa',
  'joke.category.carambar': 'Carambar',
  'joke.category.humour-noir': 'Humour noir',
  'joke.category.jeu-de-mots': 'Jeu de mots',
  'joke.category.absurde': 'Absurde',
  'joke.category.autre': 'Autre',

  // Joke card and list
  'joke.card.byline': 'par {{author}} · {{date}}',
  'joke.list.error': 'Impossible de charger les blagues : {{message}}',
  'joke.list.end': 'Vous avez tout lu. Bravo.',
  'joke.list.moreError': 'Impossible de charger la suite : {{message}}',

  // Joke form
  'joke.form.title': 'Titre',
  'joke.form.titlePlaceholder': 'Le pull pressé',
  'joke.form.content': 'La blague',
  'joke.form.contentHint': 'Chute comprise, sinon ça ne compte pas.',
  'joke.form.contentPlaceholder':
    'Comment appelle-t-on un pull qui a raté son train ?…',
  'joke.form.category': 'Catégorie',
  'joke.form.deleteConfirm': 'Confirmer la suppression',
  'joke.form.deletePending': 'Suppression…',
  'joke.like.add': "J'aime",
  'joke.like.remove': "Je n'aime plus",
  'joke.like.count': "{{count}} j'aime",
  'joke.like.signIn': 'Connectez-vous pour aimer cette blague',
  'joke.like.error': 'Vote impossible : {{message}}',

  // Home — the public feed
  'home.title': 'Toutes les blagues',
  'home.subtitle':
    "Les plus aimées d'abord. Faites défiler, il y en a toujours une de plus.",
  'home.filterLabel': 'Filtrer par catégorie',
  'home.filterAll': 'Toutes',
  'home.empty': "Aucune blague dans cette catégorie pour l'instant.",

  // My jokes
  'myJokes.title': 'Mes blagues',
  'myJokes.subtitle': 'Vous seul pouvez les modifier ou les supprimer.',
  'myJokes.empty': "Vous n'avez encore rien publié. À vous de jouer.",
  'myJokes.deleteError': 'Suppression impossible : {{message}}',

  // New joke
  'newJoke.title': 'Ajouter une blague',
  'newJoke.subtitle': "Elle grimpera dans le classement à chaque j'aime.",
  'newJoke.submit': 'Publier',

  // Edit joke
  'editJoke.title': 'Modifier la blague',
  'editJoke.submit': 'Enregistrer',
  'editJoke.notFoundTitle': 'Blague introuvable',
  'editJoke.notFound':
    'Cette blague est introuvable, ou elle ne vous appartient pas.',
  'editJoke.back': 'Retour à mes blagues',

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
  'error.joke.notFound': 'Cette blague est introuvable.',
  'error.joke.malformedCursor': 'Curseur de pagination invalide.',
  'error.internal': 'Une erreur inattendue est survenue. Réessayez plus tard.',
  'error.rateLimited':
    'Trop de requêtes. Patientez un instant avant de réessayer.',
  'error.payloadTooLarge': 'Cette requête est trop volumineuse.',
} as const;
