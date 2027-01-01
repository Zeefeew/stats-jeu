-- Journal : NOS statistiques. Garde les événements du serveur et les écrit par paquets dans un dépôt GitHub privé, sans passer par celles de Roblox.
-- IDENTIQUE dans les 3 places. Les événements arrivent de Stats.noter et de JournalServeur. Ne change rien au jeu et ne l'arrête jamais.
-- Il faut : HTTP autorisé dans la place, et le secret Roblox "github_stats" (jeton GitHub limité à ce dépôt, domaine api.github.com).
-- Vie privée : ni pseudo ni identifiant Roblox ne sort du jeu. Chaque joueur a un code tiré au hasard, gardé dans le magasin Journal_v1.
-- Dans Studio : rien ne part jamais. Attribut JournalEssai de Workspace coché : les paquets sont rangés dans ServerStorage.JournalEssai pour les lire.
local HttpService     = game:GetService("HttpService")
local EncodingService = game:GetService("EncodingService")
local RunService      = game:GetService("RunService")
local Players         = game:GetService("Players")

local DEPOT      = "Zeefeew/stats-jeu-donnees"
local INTERVALLE = 180   -- secondes entre deux paquets dans un niveau (GitHub accepte environ 500 écritures par heure pour tout le jeu)
local INTERVALLE_MENU = 300
local MAX        = 4000  -- événements gardés si GitHub ne répond pas

local STUDIO = RunService:IsStudio()
local Journal = { ACTIF = not STUDIO or workspace:GetAttribute("JournalEssai") == true, etat = {} }

local function code() return (HttpService:GenerateGUID(false):gsub("-", ""):sub(1, 12):lower()) end
local SERVEUR = code()
local fiches, tampon, numero, lot, occupe, pause = {}, {}, 0, nil, false, 0

-- Texte court, sans pseudo, toujours accepté par JSONEncode
function Journal.texte(s, n)
	s = tostring(s)
	for _, j in ipairs(Players:GetPlayers()) do
		for _, nom in ipairs({ j.Name, j.DisplayName }) do
			if #nom >= 3 then s = s:gsub(nom:gsub("%p", "%%%0"), "<joueur>") end
		end
	end
	s = s:sub(1, n or 80)
	for _ = 1, 3 do if utf8.len(s) then return s end s = s:sub(1, -2) end
	return utf8.len(s) and s or (s:gsub("[\128-\255]", "?"))
end
local function propre(v)
	if type(v) == "number" then return (v ~= v or math.abs(v) == math.huge) and 0 or math.round(v * 100) / 100 end
	if type(v) == "boolean" then return v and 1 or 0 end
	return Journal.texte(v, 200)
end
local function maintenant() return math.round(DateTime.now().UnixTimestampMillis / 100) / 10 end

-- ── JOUEURS : un code au hasard à la place du compte ─────────
local magasin
if not STUDIO then pcall(function() magasin = game:GetService("DataStoreService"):GetDataStore("Journal_v1") end) end

function Journal.fiche(joueur)
	local f = fiches[joueur]
	if not f then f = { a = code(), pret = false, visites = 0, cree = os.clock() } fiches[joueur] = f end
	return f
end
-- Attend le vrai code du joueur → fiche. visites = numéro de cette arrivée (1 = jamais vu)
function Journal.ouvrir(joueur)
	local f = Journal.fiche(joueur)
	if magasin then
		local ok, d = pcall(magasin.UpdateAsync, magasin, "User_" .. joueur.UserId, function(d)
			d = type(d) == "table" and d or { a = f.a, p = os.time(), n = 0 }
			d.n += 1
			return d, { joueur.UserId }
		end)
		if ok and d then f.a, f.visites = d.a, d.n end
	end
	f.pret = true
	return f
end
function Journal.oublier(joueur)
	task.delay(60, function() fiches[joueur] = nil end) -- d'autres scripts notent encore quelque chose au moment du départ
end

-- ── NOTER ────────────────────────────────────────────────────
function Journal.noter(joueur, evenement, valeur, ...)
	if not Journal.ACTIF or #tampon >= MAX then return end
	local e = { maintenant(), evenement, joueur and Journal.fiche(joueur) or "", propre(valeur or 1) }
	for i = 1, select("#", ...) do e[4 + i] = propre((select(i, ...)) or "") end
	if evenement == "Objectif" then Journal.etat.etape = e[6] end
	table.insert(tampon, e)
end

-- ── ENVOYER ──────────────────────────────────────────────────
local avant = {} -- appelées juste avant chaque paquet
function Journal.avantEnvoi(fn) table.insert(avant, fn) end

local function preparer(fin)
	for _, fn in ipairs(avant) do pcall(fn) end
	local partent, restent = {}, {}
	for _, e in ipairs(tampon) do
		local f = e[3]
		if type(f) == "table" and not f.pret and not fin and os.clock() - f.cree < 40 then
			table.insert(restent, e) -- le code du joueur n'est pas encore lu
		else
			if type(f) == "table" then e[3] = f.a end
			table.insert(partent, e)
		end
	end
	tampon = restent
	if #partent == 0 and not fin then return end
	numero += 1
	local t = os.time()
	lot = {
		chemin = ("brut/%s/%d-%s-%d.json"):format(os.date("!%Y-%m-%d", t), t, SERVEUR, numero),
		texte = HttpService:JSONEncode({ v = 1, s = SERVEUR, l = Journal.LIEU, ver = game.PlaceVersion, n = numero, t = t, fin = fin == true, etat = Journal.etat, ev = partent }),
	}
end
local function ecrire()
	if STUDIO then
		local d = game:GetService("ServerStorage"):FindFirstChild("JournalEssai") or Instance.new("Folder")
		d.Name, d.Parent = "JournalEssai", game:GetService("ServerStorage")
		local v = Instance.new("StringValue")
		v.Name, v.Value, v.Parent = lot.chemin, lot.texte, d
		return true
	end
	local ok, r = pcall(function()
		return HttpService:RequestAsync({
			Url = ("https://api.github.com/repos/%s/contents/%s"):format(DEPOT, lot.chemin), Method = "PUT",
			Headers = {
				["content-type"] = "application/json", ["accept"] = "application/vnd.github+json",
				["authorization"] = HttpService:GetSecret("github_stats"):AddPrefix("Bearer "),
			},
			Body = HttpService:JSONEncode({ message = "stats", content = buffer.tostring(EncodingService:Base64Encode(buffer.fromstring(lot.texte))) }),
		})
	end)
	if ok and (r.Success or r.StatusCode == 422) then return true end -- 422 : déjà écrit par un essai précédent
	return false, ok and r.StatusCode or 0, ok and r.StatusMessage or r
end
local prevenu = false
function Journal.envoyer(fin)
	if not Journal.ACTIF then return end
	while occupe do task.wait(0.1) if not fin then return end end
	occupe = true
	local faits = 0
	repeat
		if not lot then
			local ok, erreur = pcall(preparer, fin)
			if not ok then warn("[Journal]", erreur) tampon, lot = {}, nil end
		end
		if not lot then break end
		local ecrit, statut, message
		for i = 1, 4 do
			ecrit, statut, message = ecrire()
			if ecrit or statut ~= 409 and statut < 500 and not fin then break end -- 409 : un autre serveur écrivait au même instant
			task.wait(i * 0.6 + math.random())
		end
		if ecrit then
			lot, pause, faits = nil, 0, faits + 1
		else
			pause = math.clamp(pause * 2, 300, 1800) -- GitHub refuse ou ne répond pas : on espace, le même paquet sera réessayé
			if not prevenu then prevenu = true warn("[Journal] envoi impossible :", statut, message) end
			break
		end
	until not fin or #tampon == 0 or faits >= 3
	occupe = false
end

function Journal.demarrer(lieu)
	Journal.LIEU = lieu
	if not Journal.ACTIF then return end
	task.spawn(function()
		task.wait(STUDIO and 15 or 45)
		while true do
			Journal.envoyer()
			task.wait((STUDIO and 15 or lieu == "Menu" and INTERVALLE_MENU or INTERVALLE) + pause + math.random() * 10)
		end
	end)
	game:BindToClose(function()
		task.wait(1) -- les départs des derniers joueurs
		local fini = false
		task.spawn(function() Journal.envoyer(true) fini = true end)
		local limite = os.clock() + 20
		while not fini and os.clock() < limite do task.wait(0.1) end
	end)
end

return Journal
