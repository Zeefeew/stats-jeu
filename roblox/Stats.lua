-- Stats : envoie les événements du jeu aux statistiques Roblox (AnalyticsService). Le site de stats les lit ensuite.
--   require(ServerScriptService.Stats).noter(joueur, "Succes", 1, "Niveau 1", "evade")
-- IDENTIQUE dans les 3 places. Aucun pseudo n'est envoyé. Roblox ignore les événements de Studio :
-- pour les voir passer dans la console pendant un test, cocher l'attribut TestStats de Workspace.
-- Ne renomme pas un événement déjà en ligne : le site le cherche par son nom.
local AnalyticsService = game:GetService("AnalyticsService")
local RunService       = game:GetService("RunService")
local Journal          = require(script.Parent:WaitForChild("Journal")) -- nos propres statistiques reçoivent les mêmes événements

local Stats = {}
local LIEUX = { [105832139375732] = "Menu", [136427446700497] = "Niveau 1", [122693459142891] = "Niveau 2" }
Stats.LIEU = LIEUX[game.PlaceId] or "Autre"
local CLES = { Enum.AnalyticsCustomFieldKeys.CustomField01.Name, Enum.AnalyticsCustomFieldKeys.CustomField02.Name, Enum.AnalyticsCustomFieldKeys.CustomField03.Name }

-- Jamais d'erreur : une statistique ratée ne doit pas casser le jeu
function Stats.noter(joueur, evenement, valeur, ...)
	local bon, souci = pcall(Journal.noter, joueur, evenement, valeur, ...)
	if not bon then warn("[Journal]", souci) end
	local champs = {}
	for i, cle in ipairs(CLES) do
		local v = select(i, ...)
		if v ~= nil then champs[cle] = tostring(v) end
	end
	if RunService:IsStudio() then
		if workspace:GetAttribute("TestStats") then print("[Stats]", evenement, valeur, champs[CLES[1]], champs[CLES[2]], champs[CLES[3]]) end
		return
	end
	local ok, erreur = pcall(AnalyticsService.LogCustomEvent, AnalyticsService, joueur, evenement, valeur or 1, champs)
	if not ok then warn("[Stats]", evenement, erreur) end
end

return Stats
