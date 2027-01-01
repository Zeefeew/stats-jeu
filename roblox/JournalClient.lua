-- JournalClient : mesure la fluidité chez le joueur et signale les erreurs de script au serveur (JournalServeur). IDENTIQUE dans les 3 places.
local RunService       = game:GetService("RunService")
local UserInputService = game:GetService("UserInputService")
local remote = game:GetService("ReplicatedStorage"):WaitForChild("JournalMesure", 60)
if not remote then return end

local function appareil()
	if UserInputService.VREnabled then return "VR" end
	local entree = UserInputService.PreferredInput
	if entree == Enum.PreferredInput.Touch then
		local t = workspace.CurrentCamera.ViewportSize
		return math.min(t.X, t.Y) >= 600 and "Tablette" or "Téléphone"
	end
	return entree == Enum.PreferredInput.Gamepad and not UserInputService.KeyboardEnabled and "Console" or "Ordinateur"
end

local vues, nb = {}, 0
game:GetService("ScriptContext").Error:Connect(function(message, _, origine)
	if not origine or vues[message] or nb >= 10 then return end
	vues[message] = true
	nb += 1
	remote:FireServer({ erreur = utf8.len(message:sub(1, 300)) and message:sub(1, 300) or message:gsub("[\128-\255]", "?"):sub(1, 300) })
end)

local touche = os.clock()
local function actif() touche = os.clock() end
UserInputService.InputBegan:Connect(actif)
UserInputService.InputChanged:Connect(actif)

local images, seconde, pire, total, debut = 0, 0, math.huge, 0, os.clock()
RunService.RenderStepped:Connect(function(dt)
	images += 1
	total += 1
	seconde += dt
	if seconde >= 1 then
		pire = math.min(pire, images / seconde)
		images, seconde = 0, 0
	end
end)
task.wait(8) -- laisse finir le chargement
while true do
	total, debut, pire = 0, os.clock(), math.huge
	task.wait(RunService:IsStudio() and 21 or 60)
	remote:FireServer({
		appareil = appareil(), ips = total / (os.clock() - debut), pire = pire == math.huge and 0 or pire,
		memoire = game:GetService("Stats"):GetTotalMemoryUsageMb(), inactif = os.clock() - touche,
	})
end
