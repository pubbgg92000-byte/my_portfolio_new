# 3D Museum — Feedback + GTA-like Roadmap for Arvind
Checked 2026-12-24. Local: http://localhost:3999/3d (screenshot reviewed: dark night museum, dull olive building, bulky green robots, flat grey plaza, crude clock tower, blocky city, weak fountain).
GTA Vice City / GTA 6 = inspiration only for third-person character, smooth movement, island/city life, minimap, missions. No GTA/Rockstar assets, names, logos, music, maps.

## Current verdict — honest
Concept is right, execution is not yet. It reads as dark blocky test scene, not Versailles museum island.
Keep: real-time day/night sync, museum concept, island, humanoid guides, Tour/Places/Menu, resume/contact.
Fix first: lag, darkness, movement. Adding more objects before that makes it worse.
Biggest gaps vs GTA-like feel: no visible hero character you control in third person, no camera spring-arm/collision, animation blending, NPC life, traffic, minimap/beacon, mission/tour loop, readable night lighting, coherent art style.

## More references — verified live 200 on 2026-12-24
Inspiration only where licence none/proprietary; do not copy code/assets.
- Messenger Abeto https://messenger.abeto.co/ — best: tiny planet third-person, NPC delivery missions, mobile, light load. Steal mission=visit guide->unlock room.
- Repolis https://hyeonsangjeon.github.io/Repolis/ repo https://github.com/hyeonsangjeon/Repolis MIT — portfolio town, guide NPC drives you to project.
- Saltline Run https://ghavn.github.io/saltline-run/ — tropical island, two towns, walk/talk, borrow car, checkpoint mission, maps. Closest island brief.
- Courier City https://shubhransh-gupta.is-a.bot/ MIT repo — Indian cities, auto/car/bus, vendors/crowds. Hyderabad flavour.
- Sunset City https://itslucas02.github.io/sunset-city/ MIT — procedural city, lane traffic braking, pedestrians, enter car, missions, day/night. Right scope.
- Comity https://comity-seven.vercel.app/ — circular rotating minimap, compass, waypoint blips, beacons, highway traffic.
- Coastline https://coastline.openwebarcade.com/ — drive, traffic, pedestrians, F step out third-person, interiors.
- OpenGeoWorld https://urbangeoanalytics.com/opengeoworld/ MIT — Rapier avatar, sidewalk people, lane traffic, live minimap, density budgets.
- NEON BAY https://l1vsun.github.io/NEONBAY/ MIT — coastal city, traffic lights, minimap, night lamps/headlights.
- Cube World https://paulrobello.github.io/cube-world/ MIT — day/night, street lights, glowing windows, camera modes, POI.
- Three.js city demo https://threejsdemos.com/demos/architecture/city — instanced buildings, lit windows shader, lamps/headlights. Cheap beautiful night.
- three-player-controller https://hh-hang.github.io/three-player-controller/ — walk/run/jump/fly, first/third switch, three-mesh-bvh.
- Earlier P0: Bruno https://bruno-simon.com , OpenMuseum https://open-museum-tau.vercel.app , Curio https://blackman99.github.io/curio/ , Stargazer https://threejs.ryhox.dev/ — all 200.

## GTA-like movement spec
Default third-person hero (original humanoid robot or Arvind avatar), first-person toggle V, guided tour default for recruiters/mobile.
Stack lightest: bvhecctrl https://github.com/pmndrs/BVHEcctrl MIT `npm i bvhecctrl` + three-mesh-bvh, no physics engine. Use ecctrl https://ecctrl.app https://github.com/pmndrs/ecctrl MIT + Rapier only if drivable physics car/push objects needed. Check versions three>=0.184 R3F>=9.4 Rapier>=2.2 for ecctrl.
Speeds: walk 2.0 outdoor /1.7 indoor m/s, run Shift 5.2/3.8, accel 14/12, decel 18, turn smoothing, jump 4.6 outdoor / disabled-or-4.2 indoor, capsule r0.32/0.30, step 0.18-0.22.
Camera-relative WASD, character turns to move dir, drag orbit no pointer-lock required, touch joystick.
Camera spring arm: pivot +1.55m, shoulder offset 0.35m, distance 5m outdoor/3m indoor zoom 2.2-7, FOV57 sprint62, pitch -35..55, damping pos10 rot14, sphere-cast collision r0.28 stop0.20 before wall, pull-in fast restore slow, fade player <1.2m.
Animation in-place clips Idle/Walk/Run/Jump_Start/Jump_Fall/Jump_Land, crossFade idle-walk .20s walk-run .25 warp, run-idle .18, jump .08-.15, speed hysteresis idle<0.15 walk<3.2 run>3.2, timeScale clamp speed/authored 0.8-1.25 anti foot-slide.
Collider: separate simplified static proxy floors/walls/stairs/ramps/large furniture only. Not leaves/screens/robots/props. Key lag fix.
NPC robots: waypoint graph first (guides fixed routes), Recast navmesh https://github.com/isaac-mason/recast-navigation-js MIT only outdoor crowd. Budget 16-24 skinned, 12 full-rate mixers, 2-6k tris each, speed1.25, jobs at fixed spots (welcome, point, talk, wave) cheaper than crowd AI.
Traffic: spline CatmullRom lanes, no vehicle physics ambient. 8-12 cars cap16, 6-9m/s, gap7-10m brake, wheels rotate, steering visual +-28deg, recycle far cars, shared/instanced.
Minimap: 2D canvas 190px desktop/130 mobile, 20Hz, 70m outdoor/25m indoor, north-up or rotating, dots player/guides/cars/exhibits, beacon over target room, compass.
Missions/tour: quest chain Dock->Guide robot->Lobby->AI room->Video theatre->Projects->Contact desk, marker/beacon, distance, reward unlock card/resume. Skip/free explore always.

## Where things go
Exterior island: dock arrival, road loop spline traffic, signposts, garden/fountain, lamps, trees instanced, clock tower landmark lit dial, minimap POI.
Plaza: hero spawn, guide robot wave/talk, benches, rope, fountain particles, mission marker.
Lobby/Versailles hall: rotunda, timeline corridor, guestbook/contact desk, guide NPCs, directory map.
Rooms: one category each, framed works, video screen one playing, labels, spotlights fake, exhibit card DOM, archive overflow.
Roads/city edge: proper cars spline, auto/tea stall Indian life optional, buildings instanced lit windows, not blocky random towers near museum.
UI: circular minimap, compass, mission card, controls hint, quality Auto/Low/Med/High, day/night indicator, 2D portfolio escape.

## Phased roadmap
Phase1 Lag+Light+Walk (do first, nothing else): DPR cap [1,1.75]/mobile1.5, detect-gpu+PerformanceMonitor, instancing/merge, <150 draw calls <500k tris desktop/<200k mobile, one shadow, lamps emissive, SunCalc bright night blue+warm, bvhecctrl third-person + spring camera + animation blend, simplified colliders. Accept 60fps desktop/30 mobile, midnight readable, no wall clip, stairs smooth.
Phase2 Character/NPC/Cars: hero humanoid final, 4-8 guide robots waypoint jobs, spline traffic 8 cars proper models, minimap+beacon+compass, mission tour chain, ambient sound mute. Accept NPC no through-wall, cars brake/gap, mission completable mobile.
Phase3 Rooms/Interior: lobby Versailles, rooms JSON exhibits, video screens, labels/cards, archive, contact desk, interior camera distance, room visibility culling. Accept every work reachable 3D+DOM, one video, load lazy.
Phase4 Polish: day/sunset/night screenshots, bloom selective, fountain/water, garden, clock tower custom, easter eggs, guestbook, SEO/2D fallback, deploy /museum linked old portfolio. Accept preview approval before deploy.

## Copy-paste Claude prompt
```
Use threejs-skills. Fix my 3D museum /3d in phases, screenshot+FPS/drawcalls before/after each, do not break old portfolio, museum separate /museum.
GTA Vice City/6 inspiration only for third-person movement/island life/minimap/missions, no GTA assets/names/music. Original humanoid robots, Versailles white museum, real day/night sync but bright night.
Phase1 only first: lag (DPR cap, instancing/merge, <150 calls, one shadow, KTX2/meshopt), bright night SunCalc, bvhecctrl third-person hero walk2/run5.2 indoor slower, spring-arm camera collision 5m out/3m in FOV57, animation crossfade idle/walk/run/jump anti foot-slide, simplified colliders.
Then Phase2 waypoint guide robots, spline traffic 8-12 proper cars, canvas minimap/beacon/compass, mission Dock->Guide->Lobby->Rooms->Contact.
Phase3 JSON rooms/video/labels/DOM cards. Phase4 polish.
References study patterns only: messenger.abeto.co, Repolis, Saltline Run, Sunset City, Comity minimap, Bruno, OpenMuseum. Verify licences, INSTALL-LOG, ask paid.
Accept each phase screenshots day/night/mobile + FPS numbers, wait approval before next phase/deploy.
```
