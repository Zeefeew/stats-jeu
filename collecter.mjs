// collecter.mjs : lit les statistiques chez Roblox, les chiffre avec le mot de passe du site et écrit site/stats.enc.
// Lancé par GitHub (.github/workflows/stats.yml). Variables secrètes : ROBLOX_API_KEY, MOT_DE_PASSE.
// Rien de lisible n'est écrit sur le disque ni dans les journaux.
import { readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { webcrypto as crypto } from "node:crypto";

const JEU = JSON.parse(readFileSync(new URL("./jeu.json", import.meta.url), "utf8"));
const BASE = process.env.ROBLOX_API ?? "https://apis.roblox.com"; // changé seulement par test/
const CLE = process.env.ROBLOX_API_KEY?.trim();
const MOT_DE_PASSE = process.env.MOT_DE_PASSE;
const ITERATIONS = 600_000;
const JOUR = 86_400_000;

const stop = (m) => { console.error("ERREUR : " + m); process.exit(1); };
if (!CLE) stop("le secret ROBLOX_API_KEY est vide.");
if (!MOT_DE_PASSE || MOT_DE_PASSE.length < 14) stop("le secret MOT_DE_PASSE doit faire au moins 14 caractères.");

const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const minuit = Math.floor(Date.now() / JOUR) * JOUR;
const FIN = minuit + JOUR; // aujourd'hui compris
const iso = (t) => new Date(t).toISOString().slice(0, 19) + "Z";

// ── APPELS ───────────────────────────────────────────────────
let reprise = 0; // Roblox limite le rythme : après un refus 429, toutes les demandes attendent cette heure
async function appel(chemin, corps) {
  for (let essai = 0; ; essai++) {
    while (Date.now() < reprise) await pause(reprise - Date.now() + Math.random() * 500);
    let r, texte;
    try {
      r = await fetch(`${BASE}/analytics-query-api/${chemin}`, {
        method: corps ? "POST" : "GET",
        headers: { "x-api-key": CLE, "Content-Type": "application/json" },
        body: corps && JSON.stringify(corps),
        signal: AbortSignal.timeout(40_000),
      });
      texte = await r.text();
    } catch (e) {
      if (essai >= 4) throw new Error("réseau : " + e.message);
      await pause(1000 * 2 ** essai);
      continue;
    }
    if (r.status === 401 || r.status === 403) stop("Roblox refuse la clé. Vérifie la permission universe.analytics:read, le jeu choisi et la date d'expiration.");
    if (r.status === 429 && essai < 12) { reprise = Math.max(reprise, Date.now() + Math.min(60, Number(r.headers.get("retry-after")) || 5 * (essai + 1)) * 1000); continue; }
    if ([500, 502, 503, 504].includes(r.status) && essai < 5) { await pause(1500 * 2 ** essai); continue; }
    let j;
    try { j = JSON.parse(texte); } catch { throw new Error("réponse illisible (" + r.status + ")"); }
    if (j.error) throw new Error(j.error.message ?? "erreur " + r.status);
    if (!r.ok) throw new Error("erreur " + r.status);
    return j;
  }
}

const erreurs = {};
async function lire(nom, { metrique, pas = "OneDay", debut, fin = FIN, par, filtre, limite }) {
  const corps = { metric: metrique, granularity: pas, startTime: iso(debut), endTime: iso(fin) };
  if (par) corps.breakdown = par;
  if (filtre) corps.filter = filtre;
  if (limite) corps.limit = limite;
  try {
    let j = await appel(`v1/universes/${JEU.univers}/metrics`, corps);
    for (let i = 0; j.done === false && i < 40; i++) { await pause(1500); j = await appel(j.path); }
    if (j.done === false) throw new Error("réponse trop longue à venir");
    return (j.response?.values ?? []).map((s) => ({
      cles: s.breakdowns.map((b) => b.displayValue ?? b.value),
      points: s.dataPoints.map((p) => [p.time.slice(0, 10), p.status === "NotStatisticallySignificant" ? null : p.value]),
    }));
  } catch (e) {
    erreurs[nom] = e.message;
    return null;
  }
}
const total = (series) => series?.map((s) => [...s.cles, s.points[0]?.[1] ?? null]) ?? null;

// ── CE QU'ON DEMANDE ─────────────────────────────────────────
const taches = [];
const ajouter = (cible, cle, demande, forme) => taches.push(async () => { cible[cle] = forme(await lire(`${demande.metrique} ${demande.nom ?? ""}`.trim(), demande)); });
const serie = (s) => s?.[0]?.points ?? (s ? [] : null);

const jours = {}, technique = {}, cohortes = [], periodes = {};
const DEBUT = FIN - 180 * JOUR;
for (const m of ["DailyActiveUsers", "MonthlyActiveUsers", "DauMauStickiness", "Visits", "AveragePlayTimeMinutesPerDAU", "AverageSessionLengthMinutes", "TotalPlayTimeHours",
  "ForwardD1Retention", "ForwardD7Retention", "ForwardD30Retention",
  "DailyRevenue", "PayingUsers", "PayingUsersCVR", "AverageRevenuePerPayingUser", "AverageRevenuePerUser",
  "UniqueUsersWithImpressions", "UniqueUsersWithPlaySessions", "ImpressionCVR", "ClickCVR", "EndToEndCVR", "QualifiedEndToEndCVR",
  "RFYPlayThroughRate", "RFYDuration0To60", "RFYDuration61To180", "RFYD1Playtime", "RFYD2To7Playtime", "RFYD8To28Playtime", "RFYD2To7PlayDays", "RFYD8To28PlayDays",
  "RFYD1CoplayDays", "RFYD2To7CoplayDays", "RFYD1QualifiedPlaySessions", "RFYD1SpendDay", "RFYD1RobuxSpend", "TotalAbuseReports"]) ajouter(jours, m, { metrique: m, debut: DEBUT }, serie);
ajouter(jours, "NouveauxOuNon", { metrique: "DailyActiveUsers", nom: "nouveaux", debut: DEBUT, par: ["IsNewUser"] }, (s) => s && Object.fromEntries(s.map((x) => [x.cles[0], x.points])));

const evenement = (nom, ...plus) => [{ dimension: "CustomEventName", values: [nom], operation: "In" }, ...plus];
for (const e of ["Partie", "Mort", "Succes"]) ajouter(jours, "Jeu" + e, { metrique: "CustomEventCount", nom: e, debut: DEBUT, par: ["CustomField1"], filtre: evenement(e) }, (s) => s && Object.fromEntries(s.map((x) => [x.cles[0], x.points])));

// Performance : 28 jours au plus chez Roblox
for (const [m, par] of [["PeakConcurrentPlayers"], ["ClientCrashRate15m", ["Platform"]], ["ClientFpsAvg", ["Platform"]], ["ClientMemoryUsageAvg", ["Platform"]], ["ServerFrameRateAvg", ["Place"]], ["MemoryUsageAvg", ["Place"]], ["ServerCrashCount"]])
  ajouter(technique, m, { metrique: m, debut: FIN - 28 * JOUR, par }, (s) => s?.map((x) => ({ nom: x.cles[0] ?? "", points: x.points })) ?? null);

// Rétention par jour d'arrivée : 10 jours au plus par demande
for (let i = 0; i < 4; i++) {
  const fin = FIN - i * 10 * JOUR;
  ajouter(cohortes, i, { metrique: "DailyCohortRetention", nom: "bloc " + i, debut: fin - 10 * JOUR, fin, par: ["CohortDay"] }, (s) => s?.flatMap((x) => x.points.map(([d, v]) => [d, Number(x.cles[0]), v])) ?? []);
}

for (const n of [7, 28, 90]) {
  const p = (periodes[n] = {}), debut = FIN - n * JOUR;
  const demander = (cle, metrique, par, filtre, limite) => ajouter(p, cle, { metrique, nom: `${cle} ${n} j`, pas: "None", debut, par, filtre, limite }, total);
  const nombre = (s) => (s ? s[0]?.points[0]?.[1] ?? 0 : null);
  ajouter(p, "uniques", { metrique: "DailyActiveUsers", nom: `uniques ${n} j`, pas: "None", debut }, nombre);
  ajouter(p, "uniquesAvant", { metrique: "DailyActiveUsers", nom: `uniques avant ${n} j`, pas: "None", debut: debut - n * JOUR, fin: debut }, nombre);
  demander("pays", "DailyActiveUsers", ["Country"], null, 12);
  demander("appareils", "DailyActiveUsers", ["Platform"]);
  demander("ages", "DailyActiveUsers", ["AgeGroupV2"]);
  demander("genres", "DailyActiveUsers", ["Gender"]);
  demander("langues", "DailyActiveUsers", ["Locale"], null, 10);
  demander("sources", "UniqueUsersWithPlaySessions", ["AcquisitionSource"]);
  demander("vues", "UniqueUsersWithImpressions", ["AcquisitionSource"]);
  demander("premiereSession", "TotalSessionsEndedInBucket", ["SessionTimeBucket"]);
  demander("produits", "ItemMonetizationRevenue", ["ProductKey"], null, 20);
  // Événements du jeu : j_... = joueurs différents, n_... = nombre de fois, m_... = moyenne, s_... = somme
  const [f1, f2, f3] = ["CustomField1", "CustomField2", "CustomField3"];
  demander("j_session", "CustomEventCountUser", [f1], evenement("Session"));
  demander("j_partie", "CustomEventCountUser", [f1], evenement("Partie"));
  demander("n_partie", "CustomEventCount", [f1], evenement("Partie"));
  demander("n_taille", "CustomEventCount", [f1, f2], evenement("Partie"));
  demander("j_objectif", "CustomEventCountUser", [f1, f2], evenement("Objectif"));
  demander("m_objectif", "CustomEventAvgValue", [f1, f2], evenement("Objectif"));
  demander("n_mort", "CustomEventCount", [f1], evenement("Mort"));
  demander("j_mort", "CustomEventCountUser", [f1], evenement("Mort"));
  demander("n_mortHeure", "CustomEventCount", [f1, f2], evenement("Mort"));
  demander("n_mortType", "CustomEventCount", [f1, f3], evenement("Mort"));
  demander("j_revive", "CustomEventCountUser", [f1], evenement("Revive"));
  demander("n_fin", "CustomEventCount", [f1, f2], evenement("Fin"));
  demander("j_fin", "CustomEventCountUser", [f1, f2], evenement("Fin"));
  demander("m_fin", "CustomEventAvgValue", [f1, f2], evenement("Fin"));
  demander("n_arret", "CustomEventCount", [f1, f3], evenement("Fin", { dimension: f2, values: ["Évasion"], operation: "NotIn" }));
  demander("j_action", "CustomEventCountUser", [f1, f2], evenement("Action"));
  demander("s_action", "CustomEventSumValue", [f1, f2], evenement("Action"));
  demander("j_succes", "CustomEventCountUser", [f1, f2], evenement("Succes"));
  demander("j_menu", "CustomEventCountUser", [f1], evenement("Menu"));
  demander("n_menu", "CustomEventCount", [f1], evenement("Menu"));
}

// ── C'EST PARTI ──────────────────────────────────────────────
const nb = taches.length;
await Promise.all(Array.from({ length: 2 }, async () => { while (taches.length) { await taches.shift()(); await pause(400); } }));
const rates = Object.keys(erreurs).length;
console.log(`${nb - rates} statistiques lues sur ${nb}.`);
for (const [nom, m] of Object.entries(erreurs)) console.log(`  Refusé : ${nom} : ${m.replaceAll(String(JEU.univers), "…")}`);
if (rates > nb * 0.6) stop("trop de statistiques manquent : l'ancienne version du site est gardée.");

const clair = JSON.stringify({ maj: new Date().toISOString(), fin: iso(minuit).slice(0, 10), demo: !!process.env.DEMO, jeu: JEU, jours, technique, cohortes: cohortes.flat(), periodes, erreurs });

// ── CHIFFREMENT : AES-256-GCM, clé tirée du mot de passe (PBKDF2) ──
const sel = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
const brut = await crypto.subtle.importKey("raw", new TextEncoder().encode(MOT_DE_PASSE), "PBKDF2", false, ["deriveKey"]);
const cle = await crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt: sel, iterations: ITERATIONS }, brut, { name: "AES-GCM", length: 256 }, false, ["encrypt"]);
const chiffre = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, cle, gzipSync(clair));
const b64 = (x) => Buffer.from(x).toString("base64");
writeFileSync(new URL("./site/stats.enc", import.meta.url), JSON.stringify({ v: 1, iterations: ITERATIONS, sel: b64(sel), iv: b64(iv), donnees: b64(chiffre) }));
console.log("site/stats.enc écrit (chiffré).");
