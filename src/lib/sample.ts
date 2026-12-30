// First-run content so the UI opens in a lived-in state. Delete the entries to start empty.
import { DAY, startOfDay } from './format';
import type { Activity, Recent, ScriptFile } from './store';

const now = Date.now();
const min = 60_000;

export const sampleFiles: ScriptFile[] = [
  {
    id: 'welcome', name: 'welcome.lua', folder: 'workspace',
    content: `-- Welcome to Orion

local Players = game:GetService("Players")
local LocalPlayer = Players.LocalPlayer

print("Hello, " .. LocalPlayer.Name .. "!")
`,
  },
  {
    id: 'fps', name: 'fps_counter.lua', folder: 'workspace',
    content: `-- Prints the average frame rate every five seconds
local RunService = game:GetService("RunService")

local frames, elapsed = 0, 0

RunService.RenderStepped:Connect(function(dt)
    frames += 1
    elapsed += dt
    if elapsed >= 5 then
        print(string.format("%.0f fps", frames / elapsed))
        frames, elapsed = 0, 0
    end
end)
`,
  },
  {
    id: 'hop', name: 'server_hop.lua', folder: 'workspace',
    content: `-- Finds another public server for the current place
local HttpService = game:GetService("HttpService")
local TeleportService = game:GetService("TeleportService")

local url = "https://games.roblox.com/v1/games/" .. game.PlaceId .. "/servers/Public?limit=100"
local ok, body = pcall(function()
    return game:HttpGet(url)
end)
if not ok then
    return warn("Could not load servers:", body)
end

for _, server in ipairs(HttpService:JSONDecode(body).data) do
    if server.id ~= game.JobId and server.playing < server.maxPlayers then
        TeleportService:TeleportToPlaceInstance(game.PlaceId, server.id)
        break
    end
end
`,
  },
  {
    id: 'setup', name: 'global_setup.lua', folder: 'autoexec',
    content: `-- Runs every time a client attaches
print("Global setup loaded")
`,
  },
];

export const sampleRecents: Recent[] = [
  { universeId: 994732206, placeId: 2753915549, name: 'Blox Fruits', at: now - 10 * min, files: ['welcome', 'hop'] },
  { universeId: 2440500124, placeId: 6516141723, name: 'DOORS', at: now - 35 * min, files: ['fps'] },
  { universeId: 66654135, placeId: 142823291, name: 'Murder Mystery 2', at: now - DAY - 40 * min, files: [] },
  { universeId: 111958650, placeId: 286090429, name: 'Arsenal', at: now - 3 * DAY, files: ['fps'] },
];

const past = (days: number, h: number, m: number) => startOfDay(now - days * DAY) + h * 60 * min + m * min;
export const sampleActivity: Activity[] = [
  { at: now - 10 * min, kind: 'join', text: 'Blox Fruits' },
  { at: now - 12 * min, kind: 'run', text: 'welcome.lua' },
  { at: now - 35 * min, kind: 'join', text: 'DOORS' },
  { at: past(1, 21, 44), kind: 'join', text: 'Murder Mystery 2' },
  { at: past(1, 21, 40), kind: 'save', text: 'server_hop.lua' },
  { at: past(3, 18, 12), kind: 'join', text: 'Arsenal' },
  { at: past(3, 18, 20), kind: 'run', text: 'fps_counter.lua' },
  // A quieter history behind it, so the heatmap has a shape.
  ...Array.from({ length: 105 }, (_, i) => i + 7).flatMap((day) =>
    Array.from({ length: [0, 2, 0, 1, 4, 0, 3, 1, 0, 0, 1][(day * 7) % 11] }, (_, n): Activity => ({
      at: past(day, 17 + n, (day * 13) % 60), kind: n % 2 ? 'run' : 'join', text: n % 2 ? 'welcome.lua' : 'Blox Fruits',
    })),
  ),
];