// node --test test/     Cas dont on connaît la réponse.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { analyser, lireSessions, lireVisites } from "../analyse.mjs";
const JEU = JSON.parse(readFileSync(new URL("../jeu.json", import.meta.url)));
const T0 = Date.parse("2027-01-10T12:00:00Z") / 1000, MTN = Date.parse("2027-01-13T12:00:00Z") / 1000;
const lot = (s, l, t, ev, o = {}) => ({ v: 1, s, l, ver: 5, n: 1, t, fin: true, etat: {}, ev, ...o });
const visiter = (...lots) => lireVisites(lireSessions(lots, MTN).sessions);
// Joueur aaaa : menu 2 min, niveau 1 (mort à 4 min, part 20 s après), revient le lendemain
const lots = [
  lot("s1", "Menu", T0 + 120, [[T0, "Arrivee", "aaaa", 1, "fr-fr", ""], [T0 + 120, "Depart", "aaaa", 120, 50, 20, 30]]),
  lot("s2", "Niveau 1", T0 + 500, [
    [T0 + 140, "Arrivee", "aaaa", 2, "fr-fr", ""], [T0 + 150, "Partie", "aaaa", 1, "Niveau 1", "1 joueur"], [T0 + 160, "Pos", "aaaa", 1279, 638, -1244, ""], [T0 + 170, "Pos", "aaaa", 1278, 638, -1243, 1],
    [T0 + 270, "Objectif", "aaaa", 2, "Niveau 1", "Courant rétabli"], [T0 + 380, "Chasse", "aaaa", 12], [T0 + 390, "MortPos", "aaaa", 1279, 638, -1244], [T0 + 390, "Mort", "aaaa", 4, "Niveau 1", "1 h", "Poursuivi"],
    [T0 + 400, "Appareil", "aaaa", 1, "Téléphone"], [T0 + 400, "Perf", "aaaa", 24, 10, 90, 900, 5], [T0 + 400, "Erreur", "", 3, "Serveur", "Script:1: oups"],
    [T0 + 410, "Fin", "aaaa", 4.3, "Niveau 1", "Parti en cours de partie", "Courant rétabli"], [T0 + 410, "Depart", "aaaa", 270, 0, 0, 30]]),
  lot("s3", "Menu", T0 + 86400, [[T0 + 86400, "Arrivee", "aaaa", 3, "fr-fr", ""], [T0 + 86430, "Depart", "aaaa", 30, 0, 0, 30]]),
  lot("s4", "Menu", T0 + 900, [[T0, "Arrivee", "bbbb", 1, "en-us", ""], [T0 + 20, "Depart", "bbbb", 20, 0, 0, 0]]),
];
test("les sessions à la suite font une seule visite", () => {
  const v = visiter(...lots).filter((x) => x.j === "aaaa");
  assert.equal(v.length, 2); assert.equal(v[0].sessions.length, 2); assert.equal(v[0].duree, 410 / 60); assert.equal(v[0].nouveau, true); assert.equal(v[1].nouveau, false);
});
test("raisons de départ", () => {
  const r = visiter(...lots).map((v) => v.raison);
  assert.deepEqual(r.sort(), ["Dans le menu, en moins d'une minute", "Dans le menu, en moins d'une minute", "Juste après une mort"].sort());
  const seul = (...fin) => visiter(lot("x", "Niveau 1", T0 + 999, [[T0, "Arrivee", "c", 1], [T0 + 5, "Partie", "c", 1, "Niveau 1", "1 joueur"], ...fin]))[0].raison;
  assert.equal(seul([T0 + 400, "Depart", "c", 400]), "Bloqué : aucune étape depuis 5 min");
  assert.equal(seul([T0 + 100, "Depart", "c", 100]), "En pleine partie");
  assert.equal(seul([T0 + 99, "Pos", "c", 1, 1, 1, 1], [T0 + 100, "Depart", "c", 100]), "Pendant une poursuite");
  assert.equal(seul([T0 + 100, "Fin", "c", 2, "Niveau 1", "Évasion", ""], [T0 + 700, "Depart", "c", 700]), "Après une évasion");
  assert.equal(seul([T0 + 100, "Fin", "c", 2, "Niveau 1", "Plus de vies", ""], [T0 + 100, "Depart", "c", 100]), "Partie perdue");
});
test("chiffres d'une période", () => {
  const r = analyser(lots, JEU, MTN), p = r.periodes[7], t = p.temps, n = p.niveaux["Niveau 1"];
  assert.equal(t.visites, 3); assert.equal(t.joueurs, 2); assert.equal(t.nouveaux, 2);
  assert.equal(t.lendemain, 0.5); // aaaa revient, bbbb non
  assert.equal(t.sansJouer, 0.5);
  assert.deepEqual(t.survie.points.slice(0, 2), [[0, 1], [1, 0.5]]);
  assert.deepEqual(n.carte.find((c) => c[4] === 1), ["Rez-de-chaussée", 1276, -1244, 20, 1, 1]);
  assert.deepEqual(n.attentes, [["Courant rétabli", 2, 1]]);
  assert.equal(n.semees, 0); assert.equal(n.premiereMort, 4);
  assert.equal(p.technique.appareils[0][1].lent, 1); assert.equal(p.technique.erreurs[0].fois, 3);
  assert.equal(p.argent.gagne, 50); assert.equal(p.argent.depense, 20);
  assert.equal(r.parties.length, 1); assert.deepEqual(r.parties[0].resultats, ["Parti en cours de partie"]);
  assert.equal(r.jours.simultanes.find((x) => x[0] === "2027-01-10")[1], 2);
});
test("paquet reçu deux fois, joueur encore là, aucune donnée", () => {
  assert.equal(analyser([...lots, ...lots], JEU, MTN).periodes[7].temps.visites, 3);
  const v = lireVisites(lireSessions([lot("z", "Menu", MTN - 60, [[MTN - 90, "Arrivee", "d", 1]], { fin: false })], MTN).sessions);
  assert.equal(v[0].enCours, true);
  assert.equal(analyser([], JEU, MTN).periodes[28].temps.mediane, null);
});
