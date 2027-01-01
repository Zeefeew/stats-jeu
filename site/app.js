// Site de stats : demande le mot de passe, déchiffre stats.enc dans le navigateur, puis dessine les pages.
import { pagesPropres } from "./propres.js";
const $ = (id) => document.getElementById(id);
const octets = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
const CLE_LOCALE = "stats-mdp";
let D, Propres = null, periode = 28, page = "resume";

// ── OUVERTURE ────────────────────────────────────────────────
async function dechiffrer(motDePasse, fichier) {
  const r = await fetch(fichier, { cache: "no-store" });
  if (!r.ok) throw new Error("absent");
  const f = await r.json();
  const brut = await crypto.subtle.importKey("raw", new TextEncoder().encode(motDePasse), "PBKDF2", false, ["deriveKey"]);
  const cle = await crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt: octets(f.sel), iterations: f.iterations }, brut, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
  let clair;
  try { clair = await crypto.subtle.decrypt({ name: "AES-GCM", iv: octets(f.iv) }, cle, octets(f.donnees)); } catch { throw new Error("mdp"); }
  return new Response(new Blob([clair]).stream().pipeThrough(new DecompressionStream("gzip"))).json();
}
async function ouvrir(motDePasse, garder) {
  const bouton = $("porte").querySelector("button");
  bouton.disabled = true; $("refus").textContent = ""; bouton.textContent = "Ouverture…";
  try {
    const [roblox, propres] = await Promise.all([dechiffrer(motDePasse, "stats.enc"), dechiffrer(motDePasse, "propres.enc").catch(() => null)]);
    D = roblox; Propres = propres;
    if (garder) localStorage.setItem(CLE_LOCALE, motDePasse);
    $("entree").hidden = true; $("appli").hidden = false;
    document.title = "Stats · " + D.jeu.nom;
    dessiner();
  } catch (e) {
    if (e.message === "mdp") localStorage.removeItem(CLE_LOCALE);
    $("refus").textContent = e.message === "mdp" ? "Mot de passe incorrect." : e.message === "absent" ? "Les stats ne sont pas encore prêtes. Réessaie dans quelques minutes." : "Impossible de charger les stats. Vérifie ta connexion.";
    $("mdp").select();
  }
  bouton.disabled = false; bouton.textContent = "Ouvrir";
}
$("porte").addEventListener("submit", (e) => { e.preventDefault(); ouvrir($("mdp").value, $("rester").checked); });

// ── OUTILS ───────────────────────────────────────────────────
function el(nom, attrs = {}, ...enfants) {
  const svg = ["svg", "path", "line", "circle", "text", "rect", "g"].includes(nom);
  const e = svg ? document.createElementNS("http://www.w3.org/2000/svg", nom) : document.createElement(nom);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? "" : v);
  }
  e.append(...enfants.flat().filter((x) => x != null && x !== false));
  return e;
}
const nf = (d) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: d });
const entier = (v) => nf(0).format(v);
const compact = (v) => (Math.abs(v) >= 10000 ? new Intl.NumberFormat("fr-FR", { notation: "compact", maximumFractionDigits: 1 }).format(v) : nf(Math.abs(v) < 10 ? 1 : 0).format(v));
const pct = (v) => nf(v < 0.1 ? 1 : 0).format(v * 100) + " %";
const minutes = (v) => (v < 1 ? entier(v * 60) + " s" : nf(1).format(v) + " min");
const robux = (v) => nf(v < 10 ? 2 : 0).format(v) + " R$";
const jourCourt = (d) => new Date(d + "T00:00Z").toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });
const moinsJours = (d, n) => new Date(Date.parse(d + "T00:00Z") - n * 864e5).toISOString().slice(0, 10);
const somme = (l) => l.reduce((a, b) => a + b, 0);
const moyenne = (l) => (l.length ? somme(l) / l.length : null);

const P = () => D.periodes[periode] ?? {};
const lignes = (t, ...debut) => (t ?? []).filter((r) => debut.every((v, i) => r[i] === v)).map((r) => [...r.slice(debut.length, -1), r.at(-1)]).filter((r) => r.at(-1) != null);
const valeur = (t, ...cles) => (t ?? []).find((r) => cles.every((v, i) => r[i] === v))?.at(-1) ?? 0;

// Points d'une période. compte : Roblox saute les jours à 0 joueur, on les remet.
function tranche(points, { compte = false, avant = false } = {}) {
  if (!points) return null;
  const fin = avant ? moinsJours(D.fin, periode) : D.fin, debut = moinsJours(fin, periode - 1);
  if (!compte) return points.filter(([d]) => d >= debut && d <= fin);
  const m = new Map(points), premier = points[0]?.[0], dernier = points.at(-1)?.[0], sortie = [];
  for (let i = periode - 1; i >= 0; i--) { const d = moinsJours(fin, i); if (premier && d >= premier && d <= dernier) sortie.push([d, m.has(d) ? m.get(d) : 0]); }
  return sortie;
}
const connus = (pts) => (pts ?? []).map((p) => p[1]).filter((v) => v != null);

// ── BULLE ────────────────────────────────────────────────────
const bulle = $("bulle");
function montrer(e, titre, details) {
  bulle.replaceChildren(el("div", {}, titre), ...details.map(([n, v]) => el("div", {}, n ? n + " : " : "", el("b", {}, v))));
  bulle.hidden = false;
  const b = bulle.getBoundingClientRect();
  bulle.style.left = Math.max(8, Math.min(e.clientX + 14, innerWidth - b.width - 8)) + "px";
  bulle.style.top = (e.clientY + b.height + 24 > innerHeight ? e.clientY - b.height - 12 : e.clientY + 16) + "px";
}
const cacher = () => { bulle.hidden = true; };

// ── ÉLÉMENTS ─────────────────────────────────────────────────
function tableau(tetes, corps) {
  return el("div", { class: "defile" }, el("table", {}, el("thead", {}, el("tr", {}, tetes.map((t) => el("th", { scope: "col" }, t)))), el("tbody", {}, corps.map((l) => el("tr", {}, l.map((c) => el("td", {}, c)))))));
}
function carte(titre, note, contenu, table, large) {
  const corps = el("div", {}, contenu ?? el("div", { class: "vide" }, "Pas encore de données."));
  let vue = false;
  const bouton = contenu && table && el("button", { class: "lien", type: "button", onclick: () => { vue = !vue; corps.replaceChildren(vue ? table() : contenu); bouton.textContent = vue ? "Graphique" : "Tableau"; } }, "Tableau");
  return el("section", { class: "carte" + (large ? " large" : "") }, el("div", { class: "tete" }, el("div", {}, el("h3", {}, titre), note && el("p", { class: "petit" }, note)), bouton), corps);
}
function tuile(nom, v, format, avant, { mieux = 1, points = false, note } = {}) {
  let bas = note ?? "";
  if (v != null && avant) {
    const ecart = points ? v - avant : (v - avant) / avant;
    const nul = Math.abs(ecart) < (points ? 0.0005 : 0.005);
    const texte = nul ? "Stable" : (ecart >= 0 ? "▲ +" : "▼ ") + (points ? nf(1).format(ecart * 100) + " pts" : nf(0).format(ecart * 100) + " %");
    bas = [el("b", { class: nul || !mieux ? "" : ecart * mieux > 0 ? "bien" : "mal" }, texte), ` par rapport aux ${periode} jours d'avant`];
  }
  return el("section", { class: "carte tuile" }, el("div", { class: "petit" }, nom), el("div", { class: "val" }, v == null ? "–" : format(v)), el("div", { class: "delta" }, bas));
}
function graduations(max) {
  if (!(max > 0)) max = 1;
  const brut = max / 4, p = 10 ** Math.floor(Math.log10(brut)), pas = [1, 2, 2.5, 5, 10].map((x) => x * p).find((x) => x >= brut);
  return Array.from({ length: Math.ceil(max / pas - 1e-9) + 1 }, (_, i) => i * pas);
}
const COULEURS = ["var(--s1)", "var(--s2)", "var(--s3)", "var(--s4)"];
function courbe(series, format, { large = false } = {}) {
  series = series.map((s, i) => ({ ...s, couleur: COULEURS[i] })).filter((s) => connus(s.points).length);
  if (!series.length) return null;
  const jours = [...new Set(series.flatMap((s) => s.points.map((p) => p[0])))].sort();
  const tables = series.map((s) => new Map(s.points));
  const libre = Math.min(1240, innerWidth) - (innerWidth > 860 ? 40 : 28);
  const W = Math.max(240, (large || innerWidth <= 860 ? libre : (libre - 14) / 2) - 34), H = 220, g = 58, dr = 14, h = 10, b = 26;
  const grad = graduations(Math.max(...series.flatMap((s) => connus(s.points)))), haut = grad.at(-1);
  const x = (i) => g + (jours.length < 2 ? 0.5 : i / (jours.length - 1)) * (W - g - dr), y = (v) => H - b - (v / haut) * (H - b - h);
  const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": series.map((s) => s.nom).join(", ") });
  for (const v of grad) svg.append(el("line", { x1: g, x2: W - dr, y1: y(v), y2: y(v), stroke: "var(--trait)" }), el("text", { x: g - 8, y: y(v) + 4, "text-anchor": "end" }, format(v)));
  const nb = Math.min(jours.length, Math.max(2, Math.floor(W / 110)));
  for (const i of new Set(Array.from({ length: nb }, (_, k) => Math.round((k * (jours.length - 1)) / Math.max(1, nb - 1)))))
    svg.append(el("text", { x: x(i), y: H - 6, "text-anchor": jours.length < 2 ? "middle" : i === 0 ? "start" : i === jours.length - 1 ? "end" : "middle" }, jourCourt(jours[i])));
  series.forEach((s, k) => {
    let d = "", leve = true, isole = [];
    jours.forEach((j, i) => {
      const v = tables[k].get(j);
      if (v == null) { leve = true; return; }
      const suite = tables[k].get(jours[i + 1]) != null;
      if (leve && !suite) isole.push([x(i), y(v)]);
      d += (leve ? "M" : "L") + x(i).toFixed(1) + " " + y(v).toFixed(1); leve = false;
    });
    if (series.length === 1 && !isole.length && jours.length > 1 && connus(s.points).length === jours.length) svg.append(el("path", { d: d + `L${x(jours.length - 1)} ${y(0)}L${x(0)} ${y(0)}Z`, fill: "var(--lavis)" }));
    svg.append(el("path", { d, fill: "none", stroke: s.couleur, "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" }));
    for (const [cx, cy] of isole) svg.append(el("circle", { cx, cy, r: 4, fill: s.couleur, stroke: "var(--carte)", "stroke-width": 2 }));
  });
  const trait = el("line", { y1: h, y2: H - b, stroke: "var(--texte2)", visibility: "hidden" }), pastilles = series.map((s) => el("circle", { r: 4.5, fill: s.couleur, stroke: "var(--carte)", "stroke-width": 2, visibility: "hidden" }));
  svg.append(trait, ...pastilles);
  svg.addEventListener("pointermove", (e) => {
    const r = svg.getBoundingClientRect(), px = ((e.clientX - r.left) / r.width) * W;
    const i = jours.length < 2 ? 0 : Math.max(0, Math.min(jours.length - 1, Math.round(((px - g) / (W - g - dr)) * (jours.length - 1))));
    trait.setAttribute("x1", x(i)); trait.setAttribute("x2", x(i)); trait.setAttribute("visibility", "visible");
    pastilles.forEach((c, k) => { const v = tables[k].get(jours[i]); c.setAttribute("visibility", v == null ? "hidden" : "visible"); if (v != null) { c.setAttribute("cx", x(i)); c.setAttribute("cy", y(v)); } });
    montrer(e, jourCourt(jours[i]), series.map((s, k) => { const v = tables[k].get(jours[i]); return [series.length > 1 ? s.nom : "", v == null ? "trop peu de joueurs" : format(v)]; }));
  });
  svg.addEventListener("pointerleave", () => { cacher(); trait.setAttribute("visibility", "hidden"); pastilles.forEach((c) => c.setAttribute("visibility", "hidden")); });
  const legende = series.length > 1 && el("div", { class: "legende" }, series.map((s) => el("span", {}, el("i", { style: "background:" + s.couleur }), s.nom)));
  const boite = el("div", {}, legende, svg);
  boite.table = () => tableau(["Jour", ...series.map((s) => s.nom)], [...jours].reverse().map((j) => [jourCourt(j), ...tables.map((t) => (t.get(j) == null ? "–" : format(t.get(j))))]));
  return boite;
}
function carteCourbe(titre, note, series, format, options = {}) {
  const c = courbe(series, format, options);
  return carte(titre, note, c, c?.table, options.large);
}
// rangs : [nom, valeur, [[détail, texte]...]]
function carteBarres(titre, note, rangs, format, { max, large } = {}) {
  rangs = rangs.filter((r) => r[1] != null);
  if (!rangs.length || !rangs.some((r) => r[1] > 0)) return carte(titre, note, null, null, large);
  const haut = max ?? Math.max(...rangs.map((r) => r[1]));
  const details = rangs.find((r) => r[2])?.[2].map((x) => x[0]) ?? [];
  return carte(titre, note, el("div", {}, rangs.map(([nom, v, plus]) => el("div", { class: "ligne", onpointermove: (e) => montrer(e, nom, [["", format(v)], ...(plus ?? [])]), onpointerleave: cacher },
    el("div", { class: "nom" }, nom), el("div", { class: "zone" }, el("div", { class: "trait", style: `width:${Math.max(0, Math.min(1, v / haut)) * 72}%` }), el("span", { class: "nb" }, format(v)))))),
    () => tableau(["", "Valeur", ...details], rangs.map(([n, v, plus]) => [n, format(v), ...(plus ?? []).map((x) => x[1])])), large);
}
const section = (titre, ...cartes) => [titre && el("h2", {}, titre), el("div", { class: "grille" }, cartes.flat())];

// ── NOMS ─────────────────────────────────────────────────────
const NOMS = {
  Computer: "Ordinateur", Phone: "Téléphone", Tablet: "Tablette", Console: "Console", VR: "Réalité virtuelle", Unknown: "Inconnu", Male: "Garçons", Female: "Filles",
  HomeRecommendation: "Page d'accueil", Home: "Page d'accueil", Search: "Recherche", Friends: "Amis", ContinueToPlay: "Continuer à jouer", Others: "Autres", Other: "Autres", Sponsored: "Publicité", Charts: "Classements",
};
const nommer = (k) => NOMS[k] ?? k;
let nomsPays; try { nomsPays = new Intl.DisplayNames("fr", { type: "region" }); } catch {}
const pays = (k) => { try { return nomsPays.of(k) ?? k; } catch { return k; } };
const parts = (t, nom = nommer) => { const l = lignes(t).sort((a, b) => b[1] - a[1]), s = somme(l.map((r) => r[1])); return l.filter((r) => r[1] > 0).map(([k, v]) => [nom(k), v, [["Part", pct(v / s)]]]); };

// Rétention d'une période : chaque jour compte selon son nombre de nouveaux joueurs
function retention(cle, avant) {
  const pts = tranche(D.jours[cle], { avant }), nouveaux = new Map(D.jours.NouveauxOuNon?.New ?? []);
  const bons = (pts ?? []).filter((p) => p[1] != null && nouveaux.get(p[0]) > 0), n = somme(bons.map((p) => nouveaux.get(p[0])));
  return n ? somme(bons.map((p) => p[1] * nouveaux.get(p[0]))) / n : null;
}
const cumul = (cle, avant) => { const t = tranche(D.jours[cle], { compte: true, avant }); return t?.length ? somme(connus(t)) : null; };
const moy = (cle, avant, compte) => moyenne(connus(tranche(D.jours[cle], { compte, avant })));
const serie = (nom, cle, compte) => ({ nom, points: tranche(D.jours[cle], { compte }) ?? [] });

const X = pagesPropres({ el, carte, carteBarres, carteCourbe, tuile, tableau, section, entier, pct, minutes, nf, montrer, cacher, tranche, pays, propres: () => Propres, periode: () => periode });

// ── PAGES ────────────────────────────────────────────────────
const PAGES = {
  resume: ["Résumé", () => {
    const n = D.jours.NouveauxOuNon ?? {};
    return [
      Propres?.evenements > 0 && el("div", { class: "grille", style: "margin-bottom:14px" }, X.constats()),
      ...section("", tuile("Joueurs différents", P().uniques, entier, P().uniquesAvant), tuile("Joueurs par jour", moy("DailyActiveUsers", false, true), entier, moy("DailyActiveUsers", true, true)),
        tuile("Reviennent le lendemain (D1)", retention("ForwardD1Retention"), pct, retention("ForwardD1Retention", true), { points: true }), tuile("Temps de jeu par joueur et par jour", moy("AveragePlayTimeMinutesPerDAU"), minutes, moy("AveragePlayTimeMinutesPerDAU", true)),
        tuile("Visites", cumul("Visits"), compact, cumul("Visits", true)), tuile("Heures jouées", cumul("TotalPlayTimeHours"), compact, cumul("TotalPlayTimeHours", true)),
        tuile("Robux gagnés", cumul("DailyRevenue"), compact, cumul("DailyRevenue", true)), tuile("Joueurs sur 30 jours", connus(tranche(D.jours.MonthlyActiveUsers)).at(-1) ?? null, entier, null, { note: "dernier chiffre connu" })),
      ...section("Au fil des jours", carteCourbe("Joueurs par jour", "", [{ nom: "Nouveaux", points: tranche(n.New, { compte: true }) ?? [] }, { nom: "Déjà venus", points: tranche(n.Returning, { compte: true }) ?? [] }], entier, { large: true }),
        carteCourbe("Visites par jour", "", [serie("Visites", "Visits", true)], entier), carteCourbe("Durée moyenne d'une session", "", [serie("Durée", "AverageSessionLengthMinutes")], minutes)),
      ...section("Qui joue", carteBarres("Pays", "", parts(P().pays, pays), entier), carteBarres("Appareils", "", parts(P().appareils), entier), carteBarres("Âge", "", parts(P().ages).sort((a, b) => (parseInt(a[0]) || 99) - (parseInt(b[0]) || 99)), entier), carteBarres("Genre", "", parts(P().genres), entier), carteBarres("Langue de Roblox", "", parts(P().langues), entier, { large: true })),
    ];
  }],
  direct: ["En direct", X.direct],
  temps: ["Temps de jeu", X.temps],
  parties: ["Parties", X.parties],
  retention: ["Rétention", () => {
    const t = lignes(P().premiereSession).map(([s, v]) => [Number(s), v]).sort((a, b) => a[0] - b[0]), base = t[0]?.[1];
    const reperes = [0, 30, 60, 120, 180, 300, 600, 900, 1200, 1800].filter((s) => t.some((r) => r[0] === s));
    return [
      ...section("", ...[["Le lendemain (D1)", "ForwardD1Retention"], ["Après 7 jours (D7)", "ForwardD7Retention"], ["Après 30 jours (D30)", "ForwardD30Retention"]].map(([nom, c]) => tuile(nom, retention(c), pct, retention(c, true), { points: true, note: "nouveaux joueurs qui reviennent" })),
        tuile("Fidélité (jour / mois)", moy("DauMauStickiness"), pct, moy("DauMauStickiness", true), { points: true })),
      ...section("Nouveaux joueurs", carteCourbe("Reviennent ce jour-là", "Selon le jour de leur première partie. Les derniers jours manquent : il faut attendre pour savoir.", [serie("D1", "ForwardD1Retention"), serie("D7", "ForwardD7Retention"), serie("D30", "ForwardD30Retention")], pct, { large: true }),
        cohortes(), carteBarres("Première session", "Nouveaux joueurs encore là après ce temps", reperes.map((s) => { const v = t.find((r) => r[0] === s)[1]; return [s === 0 ? "Au début" : s < 60 ? s + " s" : s / 60 + " min", v / base, [["Joueurs", entier(v)]]]; }), pct, { max: 1, large: true })),
    ];
  }],
  ...Object.fromEntries(["Niveau 1", "Niveau 2"].map((nom) => [nom, [nom, () => niveau(nom)]])),
  succes: ["Succès", () => D.jeu.niveaux.map((n) => {
    const joueurs = valeur(P().j_partie, n.nom);
    const l = n.succes.map((s) => ({ ...s, v: valeur(P().j_succes, n.nom, s.id) })).sort((a, b) => b.v - a.v);
    return section(`${n.nom} : ${n.titre}`, el("section", { class: "carte large" }, el("div", { class: "tete" }, el("p", { class: "petit" }, `${entier(joueurs)} joueurs ont lancé ce niveau. Débloqués pendant la période, du plus fréquent au plus rare.`)),
      tableau(["Succès", "Rang", "Joueurs", "Part"], l.map((s) => [el("span", {}, el("span", { class: "medaille", style: `background:var(--${s.palier})` }), s.nom), s.palier[0].toUpperCase() + s.palier.slice(1), entier(s.v), joueurs ? pct(s.v / joueurs) : "–"]))));
  }).flat()],
  decouverte: ["Découverte", () => {
    const j = valeur(P().j_session, "Menu"), etapes = [["Ouvrent le menu", j], ["Lancent le niveau 1", valeur(P().j_partie, "Niveau 1")], ["Finissent le niveau 1", valeur(P().j_fin, "Niveau 1", "Évasion")], ["Lancent le niveau 2", valeur(P().j_partie, "Niveau 2")], ["Finissent le niveau 2", valeur(P().j_fin, "Niveau 2", "Évasion")]];
    const R = [["Taux de clic (jouent après avoir vu le jeu)", "RFYPlayThroughRate", pct], ["Partis avant 1 min", "RFYDuration0To60", pct], ["Partis entre 1 et 3 min", "RFYDuration61To180", pct], ["Temps de jeu, 1er jour", "RFYD1Playtime", minutes], ["Temps de jeu, jours 2 à 7", "RFYD2To7Playtime", minutes], ["Jours joués, jours 2 à 7", "RFYD2To7PlayDays", nf(2).format], ["Jours joués, jours 8 à 28", "RFYD8To28PlayDays", nf(2).format], ["Jours joués avec un ami, 1er jour", "RFYD1CoplayDays", nf(2).format], ["Robux dépensés, 1er jour", "RFYD1RobuxSpend", robux]];
    return [
      ...section("", tuile("Vues du jeu sur Roblox", cumul("UniqueUsersWithImpressions"), compact, cumul("UniqueUsersWithImpressions", true), { note: "personnes par jour, additionnées" }), tuile("Vue → page du jeu", moy("ImpressionCVR"), pct, moy("ImpressionCVR", true), { points: true }), tuile("Page du jeu → partie", moy("ClickCVR"), pct, moy("ClickCVR", true), { points: true }), tuile("Vue → partie", moy("EndToEndCVR"), pct, moy("EndToEndCVR", true), { points: true })),
      ...section("D'où viennent les joueurs", carteBarres("Joueurs par origine", "", parts(P().sources), entier), carteBarres("Vues par origine", "", parts(P().vues), entier), carteCourbe("Vues par jour", "", [serie("Vues", "UniqueUsersWithImpressions", true)], compact, { large: true })),
      ...section("Parcours dans le jeu", carteBarres("Jusqu'où ils vont", "Joueurs différents", etapes.map(([n, v]) => [n, v, [["Part du menu", j ? pct(v / j) : "–"]]]), entier), carteBarres("Dans le menu", "Joueurs différents", lignes(P().j_menu).sort((a, b) => b[1] - a[1]).map(([n, v]) => [n, v, [["Nombre de fois", entier(valeur(P().n_menu, n))]]]), entier)),
      ...section("Ce que Roblox regarde pour recommander le jeu", el("section", { class: "carte large" }, tableau(["Signal", `${periode} derniers jours`, "Avant"], R.map(([n, c, f]) => { const a = moy(c), b = moy(c, true); return [n, a == null ? "–" : f(a), b == null ? "–" : f(b)]; })))),
    ];
  }],
  argent: ["Robux", () => [
    ...section("", tuile("Robux gagnés", cumul("DailyRevenue"), compact, cumul("DailyRevenue", true)), tuile("Acheteurs par jour", moy("PayingUsers", false, true), compact, moy("PayingUsers", true, true)), tuile("Joueurs qui achètent", moy("PayingUsersCVR"), pct, moy("PayingUsersCVR", true), { points: true }), tuile("Dépense par acheteur", moy("AverageRevenuePerPayingUser"), robux, moy("AverageRevenuePerPayingUser", true))),
    ...section("Détail", carteCourbe("Robux par jour", "", [serie("Robux", "DailyRevenue", true)], compact, { large: true }), carteBarres("Par produit", "Robux", parts(P().produits), compact), carteBarres("Retours grâce à la 4e vie", "Joueurs différents", lignes(P().j_revive), entier)),
    ...X.argent(),
  ]],
  technique: ["Technique", () => {
    const T = D.technique, s = (c) => (T[c] ?? []).slice(0, 4).map((x) => ({ nom: nommer(x.nom) || "Total", points: tranche(x.points) }));
    const rien = Object.values(T).every((v) => !v?.length);
    return [...X.technique(), el("h2", {}, "Mesures de Roblox"), rien && el("p", { class: "avis" }, "Roblox ne fournit pas encore ces mesures pour ce jeu. Elles apparaîtront ici toutes seules dès qu'il les donnera."),
      ...section("28 derniers jours au plus", carteCourbe("Joueurs en même temps (record du jour)", "", s("PeakConcurrentPlayers"), entier), carteCourbe("Plantages chez les joueurs", "Part des sessions", s("ClientCrashRate15m"), pct), carteCourbe("Images par seconde des joueurs", "", s("ClientFpsAvg"), entier), carteCourbe("Mémoire des joueurs", "Mo", s("ClientMemoryUsageAvg"), entier),
        carteCourbe("Vitesse des serveurs", "60 = parfait", s("ServerFrameRateAvg"), entier), carteCourbe("Mémoire des serveurs", "Mo", s("MemoryUsageAvg"), entier), carteCourbe("Plantages des serveurs", "", s("ServerCrashCount"), entier), carteCourbe("Signalements", "", [serie("Signalements", "TotalAbuseReports", true)], entier))];
  }],
};
function cohortes() {
  const jours = [1, 2, 3, 4, 5, 6, 7, 14, 21, 30], nouveaux = new Map(D.jours.NouveauxOuNon?.New ?? []), m = new Map();
  for (const [d, k, v] of D.cohortes) { if (v == null) continue; if (!m.has(d)) m.set(d, {}); m.get(d)[k] = v; }
  const dates = [...m.keys()].sort().reverse().slice(0, 28), cols = jours.filter((j) => dates.some((d) => m.get(d)[j] != null));
  if (!dates.length) return carte("Groupe par groupe", "Nouveaux joueurs de chaque jour, et combien reviennent ensuite", null, null, true);
  const haut = Math.max(0.01, ...dates.flatMap((d) => cols.map((c) => m.get(d)[c] ?? 0)));
  const t = tableau(["Première partie", "Nouveaux", ...cols.map((c) => "J+" + c)], dates.map((d) => [jourCourt(d), nouveaux.has(d) ? entier(nouveaux.get(d)) : "–", ...cols.map((c) => (m.get(d)[c] == null ? "" : pct(m.get(d)[c])))]));
  t.classList.add("chaleur");
  t.querySelectorAll("tbody tr").forEach((tr, i) => cols.forEach((c, k) => { const v = m.get(dates[i])[c]; if (v != null) tr.children[k + 2].style.background = `color-mix(in srgb, var(--s1) ${Math.round((v / haut) * 55)}%, var(--carte))`; }));
  return carte("Groupe par groupe", "Nouveaux joueurs de chaque jour, et combien reviennent ensuite (40 derniers jours)", t, null, true);
}
function niveau(nom) {
  const n = D.jeu.niveaux.find((x) => x.nom === nom), p = P();
  const joueurs = valeur(p.j_partie, nom), parties = valeur(p.n_partie, nom), morts = valeur(p.n_mort, nom), evades = valeur(p.j_fin, nom, "Évasion");
  const somme2 = (t) => somme(lignes(t, nom).map((r) => r[1]));
  const types = lignes(p.n_mortType, nom), nbTypes = somme(types.map((r) => r[1])), resultats = lignes(p.n_fin, nom), nbFins = somme(resultats.map((r) => r[1]));
  return [
    el("h2", {}, `${n.titre}, avec ${n.monstre}`),
    ...section("", tuile("Joueurs différents", joueurs, entier, null, { note: entier(parties) + " parties jouées, comptées par joueur" }), tuile("Ont réussi à s'échapper", joueurs ? evades / joueurs : null, pct, null, { note: entier(evades) + " joueurs" }),
      tuile("Durée d'une évasion", lignes(p.m_fin, nom, "Évasion")[0]?.[0] ?? null, minutes, null, { note: "en moyenne" }), tuile("Morts par partie", parties ? morts / parties : null, nf(1).format, null, { note: nbTypes ? pct(valeur(p.n_mortType, nom, "Poursuivi") / nbTypes) + " pendant une poursuite" : "" })),
    ...section("Déroulement", carteBarres("Étapes atteintes", "Part des joueurs du niveau. Beaucoup d'étapes se font dans l'ordre qu'on veut.", joueurs ? [...n.etapes.map((e) => { const v = valeur(p.j_objectif, nom, e); return [e, v / joueurs, [["Joueurs", entier(v)], ["Temps moyen", v ? minutes(valeur(p.m_objectif, nom, e)) : "–"]]]; }), ["Évasion", evades / joueurs, [["Joueurs", entier(evades)], ["Temps moyen", evades ? minutes(valeur(p.m_fin, nom, "Évasion")) : "–"]]]] : [], pct, { max: 1 }),
      carteBarres("Dernière étape avant de perdre ou de partir", "Là où les parties s'arrêtent", lignes(p.n_arret, nom).sort((a, b) => b[1] - a[1]).map(([e, v]) => [e, v, [["Part", pct(v / somme2(p.n_arret))]]]), entier),
      carteBarres("Comment finissent les parties", "", resultats.sort((a, b) => b[1] - a[1]).map(([r, v]) => [r, v, [["Part", pct(v / nbFins)], ["Durée moyenne", minutes(valeur(p.m_fin, nom, r))]]]), entier),
      carteBarres("Heure des morts", "Heure affichée dans le jeu", lignes(p.n_mortHeure, nom).sort((a, b) => parseInt(a[0]) - parseInt(b[0])), entier),
      carteBarres("Taille des équipes", "Joueurs présents au lancement", lignes(p.n_taille, nom).sort((a, b) => parseInt(a[0]) - parseInt(b[0])).map(([t, v]) => [t, v]), entier),
      carteBarres("Ce que font les joueurs", "Joueurs qui l'ont fait au moins une fois", lignes(p.j_action, nom).sort((a, b) => b[1] - a[1]).map(([a, v]) => [a, v, [["Nombre de fois", entier(valeur(p.s_action, nom, a))]]]), entier),
      carteCourbe("Par jour", "", [{ nom: "Parties", points: tranche(D.jours.JeuPartie?.[nom], { compte: true }) ?? [] }, { nom: "Morts", points: tranche(D.jours.JeuMort?.[nom], { compte: true }) ?? [] }], entier, { large: true })),
    ...X.niveau(nom),
  ];
}

// ── CADRE ────────────────────────────────────────────────────
function dessiner() {
  cacher();
  const moyenJour = moy("DailyActiveUsers", false, true) ?? 0;
  $("appli").replaceChildren(
    el("header", { class: "haut" }, el("h1", {}, D.jeu.nom), el("div", { class: "petit" }, "Mis à jour le " + new Date(Propres?.maj ?? D.maj).toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short" }) + " · ", el("button", { class: "lien", type: "button", onclick: () => { localStorage.removeItem(CLE_LOCALE); location.reload(); } }, "Se déconnecter"))),
    el("div", { class: "barre" }, el("nav", { class: "onglets", "aria-label": "Pages" }, Object.entries(PAGES).map(([k, [nom]]) => el("button", { type: "button", "aria-current": k === page ? "page" : null, onclick: () => { page = k; location.hash = encodeURIComponent(k); dessiner(); scrollTo(0, 0); } }, nom))),
      el("div", { class: "choix", role: "group", "aria-label": "Période" }, [7, 28, 90].map((n) => el("button", { type: "button", "aria-pressed": String(n === periode), onclick: () => { periode = n; dessiner(); } }, n + " jours")))),
    ...[D.demo && el("p", { class: "avis" }, "Démonstration : tous ces chiffres sont inventés."), !D.demo && moyenJour < 100 && el("p", { class: "avis" }, "Moins de 100 joueurs par jour : les pourcentages bougent beaucoup pour un seul joueur. À lire avec prudence.")].filter(Boolean),
    ...PAGES[page][1]().filter(Boolean));
}
const voulue = decodeURIComponent(location.hash.slice(1));
if (Object.hasOwn(PAGES, voulue)) page = voulue;
let largeur = innerWidth, attente;
addEventListener("resize", () => { clearTimeout(attente); attente = setTimeout(() => { if (D && innerWidth !== largeur) { largeur = innerWidth; dessiner(); } }, 200); });
const garde = localStorage.getItem(CLE_LOCALE);
if (garde) ouvrir(garde, false);
