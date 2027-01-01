// Chiffrement des fichiers du site : AES-256-GCM, clé tirée du mot de passe (PBKDF2). `maj` reste lisible : l'heure de la mise à jour.
import { writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { webcrypto as crypto } from "node:crypto";
const ITERATIONS = 600_000;
export const stop = (m) => { console.error("ERREUR : " + m); process.exit(1); };
export function motDePasse() {
  const m = process.env.MOT_DE_PASSE;
  if (!m || m.length < 14) stop("le secret MOT_DE_PASSE doit faire au moins 14 caractères.");
  return m;
}
export async function chiffrer(objet, nom) {
  const sel = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const brut = await crypto.subtle.importKey("raw", new TextEncoder().encode(motDePasse()), "PBKDF2", false, ["deriveKey"]);
  const cle = await crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt: sel, iterations: ITERATIONS }, brut, { name: "AES-GCM", length: 256 }, false, ["encrypt"]);
  const chiffre = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, cle, gzipSync(JSON.stringify(objet)));
  const b64 = (x) => Buffer.from(x).toString("base64");
  writeFileSync(new URL("./site/" + nom, import.meta.url), JSON.stringify({ v: 1, maj: new Date().toISOString(), iterations: ITERATIONS, sel: b64(sel), iv: b64(iv), donnees: b64(chiffre) }));
  console.log(`site/${nom} écrit (chiffré).`);
}
