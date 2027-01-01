// propres.mjs : lit les paquets du jeu (dépôt privé stats-jeu-donnees, récupéré dans donnees/), les analyse et écrit site/propres.enc (chiffré).
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { analyser } from "./analyse.mjs";
import { chiffrer } from "./chiffrer.mjs";
const JEU = JSON.parse(readFileSync(new URL("./jeu.json", import.meta.url), "utf8"));
const dossier = join(process.argv[2] ?? "donnees", "brut"), limite = new Date(Date.now() - 181 * 864e5).toISOString().slice(0, 10); // 2 périodes de 90 jours
const lots = [];
let illisibles = 0;
if (existsSync(dossier)) for (const jour of readdirSync(dossier)) {
  if (jour < limite) continue;
  for (const f of readdirSync(join(dossier, jour))) { try { lots.push(JSON.parse(readFileSync(join(dossier, jour, f), "utf8"))); } catch { illisibles++; } }
}
const r = analyser(lots, JEU);
console.log(`${lots.length} paquets, ${r.evenements} événements${illisibles ? `, ${illisibles} illisibles` : ""}.`);
await chiffrer({ ...r, demo: !!process.env.DEMO, direct: process.env.DIRECT_CLE?.trim() || null, depot: "Zeefeew/stats-jeu-donnees" }, "propres.enc");
