// analyse.mjs : transforme les paquets envoyés par le jeu (roblox/Journal.lua) en statistiques. Aucun accès au réseau ni au disque : testé par test/analyse.test.mjs.
// Une « session » = un joueur dans un serveur. Une « visite » = ses sessions à la suite (menu, niveau, menu...), séparées de moins de 5 minutes.
const JOUR = 86400, PAUSE = 300, CASE = 4;
const jourDe = (t) => new Date(t * 1000).toISOString().slice(0, 10);
const somme = (l) => l.reduce((a, b) => a + b, 0);
const mini = (l) => l.reduce((a, b) => Math.min(a, b), Infinity), maxi = (l) => l.reduce((a, b) => Math.max(a, b), -Infinity); // listes trop longues pour Math.min(...l)
const arrondi = (v, d = 1) => (v == null ? null : Math.round(v * 10 ** d) / 10 ** d);
export const mediane = (l) => { if (!l.length) return null; const t = [...l].sort((a, b) => a - b), m = t.length >> 1; return t.length % 2 ? t[m] : (t[m - 1] + t[m]) / 2; };
const grouper = (l, cle) => { const m = new Map(); for (const x of l) { const k = cle(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); } return m; };
const compter = (l) => [...grouper(l, (x) => x)].map(([k, v]) => [k, v.length]).sort((a, b) => b[1] - a[1]);
const heureParis = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", hourCycle: "h23" });

// ── LIRE ─────────────────────────────────────────────────────
export function lireSessions(lots, maintenant) {
  const vus = new Set(), sessions = new Map(), serveurs = new Map();
  for (const l of [...lots].sort((a, b) => a.t - b.t || a.n - b.n)) {
    if (l?.v !== 1 || !Array.isArray(l.ev) || vus.has(l.s + l.n)) continue;
    vus.add(l.s + l.n);
    if (!serveurs.has(l.s)) serveurs.set(l.s, { s: l.s, lieu: l.l, ver: l.ver, mesures: [], erreurs: [], dernier: 0, fini: false });
    const S = serveurs.get(l.s);
    S.dernier = Math.max(S.dernier, l.t); S.fini ||= l.fin === true;
    for (const [t, e, j, v, ...c] of l.ev) {
      if (!j) { if (e === "Serveur") S.mesures.push([t, v, c[0], c[1]]); else if (e === "Erreur") S.erreurs.push([t, v, c[0], c[1]]); continue; }
      const k = l.s + j;
      if (!sessions.has(k)) sessions.set(k, { j, s: l.s, lieu: l.l, ver: l.ver, debut: t, fin: t, numero: null, parti: false, ev: [] });
      const x = sessions.get(k);
      x.debut = Math.min(x.debut, t); x.fin = Math.max(x.fin, t);
      if (e === "Arrivee") x.numero = v, x.langue = c[0], x.groupe = c[1] === 1;
      else if (e === "Depart") x.parti = true, x.gagne = c[0], x.depense = c[1];
      else if (e === "Appareil") x.appareil = c[0];
      x.ev.push([t, e, v, ...c]);
    }
  }
  const liste = [...sessions.values()];
  for (const x of liste) {
    const S = serveurs.get(x.s);
    x.enCours = !x.parti && !S.fini && maintenant - S.dernier < 900;
    x.ev.sort((a, b) => a[0] - b[0]);
    const de = (e) => x.ev.filter((y) => y[1] === e);
    x.partie = de("Partie")[0]; x.fins = de("Fin")[0]; x.morts = de("Mort"); x.objectifs = de("Objectif"); x.perf = de("Perf"); x.pos = de("Pos");
  }
  return { sessions: liste, serveurs: [...serveurs.values()] };
}
export function raisonDepart(visite) {
  const x = visite.sessions.at(-1), fin = x.fin, depuis = (e) => (e ? fin - e[0] : Infinity);
  if (x.lieu === "Menu") return visite.sessions.some((y) => y.partie) ? "Dans le menu, après avoir joué" : visite.duree < 1 ? "Dans le menu, en moins d'une minute" : "Dans le menu, sans lancer de partie";
  if (x.fins?.[4] === "Évasion") return "Après une évasion";
  if (!x.partie) return "Pendant le chargement ou l'intro";
  if (x.fins && x.fins[4] !== "Parti en cours de partie") return "Partie perdue";
  if (depuis(x.morts.at(-1)) < 60) return "Juste après une mort";
  const chasse = x.ev.findLast((e) => e[1] === "Chasse"), pos = x.pos.at(-1);
  if (depuis(chasse) < 5 || (pos?.[5] === 1 && depuis(pos) < 15)) return "Pendant une poursuite";
  if ((x.perf.at(-1)?.[6] ?? 0) > 120 && depuis(x.perf.at(-1)) < 90) return "Ne touchait plus à rien";
  if (Math.min(depuis(x.objectifs.at(-1)), depuis(x.partie)) > 300) return "Bloqué : aucune étape depuis 5 min";
  return "En pleine partie";
}
export function lireVisites(sessions) {
  const visites = [];
  for (const [j, l] of grouper(sessions, (x) => x.j)) {
    l.sort((a, b) => a.debut - b.debut);
    let v = null;
    for (const x of l) {
      if (!v || x.debut - v.fin > PAUSE) visites.push((v = { j, debut: x.debut, fin: x.fin, nouveau: x.numero === 1, sessions: [] }));
      v.sessions.push(x); v.fin = Math.max(v.fin, x.fin);
    }
  }
  for (const v of visites) {
    v.duree = (v.fin - v.debut) / 60; v.jour = jourDe(v.debut);
    v.enCours = v.sessions.some((x) => x.enCours);
    v.appareil = v.sessions.find((x) => x.appareil)?.appareil;
    v.parties = v.sessions.filter((x) => x.partie).length;
    v.seul = v.parties ? v.sessions.filter((x) => x.partie).every((x) => x.partie[4] === "1 joueur") : null;
    v.perf = v.sessions.flatMap((x) => x.perf);
    v.raison = raisonDepart(v);
  }
  return visites.sort((a, b) => a.debut - b.debut);
}

// ── RÉSUMER UNE PÉRIODE ──────────────────────────────────────
const SEUILS = [0, 1, 2, 3, 5, 10, 15, 20, 30, 45, 60];
function segment(nom, groupe, l) { return l.length ? [nom, groupe, l.length, arrondi(mediane(l.map((v) => v.duree)))] : null; }
function temps(finies, toutes, parJoueur, maintenant) {
  const nouveaux = finies.filter((v) => v.nouveau), aujourdhui = jourDe(maintenant);
  const suivant = (v) => jourDe(Date.parse(v.jour + "T12:00Z") / 1000 + JOUR);
  const murs = toutes.filter((v) => v.nouveau && suivant(v) < aujourdhui);
  const revenus = murs.filter((v) => parJoueur.get(v.j).some((w) => w.jour === suivant(v)));
  const inactif = (v) => v.perf.filter((p) => p[6] > 60).length, durees = finies.map((v) => v.duree), nbPerf = somme(finies.map((v) => v.perf.length));
  const ips = (v) => mediane(v.perf.map((p) => p[2])), base = nouveaux.length ? nouveaux : finies;
  const morte = (v) => { const x = v.sessions.find((y) => y.partie); return x?.morts.some((m) => m[0] - x.partie[0] < 180); };
  return {
    visites: toutes.length, joueurs: new Set(toutes.map((v) => v.j)).size, nouveaux: toutes.filter((v) => v.nouveau).length,
    mediane: arrondi(mediane(durees)), moyenne: durees.length ? arrondi(somme(durees) / durees.length) : null, medianeNouveaux: arrondi(mediane(nouveaux.map((v) => v.duree))),
    parties: finies.length ? arrondi(somme(finies.map((v) => v.parties)) / finies.length, 2) : null,
    lendemain: murs.length ? revenus.length / murs.length : null, lendemainSur: murs.length,
    sansJouer: nouveaux.length ? nouveaux.filter((v) => !v.parties).length / nouveaux.length : null,
    inactif: nbPerf ? somme(finies.map(inactif)) / nbPerf : null,
    survie: base.length ? { nouveaux: nouveaux.length > 0, sur: base.length, points: SEUILS.map((s) => [s, base.filter((v) => v.duree >= s).length / base.length]) } : null,
    departs: [...grouper(finies, (v) => v.raison)].map(([r, l]) => [r, l.length, arrondi(mediane(l.map((v) => v.duree))), l.filter((v) => v.nouveau).length]).sort((a, b) => b[1] - a[1]),
    segments: [
      segment("Nouveau joueur", "Joueur", nouveaux), segment("Déjà venu", "Joueur", finies.filter((v) => !v.nouveau)),
      segment("Seul", "Équipe", finies.filter((v) => v.seul === true)), segment("À plusieurs", "Équipe", finies.filter((v) => v.seul === false)),
      ...["Ordinateur", "Téléphone", "Tablette", "Console", "VR"].map((a) => segment(a, "Appareil", finies.filter((v) => v.appareil === a))),
      segment("Fluide (45 images/s ou plus)", "Fluidité", finies.filter((v) => ips(v) >= 45)), segment("Moyen (30 à 45)", "Fluidité", finies.filter((v) => ips(v) >= 30 && ips(v) < 45)), segment("Ça rame (moins de 30)", "Fluidité", finies.filter((v) => ips(v) != null && ips(v) < 30)),
      segment("Mort dans les 3 premières minutes", "Première partie", finies.filter((v) => v.parties && morte(v))), segment("Pas mort si vite", "Première partie", finies.filter((v) => v.parties && !morte(v))),
    ].filter(Boolean),
    heures: (() => { const h = Array(24).fill(0); for (const v of toutes) h[Number(heureParis.format(v.debut * 1000).slice(0, 2)) % 24]++; return h; })(),
  };
}
function niveau(l, etages) { // l : sessions de ce niveau avec une partie
  const cases = new Map(), etageDe = (y) => etages.find((e) => y >= e.yMin)?.nom ?? etages.at(-1).nom;
  const ajouter = (x, y, z, i, n) => {
    const k = [etageDe(y), Math.floor(x / CASE) * CASE, Math.floor(z / CASE) * CASE].join("|");
    if (!cases.has(k)) cases.set(k, [0, 0, 0]); cases.get(k)[i] += n;
  };
  for (const s of l) for (const [, e, x, y, z, chasse] of s.ev) {
    if (e === "Pos") { ajouter(x, y, z, 0, 10); if (chasse === 1) ajouter(x, y, z, 2, 1); } else if (e === "MortPos") ajouter(x, y, z, 1, 1);
  }
  const attentes = new Map(), chasses = [];
  let semees = 0;
  for (const s of l) {
    let avant = s.partie[0];
    for (const o of s.objectifs) { if (!attentes.has(o[4])) attentes.set(o[4], []); attentes.get(o[4]).push((o[0] - avant) / 60); avant = o[0]; }
    for (const c of s.ev.filter((e) => e[1] === "Chasse")) { chasses.push(c[2]); if (!s.morts.some((m) => m[0] >= c[0] - 3 && m[0] - c[0] < 15)) semees++; }
  }
  return {
    parties: l.length, case: CASE,
    carte: [...cases].map(([k, v]) => { const [e, x, z] = k.split("|"); return [e, Number(x), Number(z), ...v]; }),
    attentes: [...attentes].map(([e, v]) => [e, arrondi(mediane(v)), v.length]),
    chasses: chasses.length, chasseDuree: arrondi(mediane(chasses)), semees: chasses.length ? semees / chasses.length : null,
    premiereMort: arrondi(mediane(l.filter((s) => s.morts.length).map((s) => (s.morts[0][0] - s.partie[0]) / 60))),
  };
}
function technique(sessions, serveurs, depuis) {
  const perfs = sessions.flatMap((s) => s.perf.map((p) => ({ a: s.appareil ?? "Inconnu", lieu: s.lieu, j: s.j, p })));
  const resumer = (l) => ({ joueurs: new Set(l.map((x) => x.j)).size, ips: arrondi(mediane(l.map((x) => x.p[2])), 0), lent: l.filter((x) => x.p[2] < 30).length / l.length, ping: arrondi(mediane(l.map((x) => x.p[4])), 0), memoire: arrondi(mediane(l.map((x) => x.p[5])), 0) });
  const erreurs = new Map();
  for (const S of serveurs) for (const [t, n, ou, m] of S.erreurs) {
    if (t < depuis) continue;
    const k = ou + m, e = erreurs.get(k) ?? { ou, message: m, lieux: [], fois: 0, dernier: 0, ver: 0 };
    e.fois += n; e.dernier = Math.max(e.dernier, t); e.ver = Math.max(e.ver, S.ver); if (!e.lieux.includes(S.lieu)) e.lieux.push(S.lieu);
    erreurs.set(k, e);
  }
  const mesures = serveurs.flatMap((S) => S.mesures.filter((m) => m[0] >= depuis).map((m) => ({ lieu: S.lieu, m })));
  return {
    appareils: [...grouper(perfs, (x) => x.a)].map(([a, l]) => [a, resumer(l)]), lieux: [...grouper(perfs, (x) => x.lieu)].map(([a, l]) => [a, resumer(l)]),
    serveurs: [...grouper(mesures, (x) => x.lieu)].map(([a, l]) => [a, arrondi(mediane(l.map((x) => x.m[1]))), arrondi(mediane(l.map((x) => x.m[2])), 0), maxi(l.map((x) => x.m[3]))]),
    erreurs: [...erreurs.values()].sort((a, b) => b.fois - a.fois).slice(0, 40),
  };
}
function argent(sessions) {
  const ev = (e) => sessions.flatMap((s) => s.ev.filter((x) => x[1] === e).map((x) => ({ j: s.j, x }))), finies = sessions.filter((s) => s.parti);
  return {
    fenetres: [...grouper(ev("Fenetre"), ({ x }) => String(x[3]))].map(([p, l]) => [p, l.length, l.filter(({ x }) => x[2] === 1).length]).sort((a, b) => b[1] - a[1]),
    articles: compter(ev("Menu").filter(({ x }) => x[3] === "Achat boutique").map(({ x }) => x[4])).slice(0, 25),
    gagne: somme(finies.map((s) => s.gagne ?? 0)), depense: somme(finies.map((s) => s.depense ?? 0)), joueurs: new Set(finies.map((s) => s.j)).size,
  };
}
function versions(sessions, serveurs) {
  const parVersion = grouper(sessions.filter((s) => !s.enCours), (s) => s.lieu + "|" + s.ver);
  return [...parVersion].map(([k, l]) => {
    const [lieu, ver] = k.split("|"), jouees = l.filter((s) => s.partie), S = serveurs.filter((x) => x.lieu === lieu && x.ver === Number(ver));
    return { lieu, ver: Number(ver), depuis: mini(l.map((s) => s.debut)), sessions: l.length, duree: arrondi(mediane(l.map((s) => (s.fin - s.debut) / 60))),
      evasions: jouees.length ? jouees.filter((s) => s.fins?.[4] === "Évasion").length / jouees.length : null, morts: jouees.length ? arrondi(somme(jouees.map((s) => s.morts.length)) / jouees.length) : null,
      erreurs: somme(S.flatMap((x) => x.erreurs.map((e) => e[1]))) };
  }).sort((a, b) => b.depuis - a.depuis).slice(0, 40);
}
function partiesRecentes(sessions) {
  return [...grouper(sessions.filter((s) => s.partie), (s) => s.s)].map(([s, l]) => {
    const debut = Math.min(...l.map((x) => x.partie[0])), ev = [], faites = new Set();
    l.forEach((x, i) => {
      for (const [t, e, v, ...c] of x.ev) {
        const min = arrondi((t - debut) / 60);
        if (e === "Objectif") { if (!faites.has(c[1])) { faites.add(c[1]); ev.push([min, "Étape", null, c[1]]); } }
        else if (e === "Mort") ev.push([min, "Mort", i, c[2] === "Poursuivi" ? "pendant une poursuite" : "par surprise"]);
        else if (e === "Chasse" && v >= 3) ev.push([min, "Poursuite", i, Math.round(v) + " s"]);
        else if (e === "Revive") ev.push([min, "4e vie", i, "utilisée"]);
        else if (e === "Fin") ev.push([min, "Fin", i, c[1]]);
      }
    });
    return { lieu: l[0].lieu, ver: l[0].ver, debut, duree: arrondi((Math.max(...l.map((x) => x.fins?.[0] ?? x.fin)) - debut) / 60), enCours: l.some((x) => x.enCours),
      joueurs: l.map((x) => [x.j.slice(0, 4).toUpperCase(), x.appareil ?? null, x.numero === 1]), resultats: l.map((x) => x.fins?.[4] ?? null), ev: ev.sort((a, b) => a[0] - b[0]) };
  }).sort((a, b) => b.debut - a.debut).slice(0, 60);
}

// ── TOUT ─────────────────────────────────────────────────────
export function analyser(lots, jeu, maintenant = Date.now() / 1000) {
  const { sessions, serveurs } = lireSessions(lots, maintenant), visites = lireVisites(sessions), parJoueur = grouper(visites, (v) => v.j);
  const premier = mini(lots.map((l) => l.t)), minuit = Math.floor(maintenant / JOUR) * JOUR + JOUR, periodes = {};
  const entre = (l, a, b) => l.filter((x) => x.debut >= a && x.debut < b), calculer = (a, b) => { const v = entre(visites, a, b); return temps(v.filter((x) => !x.enCours), v, parJoueur, maintenant); };
  for (const n of [7, 28, 90]) {
    const a = minuit - n * JOUR, s = entre(sessions, a, minuit), avant = calculer(a - n * JOUR, a);
    periodes[n] = { temps: calculer(a, minuit), avant: avant.visites && premier <= a - n * JOUR + JOUR ? /* période d'avant mesurée en entier */ { visites: avant.visites, mediane: avant.mediane, medianeNouveaux: avant.medianeNouveaux, parties: avant.parties, lendemain: avant.lendemain, sansJouer: avant.sansJouer } : null,
      niveaux: Object.fromEntries(jeu.niveaux.map((x) => [x.nom, niveau(s.filter((y) => y.lieu === x.nom && y.partie), x.etages)])), technique: technique(s, serveurs, a), argent: argent(s) };
  }
  // Joueurs en même temps : record de chaque jour, à partir des arrivées et des départs
  const simultanes = new Map(), pas = [];
  for (const s of sessions) pas.push([s.debut, 1], [s.fin, -1]);
  pas.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let ici = 0;
  for (const [t, d] of pas) { ici += d; simultanes.set(jourDe(t), Math.max(simultanes.get(jourDe(t)) ?? 0, ici)); }
  const finies = visites.filter((v) => !v.enCours), med = (l) => [...grouper(l, (v) => v.jour)].map(([j, x]) => [j, arrondi(mediane(x.map((v) => v.duree)))]);
  return { maj: new Date(maintenant * 1000).toISOString(), depuis: lots.length ? mini(lots.map((l) => l.t)) : null, evenements: somme(lots.map((l) => l.ev?.length ?? 0)),
    periodes, jours: { nouveaux: med(finies.filter((v) => v.nouveau)), revenus: med(finies.filter((v) => !v.nouveau)), simultanes: [...simultanes], visites: [...grouper(visites, (v) => v.jour)].map(([j, l]) => [j, l.length]) },
    versions: versions(sessions, serveurs), parties: partiesRecentes(sessions) };
}
