# Ward Nine server

This small Node server runs the online rooms for the Unity game: matches, bots, private codes, voice and reports. You don't need it to play alone.

## Test it on your PC
1. Install Node.js 18 or newer from https://nodejs.org.
2. Double-click `start-windows.bat` (Windows) or `start-mac.command` (Mac). A browser page showing `"ok":true` means it is running.
3. In Unity, click **Ward Nine** in the Hierarchy and set **Server** to `http://localhost:8080`.
4. Press Play and use the computer in the main room.

A headset can't reach `localhost` on your PC. For headset builds, put the server online first.

## Put it online
* **Render:** put this folder in a GitHub repository, then choose New > Blueprint and pick it. `render.yaml` does the rest.
* **Fly.io, Railway or your own server:** use the `Dockerfile`. The port comes from `PORT`.

Set `OWNER_KEY` there too (see below). Then put the address (starting with `https://`) in the **Server** box in Unity, save the scene and build again.

Rooms hold up to 20 players. Rounds with more than 8 people have two monsters, and more than 15 have three. In Two monsters mode there are always at least two, and the second is computer-run if fewer than four people are playing. A full room sends each player about 35 KB a second, plus voice, so check your host's data limits.

Use a plan that never sleeps, and run exactly one copy, because rooms live in memory.

| Setting | Meaning | Default |
|---|---|---|
| `PORT` | Port to listen on | 8080 |
| `MAX_CLIENTS` | Connections allowed at once | 400 |
| `MAX_PER_IP` | Connections allowed from one address | 24 |
| `TRUST_PROXY` | Set to `1` behind a host's proxy, so limits see real addresses | off |
| `REPORT_WEBHOOK` | Web address that receives player reports (a Discord webhook works) | log only |
| `BAN_MINUTES` | How long someone removed by reports is kept out | 60 |

| `INVITE_URL` | Meta's invite link for your game, for the big button on the website | none |
| `DOWNLOAD_URL` | Where `WardNine.apk` is kept, such as a GitHub release | none |
| `OWNER_KEY` | Your own staff key: 12 to 24 letters and numbers. Keep it secret | none |
| `OWNER_NAME` | The name other staff see for you | Owner |
| `STAFF_KEYS` | More staff by hand, as `mia:KEYKEYKEYKEY,sam:OTHERKEYOTHER` | none |
| `MODS_FILE` | Where moderators you add in the game are saved | `data/moderators.json` |

Leave `ALLOWED_ORIGINS` unset. It is for web pages, and setting it would lock Unity players out.

## The website
The server's address is also a website where people can get the game. It shows Not ready yet until you give it something to offer:

* **Meta's invite link (best):** upload the build to a release channel at https://developers.meta.com, open Distribution > Release Channels > your channel > Channel Settings, and turn on access by URL. Put that link in `INVITE_URL`.
* **A direct download:** put `WardNine.apk` in a GitHub release and its link in `DOWNLOAD_URL`. On your own PC you can just copy the file into `public`. Some headsets won't install a file from the browser, and need Developer Mode and a computer.

## Owner and moderators
The start files make an owner key the first time you run them, in `data/owner-key.txt`. On a host, set `OWNER_KEY` yourself.

1. Join a room. At the computer, type `STAFF` as the room code and press Enter.
2. Type your owner key and press Enter. You now have every mod menu, the staff pages, the staff rooms and level 50.
3. To make someone a moderator, open your menu, go to **Players**, pick them and press **Make moderator** twice. **Remove moderator** takes it back.

To let somebody back in, open the **Banned** page and press **Unban** next to their name. Only owners have that page, and it covers every room. Bans are also forgotten when the server restarts.

Moderators can kick, mute, ban, run rounds and use the staff rooms. They can't make other moderators or act against other staff. Their game remembers them, and the server keeps only a scrambled copy of their key. If your host wipes files on each update, put `MODS_FILE` on a persistent disk, or you will have to add them again.

Five wrong keys from one address lock it out for ten minutes.

## Changing the rules
`public/shared` holds the online rules (`room.js`), items (`catalog.js`) and map (`map.js`). The Unity game has its own C# copy in `Assets/WardNine/Scripts/Core`, used for solo play and movement. Change both, or online and solo will behave differently.

After changing `map.js`, run `node export-map.mjs ../Assets/WardNine/Resources/map.json`. The building model does not change by itself.

`npm test` checks the rules, the safe rooms, monster powers, staff, private codes, voice and reports.

## Good to know
* Monsters can't enter the safe rooms or catch anyone inside. The server enforces this.
* Only staff and moderators can be in the staff rooms. The server sends anyone else out.
* The red button takes a player to the voting room. When the countdown ends, or everyone there has voted, the round starts for the whole room, and the monster is picked from the voters.
* In the base, only selling ore gives experience. Winning a round does too.
* Monster powers only work in Be the Monster rounds.
* Mods work alone, in rooms made as modded, and for staff. The server ignores them anywhere else.
* Mod menu ownership is checked in the game, not on the server. A cheat could unlock a menu without paying, but still only use it alone or in modded rooms.
* A player is removed when two or more people, and at least half the room, report them. Every report is logged. Read them.
