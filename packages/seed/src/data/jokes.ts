/** The demo jokes, ten per category so every filter has something to show. */
import type { JokeCategory } from '@repo/contract/joke';

export type SeedJoke = {
  title: string;
  content: string;
  category: JokeCategory;
};

export const JOKES: SeedJoke[] = [
  // --- Blagues de papa ------------------------------------------------------
  {
    title: 'Le pull pressé',
    content:
      'Comment appelle-t-on un pull qui a raté son train ? Un pull-over.',
    category: 'dad-joke',
  },
  {
    title: 'Question de plongée',
    content:
      "Pourquoi les plongeurs plongent-ils toujours en arrière ? Parce que s'ils plongeaient en avant, ils tomberaient dans le bateau.",
    category: 'dad-joke',
  },
  {
    title: 'Le comble du facteur',
    content: 'Quel est le comble pour un facteur ? Perdre son adresse.',
    category: 'dad-joke',
  },
  {
    title: 'Deux patates',
    content:
      "Deux patates attendent au bord de la route. L'une se fait écraser. L'autre dit : « Oh purée ! »",
    category: 'dad-joke',
  },
  {
    title: 'Le boulanger en retard',
    content:
      "Pourquoi le boulanger arrive-t-il toujours en retard ? Parce qu'il est constamment dans le pétrin.",
    category: 'dad-joke',
  },
  {
    title: 'Le squelette solitaire',
    content:
      "Pourquoi le squelette n'est-il pas allé au bal ? Il n'avait personne à se mettre sous la dent.",
    category: 'dad-joke',
  },
  {
    title: "Le comble de l'électricien",
    content: 'Quel est le comble pour un électricien ? Ne pas être au courant.',
    category: 'dad-joke',
  },
  {
    title: 'Le comble du jardinier',
    content: 'Quel est le comble pour un jardinier ? Raconter des salades.',
    category: 'dad-joke',
  },
  {
    title: "Le comble de l'horloger",
    content: 'Quel est le comble pour un horloger ? Perdre son temps.',
    category: 'dad-joke',
  },
  {
    title: 'Les canards ponctuels',
    content:
      "Pourquoi les canards sont-ils toujours à l'heure ? Parce qu'ils sont dans l'étang.",
    category: 'dad-joke',
  },

  // --- Carambar -------------------------------------------------------------
  {
    title: "L'oignon maladroit",
    content: 'Que dit un oignon quand il se cogne ? Aïe !',
    category: 'carambar',
  },
  {
    title: 'Le sport fruité',
    content:
      "Quel est le sport le plus fruité ? La boxe, parce qu'on y prend des pêches.",
    category: 'carambar',
  },
  {
    title: 'Les poissons et le web',
    content:
      "Pourquoi les poissons détestent-ils l'ordinateur ? Parce qu'ils ont peur du net.",
    category: 'carambar',
  },
  {
    title: "L'animal le plus heureux",
    content:
      "Quel est l'animal le plus heureux ? Le hibou, parce que sa femme est chouette.",
    category: 'carambar',
  },
  {
    title: 'Rencontre au potager',
    content:
      'Que dit un escargot quand il croise une limace ? « Regarde, un nudiste ! »',
    category: 'carambar',
  },
  {
    title: 'Le chien sans pattes',
    content:
      "Comment appelle-t-on un chien sans pattes ? On ne l'appelle pas, on va le chercher.",
    category: 'carambar',
  },
  {
    title: 'La fraise cavalière',
    content: 'Que fait une fraise sur un cheval ? Tagada, tagada.',
    category: 'carambar',
  },
  {
    title: 'Le vampire anémique',
    content:
      'Quel est le comble pour un vampire ? Avoir une peur bleue du sang.',
    category: 'carambar',
  },
  {
    title: 'Les girafes',
    content:
      "Pourquoi les girafes ont-elles un si long cou ? Parce qu'elles ont les pieds qui sentent mauvais.",
    category: 'carambar',
  },
  {
    title: 'Le comble du dentiste',
    content:
      'Quel est le comble pour un dentiste ? Avoir un bridge et ne pas savoir jouer aux cartes.',
    category: 'carambar',
  },

  // --- Humour noir ----------------------------------------------------------
  {
    title: 'Paisiblement',
    content:
      'Mon grand-père est mort paisiblement dans son sommeil. Contrairement aux passagers de son autobus.',
    category: 'humour-noir',
  },
  {
    title: "L'usine de calendriers",
    content:
      "J'ai perdu mon travail à l'usine de calendriers. Tout ça pour avoir pris un jour de trop.",
    category: 'humour-noir',
  },
  {
    title: 'Le diagnostic',
    content:
      "Le médecin m'annonce : « Il vous reste dix. » Dix quoi ? « Neuf, huit, sept… »",
    category: 'humour-noir',
  },
  {
    title: 'Essai gratuit',
    content:
      "On m'a proposé de tester un parachute. J'ai accepté, mais une seule fois.",
    category: 'humour-noir',
  },
  {
    title: "L'horoscope",
    content:
      "Mon horoscope annonçait « une journée pleine de surprises ». L'ascenseur était du même avis.",
    category: 'humour-noir',
  },
  {
    title: 'Optimisme',
    content:
      "Le pessimiste soupire : « Ça ne peut pas être pire. » L'optimiste répond : « Mais si ! »",
    category: 'humour-noir',
  },
  {
    title: "L'héritage",
    content:
      "J'ai hérité d'une horloge de mon oncle. Il avait vraiment le sens du timing.",
    category: 'humour-noir',
  },
  {
    title: 'La mort',
    content:
      "Je ne crains pas la mort. Je crains simplement d'être là quand ça arrivera.",
    category: 'humour-noir',
  },
  {
    title: 'Le chat de la voisine',
    content:
      "Ma voisine m'a demandé si j'avais vu son chat. J'ai regardé sous ma voiture, puis j'ai menti.",
    category: 'humour-noir',
  },
  {
    title: 'Bilan de régime',
    content:
      "J'ai enfin terminé mon régime : j'ai perdu deux kilos et toute ma dignité.",
    category: 'humour-noir',
  },

  // --- Jeux de mots ---------------------------------------------------------
  {
    title: 'Le chasseur',
    content:
      'Un chasseur sachant chasser sans son chien est surtout un chasseur au chômage technique.',
    category: 'jeu-de-mots',
  },
  {
    title: 'La collection',
    content:
      'Mon ami collectionne les vieux journaux. Il a beaucoup de papier, mais aucune une.',
    category: 'jeu-de-mots',
  },
  {
    title: 'Le livre sur les ventilateurs',
    content: "J'ai voulu écrire un livre sur les ventilateurs. Ça m'a soufflé.",
    category: 'jeu-de-mots',
  },
  {
    title: 'Le boulanger musicien',
    content: "Mon boulanger a arrêté la musique. Il n'avait plus la baguette.",
    category: 'jeu-de-mots',
  },
  {
    title: 'Guerre de goûter',
    content:
      "J'ai croisé un pain au chocolat. Il m'a répondu « chocolatine ». On s'est battus.",
    category: 'jeu-de-mots',
  },
  {
    title: 'Au bar',
    content:
      "Le passé, le présent et le futur entrent dans un bar. L'ambiance était tendue.",
    category: 'jeu-de-mots',
  },
  {
    title: "Dictionnaire d'occasion",
    content:
      "J'ai acheté un dictionnaire d'occasion. Il lui manquait le mot « complet ».",
    category: 'jeu-de-mots',
  },
  {
    title: 'Le géomètre',
    content: 'Mon ami est très fort en géométrie : il a toujours le bon angle.',
    category: 'jeu-de-mots',
  },
  {
    title: 'Candidature',
    content:
      "J'ai postulé chez un fabricant de miroirs. Je me voyais bien y travailler.",
    category: 'jeu-de-mots',
  },
  {
    title: 'Le comble du musicien',
    content: 'Quel est le comble pour un musicien ? Perdre la mesure.',
    category: 'jeu-de-mots',
  },

  // --- Absurde --------------------------------------------------------------
  {
    title: "L'évasion",
    content:
      "Deux fous s'évadent. Le premier saute par-dessus le mur. Le second passe en dessous.",
    category: 'absurde',
  },
  {
    title: 'Le plafond',
    content:
      "J'ai dit à mon plafond que je ne l'aimais pas. Il n'a rien répondu, mais je le sens au-dessus de moi.",
    category: 'absurde',
  },
  {
    title: "L'agression",
    content:
      "Un escargot se fait agresser par deux tortues. La police lui demande de décrire la scène. Il répond : « Je ne sais pas, ça s'est passé si vite. »",
    category: 'absurde',
  },
  {
    title: 'Ampoule surréaliste',
    content:
      'Combien faut-il de surréalistes pour changer une ampoule ? Deux : un poisson et une bicyclette bleue.',
    category: 'absurde',
  },
  {
    title: "L'aventure",
    content: "J'ai voulu partir à l'aventure. Je suis arrivé à la lettre B.",
    category: 'absurde',
  },
  {
    title: 'Le vide',
    content: "Le vide est plein de choses qu'on n'y voit pas.",
    category: 'absurde',
  },
  {
    title: 'Le réveil',
    content:
      "Mon réveil m'a dit qu'il en avait assez. Je lui ai répondu qu'il n'avait qu'à changer d'heure.",
    category: 'absurde',
  },
  {
    title: 'Le grand blanc',
    content:
      "Un ours entre dans un bar et commande un… jus d'orange. « Pourquoi ce grand blanc ? » « Je suis un ours polaire. »",
    category: 'absurde',
  },
  {
    title: 'Formation continue',
    content:
      "J'ai suivi une formation pour devenir invisible. Personne n'est venu me féliciter.",
    category: 'absurde',
  },
  {
    title: 'La longue marche',
    content:
      "Un jour, j'ai marché si longtemps que je suis revenu avant d'être parti.",
    category: 'absurde',
  },

  // --- Autre ----------------------------------------------------------------
  {
    title: 'Le plat du jour',
    content:
      "Un client demande : « C'est quoi, le plat du jour ? » Le serveur répond : « Aujourd'hui. »",
    category: 'autre',
  },
  {
    title: 'Trou de mémoire',
    content:
      "« Docteur, j'ai des trous de mémoire. » « Depuis quand ? » « Depuis quand quoi ? »",
    category: 'autre',
  },
  {
    title: 'La porte automatique',
    content:
      "Un développeur s'arrête devant une porte automatique qui refuse de s'ouvrir. Il attend le prochain déploiement.",
    category: 'autre',
  },
  {
    title: "L'ampoule et les développeurs",
    content:
      "Combien de développeurs faut-il pour changer une ampoule ? Aucun : c'est un problème de matériel.",
    category: 'autre',
  },
  {
    title: 'Les poubelles',
    content:
      "On m'a demandé de sortir les poubelles. J'ai répondu qu'elles étaient assez grandes pour sortir seules.",
    category: 'autre',
  },
  {
    title: 'Contrôle routier',
    content:
      'Un policier arrête une automobiliste : « Vos papiers ! » Elle répond : « Ciseaux ! » et démarre.',
    category: 'autre',
  },
  {
    title: 'Le silence',
    content:
      '« Tu savais que je parle couramment le silence ? » « … » « Tu vois. »',
    category: 'autre',
  },
  {
    title: "L'augmentation",
    content:
      "J'ai demandé une augmentation. Mon patron m'a offert un tabouret.",
    category: 'autre',
  },
  {
    title: 'Politesse',
    content:
      "Le serveur m'a demandé si tout allait bien. J'ai menti par politesse, exactement comme le plat.",
    category: 'autre',
  },
  {
    title: 'Sans regrets',
    content: "J'ai décidé de vivre sans regrets. Je commence demain.",
    category: 'autre',
  },
];
