// Pages tirées de nos propres statistiques (propres.enc) : en direct, temps de jeu, parties, et compléments des autres pages.
// outils : les fonctions de dessin de app.js. R() = les chiffres, N() = ceux de la période choisie.
export function pagesPropres(o) {
  const { el, carte, carteBarres, carteCourbe, tuile, tableau, section, entier, pct, minutes, nf, montrer, cacher, tranche, pays } = o;
  const R = () => o.propres(), N = () => R()?.periodes[o.periode()];
  const attente = () => el("p", { class: "avis" }, "Nos propres stats n'ont encore rien reçu. Elles arrivent dès que les 3 places sont publiées et que le jeu a son jeton GitHub (voir le README du site).");
  const pret = () => R()?.evenements > 0;
  const dateHeure = (t) => new Date(t * 1000).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const par = (l, v) => l.map(([n, x, ...r]) => [n, x, v?.(x, ...r)]);

  // ── À REGARDER EN PREMIER : des constats, seulement quand il y a assez de joueurs ──
  function constats() {
    const t = N()?.temps, sortie = [];
    if (!t) return null;
    const dire = (poids, titre, texte) => sortie.push([poids, titre, texte]), MIN = 20;
    if (t.survie?.sur >= MIN) {
      const p = t.survie.points, chute = p.slice(1).map(([s, v], i) => [p[i][0], s, p[i][1] - v]).sort((a, b) => b[2] / (b[1] - b[0]) - a[2] / (a[1] - a[0]))[0];
      if (chute[2] > 0.08) dire(chute[2], `${pct(chute[2])} des ${t.survie.nouveaux ? "nouveaux joueurs" : "joueurs"} partent entre ${chute[0]} et ${chute[1]} min`, "C'est le moment où ils partent le plus vite.");
    }
    const total = t.departs.reduce((a, d) => a + d[1], 0), pire = t.departs.find((d) => !["Après une évasion", "Dans le menu, après avoir joué"].includes(d[0]));
    if (total >= MIN && pire && pire[1] / total > 0.15) dire(pire[1] / total, `${pct(pire[1] / total)} des départs : « ${pire[0].toLowerCase()} »`, `Ces visites durent ${minutes(pire[2] ?? 0)} (médiane).`);
    if (t.nouveaux >= MIN && t.sansJouer > 0.2) dire(t.sansJouer, `${pct(t.sansJouer)} des nouveaux ne lancent jamais de partie`, "Le chemin entre l'arrivée au menu et le début d'une partie est peut-être trop long ou pas clair.");
    const seg = (n) => t.segments.find((s) => s[0] === n), A = seg("À plusieurs"), S = seg("Seul");
    if (A?.[2] >= MIN && S?.[2] >= MIN && A[3] > S[3] * 1.25) dire(0.3, `À plusieurs, on reste ${minutes(A[3])} contre ${minutes(S[3])} seul`, "Aider à trouver une équipe peut allonger les visites.");
    for (const [nom, a] of N().technique.appareils) if (a.joueurs >= 10 && a.lent > 0.25) dire(a.lent, `Sur ${nom.toLowerCase()}, le jeu passe sous 30 images/s ${pct(a.lent)} du temps`, `${entier(a.joueurs)} joueurs mesurés.`);
    for (const [nom, n] of Object.entries(N().niveaux)) { const e = n.attentes.filter((x) => x[2] >= 10).sort((a, b) => b[1] - a[1])[0]; if (e?.[1] >= 4) dire(0.25, `${nom} : ${minutes(e[1])} avant « ${e[0]} »`, "C'est l'étape qui prend le plus de temps après la précédente."); }
    const err = N().technique.erreurs[0];
    if (err?.fois >= 20) dire(0.2, `Une erreur de script est arrivée ${entier(err.fois)} fois`, err.message);
    sortie.sort((a, b) => b[0] - a[0]);
    return el("section", { class: "carte large" }, el("div", { class: "tete" }, el("div", {}, el("h3", {}, "À regarder en premier"), el("p", { class: "petit" }, `Trouvé automatiquement dans ${entier(t.visites)} visites`))),
      sortie.length ? el("ol", { class: "constats" }, sortie.slice(0, 5).map(([, a, b]) => el("li", {}, el("b", {}, a), el("div", { class: "petit" }, b)))) : el("div", { class: "vide" }, "Rien de net pour l'instant, ou pas encore assez de joueurs (20 visites au moins)."));
  }

  // ── TEMPS DE JEU ───────────────────────────────────────────
  function temps() {
    if (!pret()) return [attente()];
    const t = N().temps, a = N().avant ?? {}, nbD = t.departs.reduce((x, d) => x + d[1], 0), J = R().jours, groupes = [...new Set(t.segments.map((s) => s[1]))];
    return [
      ...section("", tuile("Durée d'une visite", t.mediane, minutes, a.mediane), tuile("Première visite", t.medianeNouveaux, minutes, a.medianeNouveaux), tuile("Parties par visite", t.parties, nf(1).format, a.parties), tuile("Reviennent le lendemain", t.lendemain, pct, a.lendemain, { points: true, note: t.lendemainSur ? `sur ${entier(t.lendemainSur)} nouveaux joueurs` : "pas encore assez de recul" })),
      el("p", { class: "petit" }, "Une visite = tout le temps passé à la suite, menu et niveaux compris. Durées médianes : la moitié des visites dure plus, l'autre moins. « Nouveau » veut dire jamais vu depuis l'installation de ces stats."),
      ...section("Pourquoi ils partent", carteBarres("Ce qui se passait juste avant le départ", "Part des visites", t.departs.map(([r, n, d, neufs]) => [r, n / nbD, [["Visites", entier(n)], ["Dont nouveaux joueurs", entier(neufs)], ["Durée de la visite", d == null ? "–" : minutes(d)]]]), pct, { large: true }),
        carteBarres("Encore là après…", t.survie ? `${t.survie.nouveaux ? "Première visite des nouveaux joueurs" : "Toutes les visites"}, ${entier(t.survie.sur)} en tout` : "", (t.survie?.points ?? []).map(([s, v]) => [s ? s + " min" : "Au début", v]), pct, { max: 1 }),
        carteBarres("Heure d'arrivée", "Heure de Paris", t.heures.map((n, h) => [h + " h", n]), entier)),
      ...section("Qui reste le plus longtemps", ...groupes.map((g) => carteBarres(g, "Durée médiane d'une visite", t.segments.filter((s) => s[1] === g).map((s) => [s[0], s[3], [["Visites", entier(s[2])]]]), minutes))),
      el("p", { class: "petit" }, "Ces écarts montrent ce qui va ensemble, pas forcément la cause."),
      ...section("Au fil des jours", carteCourbe("Durée d'une visite", "Médiane", [{ nom: "Nouveaux", points: tranche(J.nouveaux) ?? [] }, { nom: "Déjà venus", points: tranche(J.revenus) ?? [] }], minutes, { large: true })),
      ...section("Version par version", el("section", { class: "carte large" }, el("div", { class: "tete" }, el("p", { class: "petit" }, "Chaque publication du jeu, pour voir si une mise à jour a aidé. Toutes les dates.")),
        tableau(["Version", "En ligne depuis", "Sessions", "Durée médiane", "Évasions", "Morts par partie", "Erreurs"], R().versions.map((v) => [`${v.lieu} v${v.ver}`, dateHeure(v.depuis), entier(v.sessions), v.duree == null ? "–" : minutes(v.duree), v.evasions == null ? "–" : pct(v.evasions), v.morts == null ? "–" : nf(1).format(v.morts), entier(v.erreurs)])))),
    ];
  }

  // ── PARTIES ────────────────────────────────────────────────
  function parties() {
    if (!pret()) return [attente()];
    return [el("h2", {}, "Dernières parties"), el("p", { class: "petit" }, "Chaque joueur a un code au hasard : aucun pseudo n'est enregistré."),
      ...R().parties.map((p) => {
        const evade = p.resultats.includes("Évasion"), nom = (i) => (i == null ? "Équipe" : p.joueurs[i][0]);
        return el("details", { class: "carte partie" }, el("summary", {}, el("b", {}, p.lieu), ` · ${dateHeure(p.debut)} · ${p.joueurs.length} joueur${p.joueurs.length > 1 ? "s" : ""} · ${minutes(p.duree)} · `, el("span", { class: evade ? "bien" : "" }, p.enCours ? "En cours" : evade ? "Évasion" : p.resultats.find(Boolean) ?? "Interrompue")),
          el("p", { class: "petit" }, p.joueurs.map(([c, a, neuf]) => `${c} (${[a, neuf && "nouveau"].filter(Boolean).join(", ") || "appareil inconnu"})`).join(" · ")),
          el("ol", { class: "fil" }, p.ev.map(([m, quoi, qui, texte]) => el("li", {}, el("span", { class: "nb" }, minutes(m)), el("b", {}, quoi), el("span", {}, `${qui == null ? "" : nom(qui) + " : "}${texte}`)))));
      }), !R().parties.length && el("p", { class: "avis" }, "Aucune partie pour l'instant.")];
  }

  // ── CARTE D'UN NIVEAU ──────────────────────────────────────
  const MODES = [["Temps passé", 3, "var(--s1)", (v) => minutes(v / 60)], ["Morts", 4, "var(--mal)", entier], ["Poursuites", 5, "var(--s2)", (v) => entier(v) + " relevés"]];
  function carteNiveau(n) {
    const etages = [...new Set(n.carte.map((c) => c[0]))];
    let etage = etages[0], mode = 0;
    const boite = el("div", {});
    const choix = (l, i, fn) => el("div", { class: "choix" }, l.map((x, k) => el("button", { type: "button", "aria-pressed": String(k === i), onclick: () => { fn(k); dessin(); } }, x)));
    function dessin() {
      const l = n.carte.filter((c) => c[0] === etage), [nom, k, couleur, f] = MODES[mode], xs = l.map((c) => c[1]), zs = l.map((c) => c[2]);
      const x0 = Math.min(...xs), z0 = Math.min(...zs), W = Math.max(...xs) - x0 + n.case, H = Math.max(...zs) - z0 + n.case, haut = Math.max(1, ...l.map((c) => c[k]));
      const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": `${nom}, ${etage}`, class: "plan", onpointerleave: cacher });
      for (const c of l) svg.append(el("rect", { x: c[1] - x0, y: c[2] - z0, width: n.case - 0.3, height: n.case - 0.3, rx: 0.5, fill: c[k] ? `color-mix(in srgb, ${couleur} ${Math.round(18 + 82 * Math.sqrt(c[k] / haut))}%, var(--carte))` : "var(--piste)", onpointermove: (e) => montrer(e, etage, MODES.map((m) => [m[0], m[3](c[m[1]])])) }));
      boite.replaceChildren(el("div", { class: "reglages" }, choix(MODES.map((m) => m[0]), mode, (i) => { mode = i; }), etages.length > 1 && choix(etages, etages.indexOf(etage), (i) => { etage = etages[i]; })), svg);
    }
    if (n.carte.length) dessin();
    return carte("Carte vue de dessus", "Seuls les endroits visités sont dessinés. Plus c'est foncé ou vif, plus il y en a.", n.carte.length ? boite : null, null, true);
  }
  function niveau(nom) {
    const n = N()?.niveaux[nom];
    if (!n?.parties) return [];
    return section("Nos mesures", tuile("Première mort", n.premiereMort, minutes, null, { note: "après le début, médiane" }), tuile("Durée d'une poursuite", n.chasseDuree == null ? null : n.chasseDuree / 60, minutes, null, { note: entier(n.chasses) + " poursuites" }), tuile("Poursuites semées", n.semees, pct, null, { note: "sans mourir" }), tuile("Joueurs suivis", n.parties, entier, null, { note: "un par joueur et par partie" }),
      carteNiveau(n), carteBarres("Temps avant chaque étape", "Depuis l'étape d'avant, médiane. Les plus longues sont celles où l'on cherche.", par([...n.attentes].sort((a, b) => b[1] - a[1]), (_, k) => [["Mesures", entier(k)]]), minutes, { large: true }));
  }

  // ── TECHNIQUE ET ARGENT ────────────────────────────────────
  function technique() {
    if (!pret()) return [attente()];
    const t = N().technique, lignes = (l) => l.map(([a, x]) => [a, entier(x.joueurs), entier(x.ips), pct(x.lent), entier(x.ping) + " ms", entier(x.memoire) + " Mo"]), tetes = (x) => [x, "Joueurs", "Images/s", "Sous 30 images/s", "Ping", "Mémoire"];
    return [...section("Nos mesures", el("section", { class: "carte" }, el("h3", {}, "Par appareil"), tableau(tetes("Appareil"), lignes(t.appareils))), el("section", { class: "carte" }, el("h3", {}, "Par lieu"), tableau(tetes("Lieu"), lignes(t.lieux))),
      carteCourbe("Joueurs en même temps", "Record de chaque jour", [{ nom: "Joueurs", points: tranche(R().jours.simultanes) ?? [] }], entier), el("section", { class: "carte" }, el("h3", {}, "Serveurs"), tableau(["Lieu", "Images/s (60 = parfait)", "Mémoire", "Joueurs au plus"], t.serveurs.map(([l, i, m, j]) => [l, nf(0).format(i), entier(m) + " Mo", entier(j)]))),
      el("section", { class: "carte large" }, el("div", { class: "tete" }, el("div", {}, el("h3", {}, "Erreurs de script"), el("p", { class: "petit" }, "Les plus fréquentes en premier"))), t.erreurs.length ? tableau(["Message", "Où", "Fois", "Dernière", "Version"], t.erreurs.map((e) => [el("code", {}, e.message), `${e.ou}, ${e.lieux.join(", ")}`, entier(e.fois), dateHeure(e.dernier), "v" + e.ver])) : el("div", { class: "vide" }, "Aucune erreur sur la période.")))];
  }
  function argent() {
    if (!pret()) return [];
    const a = N().argent;
    return section("Nos mesures", tuile("Pièces gagnées par joueur", a.joueurs ? a.gagne / a.joueurs : null, entier), tuile("Pièces dépensées par joueur", a.joueurs ? a.depense / a.joueurs : null, entier, null, { note: a.gagne ? pct(a.depense / a.gagne) + " de ce qui est gagné" : "" }),
      carteBarres("Fenêtres d'achat en Robux", "Acheté après avoir ouvert la fenêtre", a.fenetres.map(([p, n, k]) => [p, k / n, [["Ouvertes", entier(n)], ["Achetées", entier(k)]]]), pct, { max: 1 }), carteBarres("Objets les plus achetés en pièces", "", a.articles, entier));
  }

  // ── EN DIRECT : lu dans le dépôt privé, sans passer par la mise à jour du site ──
  let minuteur, gardes = new Map();
  async function github(chemin, brut) {
    const r = await fetch(`https://api.github.com/repos/${R().depot}/${chemin}`, { cache: "no-store", headers: { authorization: "Bearer " + R().direct, accept: brut ? "application/vnd.github.raw+json" : "application/vnd.github+json" } });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(r.status === 401 ? "Le jeton de lecture a expiré ou n'est plus valable." : "GitHub ne répond pas (" + r.status + ").");
    return r.json();
  }
  async function lireDirect() {
    const mtn = Date.now() / 1000, jours = [...new Set([mtn, mtn - 1200].map((t) => new Date(t * 1000).toISOString().slice(0, 10)))], chemins = [];
    for (const j of jours) for (const f of (await github("git/trees/" + encodeURIComponent("main:brut/" + j)))?.tree ?? []) if (mtn - parseInt(f.path) < 1200) chemins.push(`brut/${j}/${f.path}`);
    const recents = chemins.sort().slice(-80);
    const lots = await Promise.all(recents.map(async (c) => { if (!gardes.has(c)) gardes.set(c, await github("contents/" + c, true)); return gardes.get(c); }));
    gardes = new Map(recents.map((c) => [c, gardes.get(c)]));
    const serveurs = new Map();
    for (const l of lots.filter(Boolean).sort((a, b) => a.t - b.t)) serveurs.set(l.s, l);
    const vivants = [...serveurs.values()].filter((l) => !l.fin && mtn - l.t < (l.l === "Menu" ? 420 : 300) && l.etat.joueurs?.length);
    const fil = lots.filter(Boolean).flatMap((l) => l.ev.filter((e) => ["Partie", "Objectif", "Mort", "Fin", "Revive", "Succes", "Fenetre", "Menu", "Arrivee"].includes(e[1]) && !(e[1] === "Arrivee" && e[3] !== 1)).map((e) => [e, l.l])).sort((a, b) => b[0][0] - a[0][0]).slice(0, 60);
    return { vivants, fil };
  }
  const RACONTER = { Partie: () => "commence une partie", Objectif: (e) => "étape : " + e[5], Mort: (e) => `meurt (${String(e[6]).toLowerCase()})`, Fin: (e) => "fin : " + String(e[5]).toLowerCase(), Revive: () => "utilise une 4e vie", Succes: (e) => "débloque un succès", Fenetre: (e) => `${e[3] === 1 ? "achète" : "ferme la fenêtre d'achat de"} ${e[4]}`, Menu: (e) => String(e[4]).toLowerCase(), Arrivee: () => "découvre le jeu" };
  function direct() {
    if (!R()?.direct) return [el("p", { class: "avis" }, "Le direct n'est pas encore activé : il manque le secret DIRECT_CLE sur GitHub (voir le README du site).")];
    const boite = el("div", {}, el("p", { class: "petit" }, "Chargement…"));
    const tourner = async () => {
      if (!boite.isConnected) return clearInterval(minuteur);
      if (document.hidden) return;
      try {
        const { vivants, fil } = await lireDirect(), total = vivants.reduce((a, l) => a + l.etat.joueurs.length, 0);
        boite.replaceChildren(...section("", tuile("Joueurs en ce moment", total, entier, null, { note: "vus au dernier envoi" }), tuile("Dans le menu", vivants.filter((l) => l.l === "Menu").reduce((a, l) => a + l.etat.joueurs.length, 0), entier), tuile("Parties en cours", vivants.filter((l) => l.l !== "Menu").length, entier), tuile("Actualisé à", Date.now(), (v) => new Date(v).toLocaleTimeString("fr-FR"), null, { note: "toutes les minutes" })),
          ...section("Serveurs ouverts", el("section", { class: "carte large" }, vivants.length ? tableau(["Lieu", "Joueurs", "Dernière étape", "Le plus ancien est là depuis", "Dernier envoi"], vivants.map((l) => [l.l, entier(l.etat.joueurs.length), l.etat.etape ?? "–", minutes(Math.max(...l.etat.joueurs.map((j) => j.t)) / 60), new Date(l.t * 1000).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })])) : el("div", { class: "vide" }, "Personne en ce moment."))),
          ...section("20 dernières minutes", el("section", { class: "carte large" }, fil.length ? el("ol", { class: "fil" }, fil.map(([e, lieu]) => el("li", {}, el("span", { class: "nb" }, new Date(e[0] * 1000).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })), el("b", {}, lieu), el("span", {}, `${String(e[2]).slice(0, 4).toUpperCase()} ${RACONTER[e[1]](e)}`)))) : el("div", { class: "vide" }, "Rien pour l'instant."))));
      } catch (e) { boite.replaceChildren(el("p", { class: "avis" }, e.message || "Impossible de lire le direct.")); }
    };
    clearInterval(minuteur);
    setTimeout(tourner); minuteur = setInterval(tourner, 60_000);
    return [el("p", { class: "petit" }, "Chaque serveur envoie ses nouvelles toutes les 3 minutes (5 dans le menu) : il y a donc quelques minutes de retard."), boite];
  }
  return { constats, temps, parties, niveau, technique, argent, direct };
}
