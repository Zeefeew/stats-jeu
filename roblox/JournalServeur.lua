-- JournalServeur : ce que Stats ne raconte pas (visites, positions, poursuites, fluidité, ping, erreurs, fenêtres d'achat). Observe seulement.
-- IDENTIQUE dans les 3 places. Une ligne = { heure, événement, joueur, valeur, champs... } :
--   Arrivee (n° d'arrivée ; langue, en groupe Roblox) ; Depart (secondes ; pièces gagnées, dépensées, restantes) ; Appareil (1 ; type)
--   Pos (x ; y, z, poursuivi) toutes les 10 s ; MortPos (x ; y, z) ; Chasse (secondes de poursuite)
--   Perf (images/s ; pire seconde, ping ms, mémoire Mo, secondes sans toucher à rien) ; Serveur (images/s ; mémoire Mo, joueurs)
--   Erreur (combien de fois ; Serveur ou Joueur, message) ; Fenetre (1 = acheté, 0 = refusé ; produit)
local Players     = game:GetService("Players")
local RunService  = game:GetService("RunService")
local RS          = game:GetService("ReplicatedStorage")
local Journal     = require(script.Parent:WaitForChild("Journal"))
local LIEU        = require(script.Parent:WaitForChild("Stats")).LIEU
local MENU        = require(RS:WaitForChild("Salon"):WaitForChild("Role")).estMenu()
local APPAREILS   = { Ordinateur = true, ["Téléphone"] = true, Tablette = true, Console = true, VR = true }

local remote = Instance.new("RemoteEvent")
remote.Name = "JournalMesure"
remote.Parent = RS
Journal.demarrer(LIEU)
if not Journal.ACTIF then return end

local function nombre(x, max) return type(x) == "number" and x == x and math.clamp(x, 0, max) or 0 end
local suivis = {} -- [joueur] = { debut, gagne, depense, pieces, mesure, erreurs, dernier }
local etage, monstre
if not MENU then etage, monstre = workspace:WaitForChild("Etage"), workspace:WaitForChild("ProtoNoob") end

-- ── ERREURS : regroupées, envoyées avec le paquet suivant ────
local erreurs, sortes = {}, 0
local function erreur(ou, message)
	local cle = ou .. "|" .. Journal.texte(message, 180):gsub("%d%d%d%d+", "#")
	if not erreurs[cle] then
		if sortes >= 40 then return end
		sortes += 1
		erreurs[cle] = 0
	end
	erreurs[cle] += 1
end
game:GetService("ScriptContext").Error:Connect(function(message) erreur("Serveur", message) end)
Journal.avantEnvoi(function()
	for cle, n in pairs(erreurs) do
		if n > 0 then
			erreurs[cle] = 0
			local ou, message = cle:match("^(.-)|(.*)$")
			Journal.noter(nil, "Erreur", n, ou, message)
		end
	end
	local presents = {}
	for j, s in pairs(suivis) do table.insert(presents, { j = Journal.fiche(j).a, t = math.floor(os.clock() - s.debut), a = s.appareil }) end
	Journal.etat.joueurs = presents
	Journal.etat.partie = workspace:GetAttribute("PartieLancee") ~= nil
end)

-- ── JOUEURS ──────────────────────────────────────────────────
local function racine(joueur) return joueur.Character and joueur.Character:FindFirstChild("HumanoidRootPart") end
local function arrivee(joueur)
	if suivis[joueur] then return end
	local s = { debut = os.clock(), gagne = 0, depense = 0, erreurs = 0, dernier = 0 }
	suivis[joueur] = s
	joueur:GetAttributeChangedSignal("Pieces"):Connect(function()
		local n = joueur:GetAttribute("Pieces") or 0
		if s.pieces then
			if n > s.pieces then s.gagne += n - s.pieces else s.depense += s.pieces - n end
		end
		s.pieces = n
	end)
	local morts = joueur:GetAttribute("Morts") or 0
	joueur:GetAttributeChangedSignal("Morts"):Connect(function()
		local n, r = joueur:GetAttribute("Morts") or 0, racine(joueur)
		local p = r and r.Position or s.position
		if n > morts and p then Journal.noter(joueur, "MortPos", p.X, p.Y, p.Z) end
		morts = n
	end)
	local heure = Journal.fiche(joueur) -- crée le code avant toute attente
	local groupe = false
	pcall(function() groupe = joueur.PartyId ~= "" end)
	heure = Journal.ouvrir(joueur)
	Journal.noter(joueur, "Arrivee", heure.visites, joueur.LocaleId, groupe)
end
Players.PlayerAdded:Connect(arrivee)
for _, j in ipairs(Players:GetPlayers()) do task.spawn(arrivee, j) end

local poursuivi, depuis
local function finChasse()
	if poursuivi and os.clock() - depuis >= 1 then Journal.noter(poursuivi, "Chasse", os.clock() - depuis) end
	poursuivi = nil
end
Players.PlayerRemoving:Connect(function(joueur)
	local s = suivis[joueur]
	if poursuivi == joueur then finChasse() end
	if s then Journal.noter(joueur, "Depart", os.clock() - s.debut, s.gagne, s.depense, s.pieces or 0) end
	suivis[joueur] = nil
	Journal.oublier(joueur)
end)
if monstre then
	monstre:GetAttributeChangedSignal("Proie"):Connect(function()
		local joueur = Players:GetPlayerByUserId(monstre:GetAttribute("Proie") or 0)
		if joueur == poursuivi then return end
		finChasse()
		poursuivi, depuis = joueur, os.clock()
	end)
end

-- Mesures du joueur : rien n'est cru sans être borné
remote.OnServerEvent:Connect(function(joueur, m)
	local s = suivis[joueur]
	if not s or type(m) ~= "table" then return end
	if type(m.erreur) == "string" then
		s.erreurs += 1
		if s.erreurs <= 10 and #m.erreur <= 400 then erreur("Joueur", m.erreur) end
		return
	end
	if os.clock() - s.dernier < 20 then return end
	s.dernier = os.clock()
	if not s.appareil and type(m.appareil) == "string" and APPAREILS[m.appareil] then
		s.appareil = m.appareil
		Journal.noter(joueur, "Appareil", 1, m.appareil)
	end
	local ping = 0
	pcall(function() ping = joueur:GetNetworkPing() * 1000 end)
	Journal.noter(joueur, "Perf", math.round(nombre(m.ips, 500)), math.round(nombre(m.pire, 500)), math.round(ping), math.round(nombre(m.memoire, 20000)), math.round(nombre(m.inactif, 36000)))
end)

local noms = {}
pcall(function()
	local Packs = require(RS:WaitForChild("Pieces"):WaitForChild("Packs"))
	for id, pack in pairs(Packs.PAR_PRODUIT) do noms[id] = pack.id end
	noms[Packs.VIE] = "4e vie"
end)
game:GetService("MarketplaceService").PromptProductPurchaseFinished:Connect(function(userId, produit, achete)
	local joueur = Players:GetPlayerByUserId(userId)
	if joueur then Journal.noter(joueur, "Fenetre", achete and 1 or 0, noms[produit] or produit) end
end)

-- ── RELEVÉS ──────────────────────────────────────────────────
local images = 0
RunService.Heartbeat:Connect(function() images += 1 end)
local tour, debut = 0, os.clock()
while true do
	task.wait(10)
	tour += 1
	if not MENU and workspace:GetAttribute("PartieLancee") ~= nil and not etage:GetAttribute("FinEnCours") then
		for joueur, s in pairs(suivis) do
			local r = racine(joueur)
			if r and not joueur:GetAttribute("Elimine") then
				s.position = r.Position
				Journal.noter(joueur, "Pos", math.round(r.Position.X), math.round(r.Position.Y), math.round(r.Position.Z), poursuivi == joueur)
			end
		end
	end
	if tour % 6 == 0 then
		if next(suivis) then Journal.noter(nil, "Serveur", images / (os.clock() - debut), game:GetService("Stats"):GetTotalMemoryUsageMb(), #Players:GetPlayers()) end
		images, debut = 0, os.clock()
	end
end
