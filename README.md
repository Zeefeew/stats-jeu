# Stats du jeu

Page de statistiques privée. Le code est public, les chiffres ne le sont pas : `stats.enc` et `propres.enc` sont chiffrés (AES-256) avec le mot de passe du site.

Deux sources :
- **Nos propres stats** : le jeu écrit ses événements dans le dépôt privé `stats-jeu-donnees` ; le site les analyse toutes les heures, et la page « En direct » les lit aussitôt.
- **Roblox** : audience, recommandations, Robux, rétention. Relues toutes les 3 heures, avec environ 24 h de retard chez Roblox.

## Installation
1. **Settings → Secrets and variables → Actions → New repository secret** :
   - `ROBLOX_API_KEY` : clé Roblox avec la seule permission `universe.analytics:read`, limitée à ce jeu
   - `MOT_DE_PASSE` : le mot de passe du site, 14 caractères au moins (long et unique : tout le monde peut télécharger le fichier chiffré et essayer des mots de passe)
   - `DONNEES_CLE` : clé SSH en lecture seule du dépôt des données (déjà posée)
   - `DIRECT_CLE` : jeton GitHub en lecture, voir plus bas
2. **Settings → Pages → Source : GitHub Actions**
3. **Actions → Statistiques → Run workflow**

Changer le mot de passe : modifier le secret, puis relancer **Run workflow**.

## Les deux jetons GitHub
Sur https://github.com/settings/personal-access-tokens/new, chaque fois avec **Only select repositories → stats-jeu-donnees** :

| Jeton | Permission « Contents » | Où le coller |
|---|---|---|
| `jeu-ecrit` | Read and write | Roblox, page du jeu → Secrets → Create Secret : nom `github_stats`, domaine `api.github.com` |
| `site-lit` | Read-only | Ce dépôt, secret `DIRECT_CLE`, puis Run workflow |

Un jeton expire au bout d'un an au plus tard, sauf réglage contraire : le refaire, puis le recoller au même endroit.

## Vie privée
Ni pseudo ni identifiant Roblox ne sort du jeu : chaque joueur a un code tiré au hasard, gardé par Roblox (magasin `Journal_v1`, clé `User_<id>`). Effacer cette clé coupe le lien pour toujours.

## Limites
GitHub accepte environ 500 écritures par heure. Un niveau écrit toutes les 3 minutes, le menu toutes les 5 : compter une vingtaine de serveurs ouverts en même temps. Au-delà, les envois s'espacent tout seuls, puis il faudra un vrai serveur de données.

## Fichiers
- `analyse.mjs` : transforme les événements du jeu en statistiques (testé par `test/analyse.test.mjs`)
- `propres.mjs` : lit les événements, les analyse, les chiffre ; `collecter.mjs` : pareil pour Roblox ; `chiffrer.mjs` : le chiffrement
- `jeu.json` : étapes, succès et étages affichés. À compléter quand on en ajoute dans le jeu
- `site/` : la page (`app.js`, et `propres.js` pour nos propres stats)
- `roblox/` : copie des scripts du jeu. `Journal`, `JournalServeur`, `JournalClient` et `Stats` sont identiques dans les 3 places
- `test/` : chiffres inventés pour tester sans clé
