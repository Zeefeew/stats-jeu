// Faux Roblox : répond comme l'API avec des chiffres INVENTÉS, pour tester la chaîne sans clé.
//   node test/faux-roblox.mjs            puis, dans un autre terminal :
//   DEMO=1 ROBLOX_API=http://127.0.0.1:8799 ROBLOX_API_KEY=x MOT_DE_PASSE=motdepassedetest node collecter.mjs
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
const JEU = JSON.parse(readFileSync(new URL("../jeu.json", import.meta.url)));
const hasard = (t) => { let h = 7; for (const c of t) h = (h * 31 + c.charCodeAt(0)) >>> 0; return ((h * 2654435761) >>> 0) / 2 ** 32; };
const moyen = { DailyActiveUsers: 900, MonthlyActiveUsers: 9000, DauMauStickiness: .1, Visits: 1600, AveragePlayTimeMinutesPerDAU: 21, AverageSessionLengthMinutes: 12, TotalPlayTimeHours: 320, ForwardD1Retention: .14, ForwardD7Retention: .04, ForwardD30Retention: .012, DailyRevenue: 700, PayingUsers: 19, PayingUsersCVR: .021, AverageRevenuePerPayingUser: 36, AverageRevenuePerUser: .8, UniqueUsersWithImpressions: 21000, UniqueUsersWithPlaySessions: 640, ImpressionCVR: .05, ClickCVR: .4, EndToEndCVR: .03, QualifiedEndToEndCVR: .022 };
const valeurs = {
  Country: { FR: 30, US: 25, BR: 12, PH: 9, GB: 7, DE: 5, PT: 3 }, Platform: { Phone: 55, Computer: 30, Tablet: 10, Console: 5 }, AgeGroupV2: { "9-12": 30, "13-15": 30, "16-17": 20, "18+": 20 }, Gender: { Male: 60, Female: 30, Unknown: 10 },
  Locale: { "fr-fr": 30, "en-us": 45, "pt-br": 15 }, AcquisitionSource: { HomeRecommendation: 45, Search: 20, Friends: 15, ContinueToPlay: 12, Others: 8 }, IsNewUser: { New: 65, Returning: 35 }, ProductKey: { "4e vie": 100 }, Place: { "Niveau 1": 50, "Niveau 2": 40 },
  SessionTimeBucket: Object.fromEntries([...Array(41)].map((_, i) => [i * 30, Math.round(100 * Math.exp(-i / 14))])),
};
const niveaux = { "Niveau 1": 62, "Niveau 2": 31 };
function jeu(nom, dims) {
  if (nom === "Session") return { Menu: 100, ...niveaux };
  if (nom === "Menu") return { "Partie en groupe créée": 40, "Partie solo créée": 55, "Partie rejointe": 30, "Page des succès ouverte": 25, "Récompense du jour prise": 70 };
  const o = {};
  JEU.niveaux.forEach((n) => {
    const p = niveaux[n.nom], k = dims[1];
    const l = { Objectif: Object.fromEntries(n.etapes.map((e, i) => [e, 90 * .84 ** i])), Succes: Object.fromEntries(n.succes.slice(0, -2).map((s) => [s.id, { bronze: 45, argent: 16, or: 3, platine: .2 }[s.palier] * (.6 + hasard(s.id))])),
      Partie: { "1 joueur": 50, "2 joueurs": 28, "3 joueurs": 9, "4 joueurs": 13 }, Action: { Poursuite: 90, "Caché dans un casier": 60, "Caméras regardées": 75, "Planche clouée": 35, "Chute dans une flaque": 28 } }[nom]
      ?? (k === "CustomField3" ? (nom === "Mort" ? { Poursuivi: 80, Surpris: 20 } : Object.fromEntries(["Aucune étape", ...n.etapes].map((e, i) => [e, 40 * .7 ** i]))) : nom === "Mort" ? { "0 h": 30, "1 h": 45, "2 h": 38, "3 h": 20, "4 h": 12, "5 h": 9 } : { "Évasion": 14, "Plus de vies": 38, "Parti en cours de partie": 40, "Écrasé après 6 h": 8 });
    if (dims.length < 2) o[n.nom] = p; else for (const [c, v] of Object.entries(l)) o[n.nom + "|" + c] = v * p / 100;
  });
  return o;
}
let demandes = 0;
createServer(async (q, r) => {
  let t = ""; for await (const c of q) t += c;
  const d = JSON.parse(t || "{}"), J = 864e5;
  const rep = (code, x) => { r.writeHead(code, { "Content-Type": "application/json" }); r.end(JSON.stringify(x)); };
  if (++demandes % 40 === 0) { r.writeHead(429, { "retry-after": "1" }); return r.end(); } // trop vite
  if (d.metric === "ClientFpsAvg") return rep(400, { done: true, error: { code: 2001, message: "Query is not available for Universe with id " + JEU.univers } }); // comme le vrai, pour un petit jeu
  const debut = Date.parse(d.startTime), fin = Math.min(Date.parse(d.endTime), Date.now()), nj = Math.round((fin - debut) / J);
  const nom = d.filter?.find((f) => f.dimension === "CustomEventName")?.values[0];
  const parts = nom ? (d.breakdown ? jeu(nom, d.breakdown) : { "": 100 }) : d.breakdown?.[0] === "CohortDay" ? Object.fromEntries([...Array(30)].map((_, i) => [i + 1, 1])) : d.breakdown ? valeurs[d.breakdown[0]] : { "": 100 };
  const seul = d.granularity === "None";
  const unite = /RFY.*(0To60|61To180|Rate)/.test(d.metric) ? .2 : /CVR|Retention|Stickiness|Rate/.test(d.metric) ? .05 : 60;
  const base = nom ? 420 : moyen[d.metric] ?? unite;
  const values = Object.entries(parts).map(([c, poids]) => {
    const point = (t) => {
      const jour = (Date.now() - t) / J, h = .85 + .3 * hasard(d.metric + c + t);
      if (d.metric === "DailyCohortRetention") return .16 * Number(c) ** -.75 * h;
      return base * (/Rate|CVR|Retention|Length|PerDAU|Avg/.test(d.metric) && !nom ? 1 : (seul ? nj * .4 : 1) * (1.15 - jour / 260) * poids / 100) * h;
    };
    const arrondi = (v) => /Avg|Length|PerDAU|PerUser|PerPaying/.test(d.metric) ? Math.round(v * 10) / 10 : base >= 5 ? Math.round(v) : v;
    let pts = seul ? [[debut, arrondi(d.metric === "CustomEventAvgValue" ? 3 + 14 * hasard(c) : point(debut + nj * J / 2))]] : [...Array(nj)].map((_, i) => [debut + i * J, arrondi(point(debut + i * J))]);
    if (d.metric === "DailyCohortRetention") pts = pts.filter(([t]) => t + (Number(c) + 1) * J < Date.now());
    return { breakdowns: d.breakdown ? c.split("|").map((v, i) => ({ dimension: d.breakdown[i], value: v })) : [], dataPoints: pts.map(([t, v]) => ({ time: new Date(t).toISOString(), value: v })) };
  });
  rep(200, { path: "x", done: true, response: { values } });
}).listen(8799, "127.0.0.1", () => console.log("Faux Roblox sur http://127.0.0.1:8799"));
