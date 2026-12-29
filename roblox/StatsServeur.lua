-- StatsServeur : regarde la partie (attributs posés par les autres scripts) et la raconte aux statistiques. Ne change rien au jeu.
-- IDENTIQUE dans les niveaux 1 et 2. Événements envoyés :
--   Session (lieu) ; Partie (niveau, nombre de joueurs) ; Objectif (niveau, étape) = minutes depuis le début
--   Mort (niveau, heure du jeu, poursuivi ou surpris) = minutes ; Revive (niveau)
--   Fin (niveau, résultat, dernière étape finie) = minutes ; Action (niveau, action) = combien de fois dans la partie
--   Succes (niveau, id) : envoyé par SuccesServeur ; Menu (action) : envoyé par SalonServeur et PiecesServeur
local Players = game:GetService("Players")
local Stats   = require(script.Parent:WaitForChild("Stats"))
local LIEU    = Stats.LIEU

local function chacun(fn)
	Players.PlayerAdded:Connect(fn)
	for _, j in ipairs(Players:GetPlayers()) do task.spawn(fn, j) end
end
if require(game:GetService("ReplicatedStorage"):WaitForChild("Salon"):WaitForChild("Role")).estMenu() then
	chacun(function(joueur) Stats.noter(joueur, "Session", 1, LIEU) end)
	return
end

local etage   = workspace:WaitForChild("Etage")
local monstre = workspace:WaitForChild("ProtoNoob")

-- ── ÉTAPES : { objet, attribut, nom, valeur à atteindre (rien = dès qu'il existe) } ──
local ETAPES = {}
if LIEU == "Niveau 1" then
	local porte = workspace:WaitForChild("PorteFinale")
	ETAPES = {
		{ etage, "Fusibles", "3 fusibles trouvés", 3 }, { etage, "Courant", "Courant rétabli" }, { etage, "Secu", "Tablette rechargée", "Cameras" },
		{ etage, "CoffreOuvert", "Coffre ouvert" }, { porte, "Verrous", "3 verrous ouverts" }, { porte, "Planches", "Planches arrachées" },
		{ porte, "Courant", "Fusible de la porte" }, { porte, "Code", "Code de la porte" }, { porte, "Cadenas", "Cadenas ouvert" }, { porte, "Badge", "Badge passé" },
	}
elseif LIEU == "Niveau 2" then
	ETAPES = {
		{ etage, "SasVu", "Porte du sas trouvée" }, { etage, "CourantSas", "Courant rétabli" }, { etage, "CheminLibre", "Planches arrachées" },
		{ etage, "VapeurCoupee", "Vapeur coupée" }, { etage, "VerrouOuvert", "Verrou ouvert" }, { etage, "DepotOuvert", "Porte condamnée démontée" },
		{ etage, "VolantPris", "Volant trouvé" }, { etage, "VolantPose", "Volant remonté" },
		{ etage, "RelaisFaits", "Relais 1", 1 }, { etage, "RelaisFaits", "Relais 2", 2 }, { etage, "RelaisFinis", "Tous les relais" },
	}
end
local COMPTEURS = { Planches = "Planche clouée", Pieges = "Piège déclenché", Glisse = "Chute dans une flaque", VannesFinies = "Vanne fermée", Obstacles = "Obstacle retiré" }

-- ── LA PARTIE ────────────────────────────────────────────────
local fiches = {} -- [joueur] = { debut, actions, fini }
local derniere = "Aucune étape"
local faites = {}
local function lancee() return workspace:GetAttribute("PartieLancee") ~= nil end
local function minutes(f) return math.floor((os.clock() - f.debut) / 6 + 0.5) / 10 end
local function compter(joueur, action, n)
	local f = fiches[joueur]
	if f and f.debut and not f.fini then f.actions[action] = (f.actions[action] or 0) + (n or 1) end
end

local function commencer(joueur)
	local f = fiches[joueur]
	if not f or f.debut or not lancee() then return end
	f.debut, f.fini, f.actions = os.clock(), false, {}
	local n = #Players:GetPlayers()
	Stats.noter(joueur, "Partie", 1, LIEU, n .. (n > 1 and " joueurs" or " joueur"))
end
local function finir(joueur, resultat)
	local f = fiches[joueur]
	if not f or not f.debut or f.fini then return end
	f.fini = true
	Stats.noter(joueur, "Fin", minutes(f), LIEU, resultat, derniere)
	for action, n in pairs(f.actions) do Stats.noter(joueur, "Action", n, LIEU, action) end
end

for _, e in ipairs(ETAPES) do
	local objet, attribut, nom, but = e[1], e[2], e[3], e[4]
	local function verifier()
		local v = objet:GetAttribute(attribut)
		if faites[nom] or not lancee() or etage:GetAttribute("FinEnCours") then return end
		if type(but) == "number" and (v or 0) < but or type(but) == "string" and v ~= but or but == nil and not v then return end
		faites[nom], derniere = true, nom
		for joueur, f in pairs(fiches) do
			if f.debut and not f.fini then Stats.noter(joueur, "Objectif", minutes(f), LIEU, nom) end
		end
	end
	objet:GetAttributeChangedSignal(attribut):Connect(verifier)
end

workspace:GetAttributeChangedSignal("PartieLancee"):Connect(function() for joueur in pairs(fiches) do commencer(joueur) end end)
etage:GetAttributeChangedSignal("FinEnCours"):Connect(function()
	if not etage:GetAttribute("FinEnCours") then return end
	for joueur in pairs(fiches) do if not joueur:GetAttribute("Ecrase") then finir(joueur, "Évasion") end end
end)
etage:GetAttributeChangedSignal("Recommencer"):Connect(function() -- Studio seulement : une nouvelle partie sans changer de serveur
	if not etage:GetAttribute("Recommencer") then return end
	table.clear(faites)
	derniere = "Aucune étape"
	for joueur, f in pairs(fiches) do f.debut = nil commencer(joueur) end
end)
monstre:GetAttributeChangedSignal("Proie"):Connect(function()
	local joueur = Players:GetPlayerByUserId(monstre:GetAttribute("Proie") or 0)
	if joueur then compter(joueur, "Poursuite") end
end)

-- ── LES JOUEURS ──────────────────────────────────────────────
chacun(function(joueur)
	if fiches[joueur] then return end
	fiches[joueur] = {}
	Stats.noter(joueur, "Session", 1, LIEU)
	local function suivre(attribut, fn) -- fn(de combien il a monté)
		local vu = joueur:GetAttribute(attribut) or 0
		joueur:GetAttributeChangedSignal(attribut):Connect(function()
			local n = joueur:GetAttribute(attribut) or 0
			if n > vu then fn(n - vu) end
			vu = n
		end)
	end
	for attribut, action in pairs(COMPTEURS) do suivre(attribut, function(n) compter(joueur, action, n) end) end
	local chasse = joueur:GetAttribute("MortsChasse") or 0
	suivre("Morts", function()
		local f = fiches[joueur]
		if not f or not f.debut or f.fini then return end
		task.defer(function() -- ViesServeur écrit MortsChasse juste après Morts
			local n = joueur:GetAttribute("MortsChasse") or 0
			Stats.noter(joueur, "Mort", minutes(f), LIEU, math.floor((workspace:GetAttribute("HeureJeu") or 0) / 60) .. " h", n > chasse and "Poursuivi" or "Surpris")
			chasse = n
		end)
	end)
	for attribut, action in pairs({ DansCasier = "Caché dans un casier", TabletteOuverte = "Caméras regardées" }) do
		joueur:GetAttributeChangedSignal(attribut):Connect(function() if joueur:GetAttribute(attribut) then compter(joueur, action) end end)
	end
	joueur:GetAttributeChangedSignal("Rachete"):Connect(function() if joueur:GetAttribute("Rachete") then Stats.noter(joueur, "Revive", 1, LIEU) end end)
	commencer(joueur)
end)
Players.PlayerRemoving:Connect(function(joueur)
	finir(joueur, joueur:GetAttribute("Ecrase") and "Écrasé après 6 h" or joueur:GetAttribute("Elimine") and "Plus de vies" or "Parti en cours de partie")
	fiches[joueur] = nil
end)
