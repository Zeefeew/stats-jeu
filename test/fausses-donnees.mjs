// Écrit des paquets INVENTÉS, au format du jeu, pour voir le site sans joueurs :
//   node test/fausses-donnees.mjs DOSSIER     puis     DEMO=1 MOT_DE_PASSE=motdepassedetest node propres.mjs DOSSIER
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const dossier = process.argv[2], JEU = JSON.parse(readFileSync(new URL("../jeu.json", import.meta.url)));
if (!dossier) { console.error("Donne un dossier."); process.exit(1); }
let g = 42; const h = () => ((g = (g * 1664525 + 1013904223) % 4294967296) / 4294967296), entre = (a, b) => a + h() * (b - a), un = (l) => l[Math.floor(h() * l.length)];
const code = () => Math.floor(h() * 2 ** 48).toString(16).padStart(12, "0");
const maintenant = Math.floor(Date.now() / 1000), anciens = [];
let nb = 0;
function ecrire(lieu, ver, ev, s = code()) {
  ev.sort((a, b) => a[0] - b[0]); const t = Math.floor(ev.at(-1)[0]); if (t > maintenant) return;
  const d = join(dossier, "brut", new Date(t * 1000).toISOString().slice(0, 10)); mkdirSync(d, { recursive: true });
  writeFileSync(join(d, `${t}-${s}-1.json`), JSON.stringify({ v: 1, s, l: lieu, ver, n: 1, t, fin: true, etat: { joueurs: [] }, ev })); nb++;
}
for (let jour = 34; jour >= 0; jour--) for (let k = 0; k < 14; k++) {
  const ver = 130 + Math.floor((34 - jour) / 9), nj = un([1, 1, 2, 2, 4]), n = un([0, 0, 1]), N = JEU.niveaux[n];
  let t = maintenant - jour * 86400 - entre(0, 80000);
  const joueurs = Array.from({ length: nj }, () => { if (anciens.length > 20 && h() < .35) { const j = un(anciens); j.n++; return j; } const j = { c: code(), n: 1, a: un(["Ordinateur", "Téléphone", "Téléphone", "Tablette"]) }; anciens.push(j); return j; }).filter((j, i, l) => l.indexOf(j) === i);
  const menu = [], dureeMenu = entre(30, 200);
  for (const j of joueurs) menu.push([t, "Arrivee", j.c, j.n, "fr-fr", ""], [t + 5, "Appareil", j.c, 1, j.a], [t + dureeMenu, "Depart", j.c, dureeMenu, 50, h() < .3 ? 200 : 0, 10], ...(h() < .2 ? [[t + 20, "Menu", j.c, 1, "Achat boutique", un(["chapeau_fete", "aura_or", "flocons"])]] : []), ...(h() < .15 ? [[t + 25, "Fenetre", j.c, h() < .2 ? 1 : 0, un(["pieces_500", "revives_3"])]] : []));
  ecrire("Menu", 500 + ver, menu);
  if (h() < .15) continue;
  t += dureeMenu + 20;
  const ev = [[t + 60, "Serveur", "", entre(55, 60), entre(1400, 1900), nj]]; if (h() < .2) ev.push([t + 50, "Erreur", "", 2, "Joueur", "LampeTorche:120: attempt to index nil with 'Position'"]);
  const fin = entre(60, 1300) * (nj > 1 ? 1.4 : 1), evade = fin > 1100;
  const faits = N.etapes.map((e, i) => [e, t + 60 + i * entre(70, 130)]);
  for (const j of joueurs) {
    let bout = t + fin * entre(.6, 1), lent = j.a === "Téléphone" ? 27 : 58; if (evade) bout = t + fin;
    ev.push([t, "Arrivee", j.c, j.n + 1, "fr-fr", ""], [t, "Partie", j.c, 1, N.nom, nj + (nj > 1 ? " joueurs" : " joueur")], [t + 60, "Appareil", j.c, 1, j.a]);
    for (const [e, q] of faits) if (q < bout) ev.push([q, "Objectif", j.c, (q - t) / 60, N.nom, e]);
    for (let q = t + 10; q < bout; q += 10) { const a = entre(0, 6.28), salle = un([[0, 0, 18], [40, 10, 14], [20, 45, 20], [-30, 30, 12]]), r = Math.sqrt(h()) * salle[2]; ev.push([q, "Pos", j.c, Math.round(salle[0] + r * Math.cos(a)), n ? un([2, 2, -14]) : 638, Math.round(salle[1] + r * Math.sin(a)), h() < .1 ? 1 : ""]); }
    for (let q = t + 60; q < bout; q += 60) ev.push([q, "Perf", j.c, Math.round(lent * entre(.8, 1.1)), 15, Math.round(entre(50, 130)), Math.round(entre(900, 1600)), h() < .05 ? 200 : 4]);
    for (let q = t + entre(80, 400); q < bout; q += entre(150, 500)) { ev.push([q, "Chasse", j.c, entre(3, 40)]); if (h() < .5) ev.push([q + 4, "MortPos", j.c, 20 + entre(-4, 4), n ? 2 : 638, 45 + entre(-4, 4)], [q + 4, "Mort", j.c, (q - t) / 60, N.nom, un(["0 h", "1 h", "2 h"]), "Poursuivi"]); }
    ev.push([bout, "Fin", j.c, (bout - t) / 60, N.nom, evade ? "Évasion" : un(["Parti en cours de partie", "Plus de vies"]), ""], [bout + 1, "Depart", j.c, bout + 1 - t, evade ? 200 : 0, 0, 0]);
    j.n++;
  }
  ecrire(N.nom, ver, ev);
}
console.log(nb + " paquets inventés.");
