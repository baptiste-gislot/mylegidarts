# MyLegiDarts

PWA de leaderboard de fléchettes. Le défi : **4 volées de 3 fléchettes**, saisies fléchette par fléchette — le meilleur score total fait le classement.

## Fonctionnalités

- **Classement** : trois critères (meilleur score / moyenne par partie / plus petit score, ce dernier assorti d'une pique de l'annonceur) × deux périodes (mois en cours / depuis toujours), palmarès des vainqueurs mensuels, podium célébré au changement de mois, néon sur le leader.
- **Ambiance** : annonceur vocal (180, records, relais entre joueurs, trash-talk sur les volées ratées), bruitages d'impact synthétisés (WebAudio, PC et mobile), confettis, vibrations, toasts. Bouton 🔊 dans l'en-tête (et dans la barre de partie) pour tout couper.
- **Historique** : groupé par partie (vainqueur mis en avant), détail volée par volée sur `/partie/[id]`.
- **Joueurs** : surnoms éditables, utilisés par l'annonceur et le live. Signature sonore par joueur (MP3 de 2 Mo max, stocké dans Supabase Storage) : jouée à son entrée en scène — son premier tour de la partie, en plein écran avec ses chiffres (`components/Entree.tsx`) — juste après l'annonce « {surnom} entre en piste ! », et rejouée quand il remporte la partie (défi 4 volées, pouvoirs, 301 ou flétanque).
- **301** : deuxième jeu (premier à zéro exactement, bust si dépassement, sortie sèche) — hors classement, mais compté dans les face-à-face. Dès qu'un finish est à portée, un bandeau « Finish » donne la combinaison à viser (le moins de fléchettes, les zones les plus larges, les plus grosses d'abord) et l'annonceur la dit au relais (`lib/checkout.ts`).
- **Cricket, Around the clock, Killer, Shanghai** : jeux au tour par tour, hors classement mais comptés dans les face-à-face. Cricket standard (15–20 + bull, 20 volées max), Around the clock (1 → 20 puis bull, tout segment fait avancer), Killer (numéro tiré au sort, 3 vies, killer en touchant son double), Shanghai (7 manches sur 7 numéros tirés au sort, simple + double + triple = victoire immédiate). Un moteur commun rejoue la suite des fléchettes (`lib/turnGames.ts`), chaque jeu n'apporte que ses règles (`lib/games/`). Migration SQL v11 requise.
- **Pouvoirs** 🃏 : option du défi 4 volées — chaque joueur reçoit au hasard un pouvoir de l'équipe (relance, fléchette de rab, annulation adverse, bonus, vote de règle…), utilisable une seule fois. Parties hors classement, visibles en live et dans l'historique.
- **Flétanque** 🍹 : la pétanque aux fléchettes, deux contre deux (équipes tirées au sort), trois fléchettes chacun — le cochonnet, c'est le centre de la cible. Aucune fléchette n'est notée : les quatre joueurs tirent toute leur main, puis on saisit l'équipe qui prend la mène et ses points (fléchettes devant la meilleure adverse) ; une mène nulle est rejouée, le vainqueur de la mène ouvre la suivante. Premier à 5. Hors classement.
- **Classements** : le défi du mois (`/`), sur le mois ou depuis toujours, et les records (`/records`). Il faut au moins 5 parties sur la période pour être classé ; en dessous, le joueur apparaît dans « Pas encore classés ». Même seuil pour le palmarès des mois, le podium du mois écoulé et l'écran d'attente. Le seuil se compte en parties de défi 4 volées sans pouvoirs ; ailleurs (Joueurs, profil, comparaison, record « Plus de parties jouées »), « parties jouées » compte tous les jeux. Records, record et moyenne du profil et comparaison ignorent aussi les parties à pouvoirs, dont les bonus faussent les scores. Records et écran d'attente se mettent à jour en temps réel.
- **Fantôme** : au défi 4 volées sans pouvoirs, un joueur seul peut affronter son record ou la meilleure partie du leader du mois. Les fléchettes du fantôme se plantent en transparence en même temps que les siennes et l'écart s'affiche à chaque fléchette. Le défi compte normalement, le fantôme n'est jamais enregistré (`lib/ghost.ts`).
- **Fléchettes** : sur son profil, chaque joueur choisit ses ailettes, sa couleur et son fût ; 17 modèles de prestige se débloquent avec la collection, et 15 joueurs ont en plus un modèle exclusif, à eux d'office et reconnu à leur nom dans la ligue ; 14 modèles tirés de Dune, Harry Potter, Star Wars et Rocky sont offerts à tous (`lib/dartSkins.ts` pour la liste, `lib/board3d/rareLooks.ts` pour les matières et les motifs). Un modèle à gagner s'essaie dans l'atelier sans pouvoir être enregistré. Migration SQL v14 facultative : sans elle, le réglage est masqué.
- **Trophées** : 141 par joueur, rangés en neuf familles (les étagères de la vitrine) sur son profil, dont 29 secrets « ??? » qui ne comptent que depuis leur mise en ligne (`lib/badges.ts` pour les règles, `lib/career.ts` pour les mesures). Les seuils sont calés sur l'historique de la ligue. Une série chambreuse récompense les ratés et les défaites.
- **Médailles 3D** : chaque trophée a la sienne, à faire tourner sur 360° depuis la vitrine. La silhouette dit la famille, le métal la rareté (`lib/medals.ts`), et le nom est gravé au dos (`lib/medal3d/`). Une partie enregistrée qui débloque des trophées les frappe à l'écran, un par un, avant le classement (`lib/unlocks.ts`, `components/Unlocks.tsx`).
- **Collection** : 139 trophées font le 100 % ; les deux trophées du 180 sont un bonus au-delà. Le profil montre le pourcentage, la progression chiffrée de chaque trophée et les trois plus proches, rappelés en fin de partie (`lib/collection.ts`). Une étagère complète livre une énigme sur trois ou quatre trophées secrets.
- **Panoplie** : la collection débloque 37 titres et 8 effets d'impact (un trophée précis), 9 cibles avec leur salle (une étagère complète), 2 entrées et 2 sacres (25, 50, 75 et 100 %) ; quatre cibles de plus, Arrakis, la Grande Salle, l'Étoile de la Mort et le ring, sont offertes à tous. Chacun compose la sienne sur son profil, essai en 3D compris ; sa cible s'affiche pendant son tour (`lib/rewards.ts` pour la liste, `lib/board3d/` pour les décors). Une récompense remise reste acquise, et les anciens trophées comptent : le butin tombe à la fin de la partie suivante. Migration SQL v16 facultative : sans elle, la panoplie et le mur sont masqués.
- **Mur des légendes** : qui réunit toute la collection a sa plaque à vie sur l'écran d'attente, avec sa date et son rang, le titre « Légende », les fléchettes en diamant et un sacre réservé.
- **Profil en 3D** : la carte des impacts en relief sur la cible, ou point par point pour les fléchettes saisies sur la cible 3D, et les trophées en vitrine. Sans 3D, la carte à plat la remplace.
- **Écran d'attente** : sur un poste à souris (le kiosque), après 2 min sans activité et hors partie en cours, l'app passe à l'antenne : défi du mois, records et derniers 180, fiche d'un joueur, mur des légendes, appel à jouer, et en décembre et janvier la rétrospective de l'année (`lib/yearRecap.ts`), devant la cible 3D où des fléchettes se plantent toutes seules. Un mouvement de souris rend la main. Le kiosque cherche une nouvelle version toutes les 10 minutes et la charge au moment où l'écran d'attente prendrait l'antenne, jamais pendant une partie (`lib/appUpdate.ts`).
- **Tournois** : un seul à la fois, sur un jeu à deux (défi sans pouvoirs, 301, Cricket, Around the clock, Killer, Shanghai). Poules de 3 ou 4 (une seule poule jusqu'à 5 joueurs), poules tirées au sort ; classement de poule aux victoires (nul = ½), puis aux points marqués, puis au duel direct ; les deux premiers vont au tableau, les mieux classés exemptés quand il le faut. Égalité au tableau : volée de mort subite. Forfait déclarable. Chaque rencontre se lance depuis l'onglet Tournois et compte comme une partie ordinaire ; les résultats se recalculent depuis les parties rattachées (`lib/tournament.ts`). Migration SQL v12 requise ; v15 facultative : avec elle, forfaits et morts subites arrivent en direct sur les autres appareils.
- **Face-à-face** : bilan des duels (parties à 2) sur la page profil, tous modes confondus.
- **Revanche** : en fin de partie, « Enregistrer et lancer la revanche » enregistre puis relance le même jeu avec les mêmes joueurs et options. Le joueur suivant ouvre ; en flétanque, les équipes restent les mêmes. Absent pour une rencontre de tournoi.
- **Bilan par jeu** : sur le profil, parties, victoires et taux de réussite pour chaque jeu, le défi à pouvoirs à part (`lib/gameBreakdown.ts`). Victoires comptées sur les parties à plusieurs : au défi le plus gros total, ailleurs le vainqueur enregistré.
- **Suppression verrouillée** : joueurs et parties ne se suppriment qu'avec le code d'équipe (fonctions SQL `security definer` ; code par défaut `180`, à changer dans `league_settings`).
- **QR d'installation** : page `/inviter` imprimable, liée depuis Joueurs.
- **Garde-fou de schéma** : l'app vérifie la version de la base au démarrage et réclame la migration manquante au lieu d'échouer silencieusement.

## Développement

Tests (Vitest), lint et formatage (Biome) et types sont vérifiés par la CI GitHub Actions à chaque push :

```bash
npm test          # tests unitaires du cœur métier (scoring, 301, flétanque, parties)
npm run lint      # Biome : lint, formatage et ordre des imports
npm run format    # Biome : corrige ce qui peut l'être automatiquement
npm run typecheck
```

- **Tirer** : session multi-joueurs (volées alternées), clavier de saisie Simple/Double/Triple, 25, Bull, Raté, avec annulation.
- **Classement** : record par joueur, moyenne, meilleure volée, badge bullseye pour le leader.
- **Historique** : détail des sessions volée par volée, suppression possible.
- **Joueurs** : ajout/suppression (les sessions du joueur supprimé partent avec lui).
- **Direct** : les parties en cours sont visibles en live par les autres appareils (`/live`, sous-page « En direct » de l'onglet Historique, bannière sur le classement) via Supabase Realtime Presence — rien n’est écrit en base tant que la session n’est pas enregistrée. La session en cours survit à un changement d’onglet ou un rechargement (reprise automatique pendant 6 h).
- Données partagées en temps réel entre appareils via Supabase (app ouverte, sans authentification).
- PWA installable (manifest + service worker Serwist), UI mobile-first.

## Stack

Next.js 16 (App Router, Turbopack) · TypeScript · Supabase (Postgres + Realtime) · Serwist.

## Mise en route

1. Créez un projet sur [supabase.com](https://supabase.com).
2. Dans le **SQL Editor** du projet, exécutez [`supabase/schema.sql`](supabase/schema.sql) pour une installation neuve, ou les migrations de [`supabase/migrations/`](supabase/migrations) sur une base existante.
3. Copiez `.env.local.example` vers `.env.local` et renseignez `NEXT_PUBLIC_SUPABASE_URL` et `NEXT_PUBLIC_SUPABASE_ANON_KEY` (Settings → API).
4. Installez et lancez :

```bash
npm install
npm run dev
```

## Scripts

- `npm run dev` — serveur de développement (service worker désactivé en dev).
- `npm run build` / `npm start` — build et serveur de production.
- `npm run icons` — régénère les icônes PWA (`scripts/make-icons.mjs`, aucune dépendance).

## À savoir

- **Pas d'authentification** : quiconque possède l'URL et la clé anon peut lire et écrire. C'est un choix assumé pour un usage d'équipe ; ne stockez rien de sensible.
- La suppression d'un joueur supprime ses sessions (cascade en base).
- Le service worker n'est actif qu'en production (`npm run build && npm start`).
