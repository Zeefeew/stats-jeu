# Stats du jeu

Page de statistiques privée. Le code est public, les chiffres ne le sont pas : `stats.enc` est chiffré (AES-256) avec le mot de passe du site.

## Installation
1. **Settings → Secrets and variables → Actions → New repository secret**, deux fois :
   - `ROBLOX_API_KEY` : clé Roblox avec la seule permission `universe.analytics:read`, limitée à ce jeu
   - `MOT_DE_PASSE` : le mot de passe du site, 14 caractères au moins (long et unique : tout le monde peut télécharger le fichier chiffré et essayer des mots de passe)
2. **Settings → Pages → Source : GitHub Actions**
3. **Actions → Statistiques → Run workflow**. Le site se met ensuite à jour toutes les 3 heures.

Changer le mot de passe : modifier le secret, puis relancer **Run workflow**.

## Fichiers
- `collecter.mjs` : lit les stats chez Roblox et les chiffre
- `jeu.json` : étapes et succès affichés. À compléter quand on en ajoute dans le jeu
- `site/` : la page
- `roblox/` : copie des scripts `Stats` et `StatsServeur` du jeu, qui envoient les événements
- `test/faux-roblox.mjs` : chiffres inventés pour tester sans clé
