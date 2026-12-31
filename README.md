# Better Editor PT

An unofficial mod of [PolyTrack](https://www.kodub.com/) 0.6.2 by Kodub that runs as a static web site. It adds 3,772 editor blocks inspired by Trackmania 2020's plastic, wood, ice, water, dirt and grass kits, plus a Stadium category and a Scenery category. Each surface drives differently, vehicle gates turn the car into Trackmania's Snow, Rally or Desert car, tyres get wet, icy and muddy, and turbos, bumpers, reactor boosts and the other effect plates work. Tracks share as normal track codes.

All block models are generated from code in `tools/blocks/`. No Trackmania assets are used. PolyTrack itself belongs to Kodub; its original files are kept untouched in `_original/`.

## Play it

The game runs from the repository root, so GitHub Pages can serve it directly:

1. In the repository's **Settings > Pages**, choose **Deploy from a branch**, branch `main`, folder `/ (root)`.
2. Open `https://<user>.github.io/<repository>/`. Every path is relative, so any sub-path works.

To run it locally:

```bash
node tools/test/server.js 8123
```

Then open http://127.0.0.1:8123/Better-Editor-PT/ .

Online features (leaderboards, multiplayer, profile sync) talk to Kodub's servers, which only accept the official game, so expect "Failed to connect" for those. Tracks that use new blocks are never sent to Kodub's leaderboards.

## What is in the editor

Seven new categories sit near the top of the editor's block column, under the eraser and Road. Each opens a browser with tabs, a search box, a Recent tab and colour options. A search also lists matching blocks from the other categories below this one's; clicking one opens its category with it picked.

| Category | Tabs |
|---|---|
| Road (852 new, with the stock blocks) | The stock browser's own tabs, plus Open road, Platform, Walls and loops, Half-pipe, Pipes, Magnet, Effects, Vehicle gates, Connectors, Penalty grass |
| Plastic (842), Wood (806) | Road, Wide road, Open road, Platform, Blocks, Wall track, Penalty grass, Walls and loops, Half-pipe, Pipes (plastic only), Gates, Effects, Vehicle gates, Connectors, Deco |
| Stadium (248) | Penalty grass, Box gates, Special gates, Vehicle gates, Bump road, Track walls, Structures, Stage and screens, Deco |
| Ice (443) | Bobsleigh, Bobsleigh gates, Bobsleigh effects, Ice platform, Ice walls and loops, Ice blocks, Ice wall track, Ice gates, Ice effects, Snow platform, Snow blocks, Snow wall track, Vehicle gates |
| Water (14) | Pools, Shallow water, Water road |
| Dirt (908) | Dirt road, Railed road, Wide road, Open road, Narrow road, Platform, Blocks, Wall track, Penalty grass, Walls and loops, Half-pipe, Gates, Effects, Vehicle gates, Connectors, Deco |
| Grass (559) | Railed road, Wide road, Open road, Platform, Blocks, Wall track, Walls and loops, Half-pipe, Gates, Effects, Vehicle gates, Connectors, Deco |
| Scenery (133) | Rocks, Trees, Plants, Buildings, Roadside, Festive, Sky: modelled rocks, boulders, rock formations, crystals, trees, plants, buildings and roadside things, solid like any block (see Auto deco); white clouds (nothing to drive into), a hot air balloon and an airship |

The full list is in [docs/BLOCKS.md](docs/BLOCKS.md). The road kits cover straights, junctions, five curve radii, chicanes, three slope grades, crests and dips, banked roads and curves, diagonals, loops, wall rides, half-pipes, connectors, gates and effect plates. Every kit has vehicle gates. The bump road is Trackmania's sausage road: a rounded crown with the stock road's kerbs.

**The stock blocks on every surface.** Each kit also has the stock game's own shapes that it had no piece for, with the exact stock geometry, so they join stock blocks and each other the way the stock ones do: the wide road (to wide, corners, slopes), the Y junctions, long slopes, S-turns and slopes into walls, the plane pieces (half, quarter and corner planes, half slopes, bridges, plane walls and their slopes), every block (blocks, half and quarter blocks, the triangular corners, sloped edges, slopes, bridges) and the wall track. Plastic and wood leave out the few their road already has (straight, the five turns, T and crossroads, the short slopes, the banked pieces); dirt and grass get the whole railed road as well (Railed road); ice and snow get the planes, blocks and wall track. They look like their kit (panels, planks) and drive as its surface.

**Climbing turns that ease in and out.** The kits with a road or an open road, stock road among them, have 90 degree turns that climb a gentle or a medium slope and start flat, end flat or do both, in radius 30, 50, 70 and 90, to the right and to the left (the Climbing curves sections). The Road category's Blocks tab has the ground for them and for the kits' other slopes and banks: blocks whose top follows the underside of a sloped, banked or climbing piece exactly, for one layer down or standing on the floor ([tools/blocks/fits.js](tools/blocks/fits.js)). Auto deco uses them too.

**The kits' shapes as stock road.** The Road browser, where the stock blocks are, also has the kits' shapes in stock road: longer and half straights, speed bumps, chicanes, gentle and steep slopes, crests, dips and kickers, climbing curves, banks and banked curves, diagonals, loops and wall rides, the open road (no rails), platforms with their hills, corners and bowls, half-pipes, the road pipes, connectors, gates for the open road and for slopes, banks, diagonals and walls, finish boxes, every effect plate and the vehicle gates. They are the stock road's grey with its red and white kerbs and dark barriers, follow the season like stock road, and drive exactly as stock road does (the pipes as the road surface, as before).

Blocks use the stock road's measurements (13.13 wide, 0.21 deck, 1:2 slopes and banks), so they join stock blocks seamlessly. The dirt road and the narrow road are narrower, as in Trackmania, so they join the stock road and the other kits through their connectors (Dirt, Connectors), and the bump road joins through "Bump road from road".

### How things drive

| | Behaviour |
|---|---|
| Plastic | Very low grip (x0.585 front, x0.468 rear of the road's), rear lower than front, so the tail slides, but progressively: a held full lock settles into a slide of about 15 to 25 degrees and never spins round (at 100 to 250 km/h it used to reach about 50 degrees after 1 s and spin by 2 s). Let go of the steering and the slide straightens in about 0.1 to 0.2 s; countersteering catches a bigger slide quickly and keeps the speed, because the way the car goes swings round to its nose instead of the tyres scrubbing the slide off (a 30 degree slide at 200 km/h caught with 300 ms of countersteer is straight in 0.37 s and at 218 km/h 1 s later, where it took 0.97 s and came out at 184). Holding countersteer once the car is straight steers it the other way, like any turn. Strong extra push from a standstill that fades out by about 160 km/h. Plastic bounce: a hit on the car's side or roof throws it back off the plastic, at any speed. The whole collision is measured, so a roof landing from 25 units up bounces back to about 17; a hit that touches, lets go for a few milliseconds and touches again counts as one hit, and a wall hit that pushes the car a little upwards is read off the wall, not the floor under the wheels (a car rolled 135 degrees landing at 500 or 600 km/h, and a roof landing at 600, used not to bounce; side hits on plastic walls at 10 and 25 degrees, and steering into them, bounce from 150 to 600 km/h). |
| Wood | Very high grip: the tyres don't let go, so you can't drift except by a neoslide (see below). Brakes shorter than stock road. Extra push that grows exponentially with speed up to about 300 km/h and fades out by 500 km/h, so wood pulls harder the faster you go (0 to 200 km/h in 2.7 s, stock 3.3 s). Its cornering grip rises with speed, from about stock road's at low speed to far more at high speed: a held full-lock turn pulls about 1.1 times as hard as stock road at 30 to 40 km/h, 1.4 times at 100, 1.9 at 180, 2.3 at 260 and 2.5 from 330 km/h up. It also grips more the longer you turn: a turn starts with little of the extra (a 200 ms tap gets about a quarter of it, 400 ms about half) and has all of it after about 0.8 s held, so a long sweeper grips far more than a quick flick or a slalom, and slow hairpins bite a little sooner (a 250 ms tap at 300 km/h turns the car about 12 degrees, stock road 9). The extra grip is a fixed amount, so in loops it stays close to stock, and it needs the front wheels on the wood carrying weight: going light over a crest or off the lip of a jump, with only the rear wheels still touching, the car stops turning as it does on stock road (it used to keep turning the way it was going, 17 degrees a second at 150 km/h, which felt like steering in the air). |
| Penalty grass | Soft grip and heavy drag; the car crawls at about 60 km/h. Comes as whole blocks, and as grass strips inside plastic and wood blocks, where only the grass slows you. |
| Platform ice, bobsleigh | The tyres barely hold, so the car slides; steering turns the car itself, and a held turn settles into a steady slide. A slide keeps its speed: the engine keeps driving through it, so the car slides wider instead of slowing down (a 1 s full-lock slide at 250 km/h on platform ice ends about 4% slower, where it used to lose 11%, and a steering tap costs almost nothing). Speedslides work here, the ice-slide kind (see below). The Bobsleigh tab's Bobsleigh walls section has the channel's curved wall on its own, with no floor and no other side, for wall rides: straights (1 and 2 long) and curves of radius 30, 50 and 70, with the wall on the right or on the left; its foot is at the deck's height on one edge of its block, so it stands beside an ice platform or a road on the next block and the car rides up it as up the channel's wall, to the same lip and rim. Braking takes about five times the distance. Bobsleigh walls hold the car in the channel near their lip as much as the channel's bend asks, so round a curve they carry it as before, but a hard climb up a wall where the channel runs straight goes on over the lip and the car flies out over the top, as in Trackmania (steering into a straight's wall at 25 degrees: at 100 km/h the car flies 11 units up, at 300 km/h 45, where it used to stick just under the lip and ride along it; at 12 degrees it stays in up to about 200 km/h and gets onto the wall top at 300; a light touch at 5 degrees rides the wall and comes back down as before). Aim the car up a wall, round a curve too, and the wall lets go of it: from about 30 degrees of nose up the wall (20 while you steer it further up) the hold fades out, gone by 40 (30), so the car climbs over the top with the speed it has and flies out. Riding a high outer wall round a curve at 200 km/h and steering up it, the car used to stop about 1.5 units under the top, nose up, and slide along losing speed until it toppled over at about 150 km/h; now it clears the top by about 9 units at 218. Driving round a curve the nose stays well under that, so the walls carry the car round as before. The walls also let go once the car's wheels rise over the top: a car pressing up the wall used to be held with its middle at the top edge, its upper wheels hanging over it, and roll over the edge like a log, sometimes catching on the wall top and stopping dead; now it goes straight over and flies out with its speed (a plain curve of radius 70 steered up at 190 to 320 km/h clears the top by 20 to 36 units and loses no speed going over). |
| Dirt | About 0.65 of the road's grip (corners at about 0.8 of the speed). The rear lets go first, so it drifts, and the drift settles when you let go of the steering. A drift keeps most of its speed (a 1 s full-lock drift from 250 km/h ends about 6% slower, where it used to lose 25%), and speedslides and neoslides work here. 0 to 100 km/h takes x1.17 as long, 0 to 200 x1.31, braking x1.6 the distance, and rolling drag costs about 8% of the speed a second. Comes as whole blocks and as dirt verges inside other blocks. |
| Grass | Trackmania's drivable grass, not the penalty verges. Its deck is mown in stripes that run along the road, light and dark, 5 units wide (penalty grass is the checker with tufts). About half the grip and lighter than dirt: the rear steps out easily and smoothly, the slide is easy to hold and catch, and a slalom swings through without stalling. x1.25 as long to 100 km/h, x1.4 to 200, x2 the braking distance, and rolling drag that holds the car well under the road's top end. |
| Snow | About 0.4 of the grip, x1.3 as long to 100 km/h, x2.5 the braking distance and little drag: between dirt and ice. The snow platforms (Ice, Snow platform) use it. |
| Road (bump road) | Exactly the stock road. It has its own entry only for its own wet grip and vehicle numbers. |
| Magnet road | After TrackMania Turbo's and TM2 Canyon's magnet surfaces (Trackmania 2020 has none), in the Road browser's Magnet tab: the stock road's shape, rails and grip with a violet deck that holds the car to it whatever way up it is. While the car's middle is within 3 units of a magnet deck that faces the way the car's up points (it drives on it, or has just left it over a lip or a bump), the world's gravity is taken away and the car is pulled towards the deck at the game's gravity instead, so on a flat magnet road it drives exactly as on the stock road, and it sticks to walls, round loops and upside down to a ceiling at any speed. Off the ground near the deck it is also turned to face it, so it comes back down on its wheels. Driven from the stock road at 60, 150 and 300 km/h it stays upside down on 20 ceiling pieces for 3.7 to 4.6 s and rides 20 wall ride pieces for 4.2 to 5 s, where without the magnet it falls off the ceiling in 0.3 s and off the wall at once. Pieces: straights (1 and 2 long), curves of radius 10, 30 and 50, road to magnet road (half and half, turned round for magnet to road), the quarter pipe up (radius 20), the wall straight up, the loop over the top, diving down and pulling out, the ceiling (1 and 2 long, at the loop top's height), and the wall ride (the road on its side, left or right side up) with a 4 long twist onto it from the flat road. Mind the momentum on a wall: with no gravity along it, a car that climbed on the twist keeps climbing until you steer it back. |
| Water | Not solid. The car sinks slowly, loses speed hard and can drive out. Shallow water sits over a floor: a little drag and a softer engine. Hitting deep water fast and flat, the car skips off it like a stone; while it touches the water in a skip, steering turns it a little (about 3 degrees a skip at full lock), without costing or adding speed. |
| Tyres | Each tyre gets wet, icy and muddy on its own, and one surface undoes another: see Tyres below. |
| Tyre spray | Each surface throws up its own bits, far more while sliding or braking hard: dust and clods on dirt, clippings on grass, powder on snow, glitter on ice, splinters on wood (water droplets and mist on wet wood), chips in the deck's colour on plastic, smoke on the bump road. Stock road keeps the game's own smoke; the Particles setting turns it all off. Only a look. |
| Stock blocks, ground | Unchanged. Tracks with no new blocks use stock physics exactly. |

**Speedslides and neoslides.** Adapted from Trackmania 2020's techniques, with Trackmania's speeds scaled to PolyTrack's (Trackmania's Stadium car tops out about 1000 km/h on the flat, PolyTrack's stock car about 676, so x0.67); the angles, speeds and gains are this project's estimates of how they play in Trackmania. A **speedslide** is a small slide held on the gas that accelerates harder than driving straight. On dirt, grass, plastic and wet wood it works from about 135 km/h (fading in from 115) at a small angle that falls with speed, about 6 degrees at 135 km/h down to 2.5 near the top speed; on the Trackmania road surface (the bump road) from about 270 km/h at a larger angle, about 10 degrees down to 5. It pays from about half to 1.4 times the best angle and fades out by twice it; held at the best angle it gains about 12 to 24% over driving straight (dirt 14%, grass 24%, plastic 23%, wet wood 12%, road surface 19%). On platform ice, bobsleigh, snow and with iced tyres it is the ice-slide version: about 6 to 8 degrees from 150 km/h (about 18% on ice). Quick alternating steering (a wiggle) keeps the speedslide going through each swing across straight, so once the car autoslides you can speedslide in a straight line (not on ice). Above about 400 km/h on flat ground (Trackmania's 598) steering makes the rear step out into a speedslide-sized slide by itself, after about 100 ms of steering at 400 km/h and 75 ms at 500 (an **autoslide**), and a change of slope under the car while steering does it too. A short brake tap while steering above the speedslide speed (up to 150 ms, Trackmania's "s4d") starts one as well, without the brake's scrub. None of it works on the stock road, dry wood or penalty grass. A **neoslide** is a way to start a drift at low speed on full grip: steer one way for at least 0.1 s, let go for 30 to 250 ms, then steer again and press the brake within 80 ms of it. The rear steps out to about 15 degrees at once and the brake counts as a tap, so the drift keeps nearly all its speed; then hold and steer it like any slide, and above the speedslide speed it can become a speedslide. It matters most below about 128 km/h (Trackmania's 191) but works from 25 km/h up, on plastic, dry wood, dirt, grass and the road surface (not on ice, bobsleigh, snow, penalty grass or the stock road). The same inputs without the gap, or with the brake too late, do nothing.

**Tyres.** As in Trackmania 2020, every tyre carries its own wetness and icing (and here mud), the Stadium car's too, and what it drives on next adds to them or takes them away. Checkpoints and Reset effects plates keep the tyres as they are; a Reset wheels plate, a respawn, the respawn key and a vehicle gate (new car, new tyres) give clean ones. The tyres are drawn darker and shinier when wet, frosted when icy and brown when muddy, and the Wheel info panel (Settings), drawn like the Wheels display of Openplanet's Dashboard plugin for Trackmania, shows each tyre turning with the steering, its surface and grip, and when it slips or is icy, muddy or wet. Trackmania keeps the numbers in its encrypted packs, so the times and grips below are this project's estimates of how it plays.

| On | What it does to the tyres |
|---|---|
| Water | Soaks them (fully wet in under 2 s), washes mud off in under a second and thaws ice in about a second. |
| Dirt | Soaks the water up (dry in under 2 s) and scrubs ice off fast (half a second). Dry tyres only get dusty; wet tyres pick up mud fast (fully muddy in about a second). |
| Grass, penalty grass | Dries the tyres over 3 to 4 s and scrubs ice off in about a second; wet tyres get a little green slick. |
| Road, plastic | Dries them slowly (about 10 s), thaws ice in about 2.5 s and wears mud off in about 4 s. |
| Wood | Barely dries them (a wet tyre keeps about 94% of its wetness after 10 s, and sliding never dries it faster than 0.02 a second), so wet wood stays slippery for a long way. Thaws ice in about 2.5 s and wears mud off in about 4 s. |
| Platform ice, bobsleigh | Ices them up (fully iced in just over 1 s; the water on a wet tyre freezes, so in about half that). Mud stays on. |
| Snow | Packs ice onto them like ice does, and the water on a wet tyre freezes. Wears a little mud off. |
| Air | Almost nothing: they dry and thaw very slowly. |
| Sliding | A drift, wheelspin or locked brakes heats the tyres, so they dry, thaw and shed mud up to four times as fast (on wood they still barely dry). |

The Snow car's studded tyres never ice. The Rally and Desert cars shed mud a little faster.

| Grip with a full | Road | Plastic | Wood | Penalty grass | Ice, bobsleigh | Dirt | Grass | Snow |
|---|---|---|---|---|---|---|---|---|
| Wet tyre | x0.85 | x0.7 | x0.15 front, x0.08 rear (Trackmania's sliding wood): see Wet wood below | x0.7 | x0.75 | x0.6, a mud road with a little more drag | x0.6, slick | x0.9 |
| Icy tyre | x0.5 | x0.5 | x0.5 | x0.5 | unchanged | x0.5 | x0.5 | unchanged |
| Muddy tyre | x0.7 | x0.7 | x0.7 | unchanged | unchanged | unchanged | unchanged | unchanged |

**Wet wood** is its own slide, not ice: a loose, playful power-slide. The tail steps out as you turn in or lift, the slide answers the steering at once (about 80 ms to most of the turn, platform ice 180) and sits at about 25 to 30 degrees at full lock (ice 25), and letting go straightens the car up in about 0.3 s where ice slides on for over a second; a slide keeps its speed and speedslides work. A lightly wet tyre is only a little loose (about 10 to 12 degrees at full lock a quarter wet, 16 to 19 half wet), and the tyres throw a spray of water droplets and mist that grows as they slide.

States in between count in proportion, and states together multiply, but never below 0.6 of what the worst one alone leaves. Dry, clean tyres drive every surface exactly as above.

**Vehicles.** The car you start with is PolyTrack's own car, which plays the part of Trackmania's Stadium car, and it never changes. A vehicle gate turns it into the Snow, Rally or Desert car, each with its own parts, wheels and colours, and the Stadium car gate gives back the exact stock car. The car stays through checkpoints and effect resets; a respawn gives back the car you had at that checkpoint, and starting over gives the Stadium car. Against the Stadium car on the same surface:

| Vehicle | Behaviour |
|---|---|
| Snow | Studded tyres: on platform ice it brakes in about a quarter of the distance and doesn't spin, on snow it grips almost like on the road, and its tyres never ice. About 0.86 of the grip on road, 1.1 on dirt and grass. A little slower to 100 km/h (x1.1), and drag holds it near 230 km/h. Softer, taller suspension. |
| Rally | Built for loose ground: about 1.45 of the grip on dirt and grass (on dirt it corners about as fast as the Stadium car on road) and 1.2 on snow, slightly less on road. It pulls well on dirt, grass and snow, and drag holds it near 260 km/h. Soft springs that soak up bumps. |
| Desert | The fastest top end (drag holds it near 330 km/h) and quicker to 100 km/h (x0.95), but it understeers on road (about 0.75 of the grip); 1.25 on dirt and grass. Very soft long-travel suspension that lands big drops without losing speed. |

**In the air** no car steers: the Snow and Desert cars used to turn on the steering in the air (21 and 48 degrees a second), which felt like Rocket League's air control and tipped them over in a jump. The brake in the air steadies every car the way the game's own does. The Snow, Rally and Desert cars also fly steadier: their softer, taller suspension threw the body off a ramp spinning harder than the Stadium car (off a kicker the Desert car pitched at up to 55 degrees a second where the Stadium car leaves at 24 to 40, and rolled), so in the air their pitch spin is eased back into the Stadium car's range and their roll spin eased away. Off a kicker at 120 km/h the Desert car was 51 degrees nose down 2 s into the flight and is now 24 (Stadium car 16); with the steering held through a 270 km/h jump it was on its side after 2 s and now flies as upright as the Stadium car. Their shapes and hitboxes are unchanged, and the Stadium car flies exactly as before.

| Effect | Behaviour |
|---|---|
| Turbo, super turbo, ultra turbo | A push that is strongest as you cross and fades over 1.0 s, 1.4 s or 1.8 s. Crossed at about 190 km/h, the car does about 385, 460 or 515 km/h a second later (280 with none). |
| Bumper, super bumper | One instant sideways kick as you touch it (flying over a plate does nothing; the gates kick as you drive through), about 130 km/h (super: 215), away from the line through the plate's centre along the way you are going, plus a hop that lifts the tyres off the deck so their grip does not scrub the kick straight off. Crossed at about 190 km/h the car is about 28 units (super: 54, almost three platforms) to the side a second later, its nose still pointing down the road; the first bumpers kicked at 50 and 85 km/h and moved it 8 and 15 units. |
| Vehicle gates | Snow, Rally, Desert and Stadium car gates (the Stadium car gate gives back the stock car). See Vehicles. |
| Reactor boost, super reactor boost | Two plates, each with an arrow. Cross one along its arrow and you get an up boost, against it a down boost, as in Trackmania 2020 (it goes by the way the car is moving; nearly sideways, by where its nose points). The boost lasts 6 s from the plate, used or not, and a later reactor plate starts it again. The boost only adds the jets' pushes while you hold the gas: nothing holds the car up, level or on a course, and its attitude, spin, momentum, gravity, the game's air damping and downforce are the stock car's own. **On the ground** an up boost does nothing (no hover: the car drives exactly as without it); a down boost presses the car into the ground (about 1.3 times the game's gravity, super 2.2), so it holds on over crests and walls. **In the air** (from about a tenth of a second off the ground, so kerbs and seams never start a climb) an up boost pushes it up along the world's up a little harder than gravity (super 1.6 times gravity) and a down boost pushes it down as hard as it presses; up or down, the jets also push it along the nose (where the nose points, so a car pitched down is pushed down too), as in Trackmania 2020 (you "accelerate towards where the nose of the car is pointing"). On an up boost with the gas held the nose drops about half as much as it otherwise would (leaving a ledge at 150 km/h: 25 degrees after 3 s and at most 30, against 39 and 63), without being held level. Leaving a ledge on the gas the car falls much slower than without a boost (in 3 s at 150 km/h it sinks about 5 units, the stock car 60; at 300 km/h 22, the stock car 78) and a super boost climbs (about 20 units at 150 km/h, 3 at 300); it holds its speed at about 150 km/h (super gains about 40 km/h in 3 s) and loses less at 300 (46 km/h, super 13, the stock car 111). Off a kicker at 320 km/h that throws the stock car about 9.5 units over the lip, a reactor boost peaks about 37 units up after 4 s and a super one is still climbing past 95 when the boost ends. Steering turns the car about its own up at about 70 degrees a second and stops turning it when let go; the course bends only as far as the push along the nose bends it (2 s of full lock: 8 to 21 degrees), so a car turned in the air flies on sideways until the jets bring it round. With no input it pitches and tumbles exactly as the stock car does, and the brake in the air steadies its pitch as in any jump. Over the last half second the pushes die away with the jets, and when the boost ends the car flies on with the speed it has. The jets glow cyan (super: purple): every flame comes out of the hub on the outside of its wheel and points straight out sideways, tilted down by the push (up for a down boost) and swung fore and aft with the steering, never more than 45 degrees off the axle; short on the ground, long in the air on the gas, and the ones on the outside of a turn flare. The numbers are estimates. |
| Slow motion | The car runs at half speed while the race clock keeps counting, until reset or respawn. |
| No engine, no brakes, no steering, cruise control | Lock out that input until reset. |
| No grip | Trackmania 2020's No grip: for 5 s the tyres keep about an eighth of their grip, so the car slides as on ice (full lock at about 200 km/h holds a slide of 12 to 14 degrees where the gripping car turns with 1), steers and straightens slowly like on ice, and keeps all of its drive. The grip eases back over the last 0.4 s. A Reset effects or Reset wheels plate, a checkpoint or a respawn ends it early. The tyres turn pale and glassy while it lasts, the banner shows NO GRIP with its time left and the Wheel info panel marks every tyre. |
| Fragile | A hard hit sends you back to the last checkpoint. |
| Reset effects | Clears every effect (turbos, reactor boosts, slow motion, the locked inputs, fragile, no grip). The car and its tyres stay as they are. |
| Reset wheels | Clean, dry tyres: wet, iced and muddy tyres go back to dry at once and no grip ends. Every other effect stays. |

Every effect block fires the moment the car first touches it (a bumper plate only with the car down on it, every other effect anywhere in the 5 units over its plate), with its hull or a wheel, anywhere on the plate from edge to edge (special gates and vehicle gates: as the car's nose reaches the arch). They used to fire when the car's middle reached the middle 12 units of the plate, about 5.7 units late: 165 ms at 120 km/h, 64 ms at 320. Plates side by side or back to back each fire as the car reaches them, and two bumpers touched on the same frame kick once.

The turbo roulette and the old reactor down and oriented plates are no longer offered in the menu, but tracks that have them still load and drive: the roulette picks turbo, super or ultra by the exact frame you cross it as before, an old down plate works as a reactor plate with its arrow turned round (crossing it forwards gives the down boost), and an old oriented plate works as a reactor plate. The round finish hoops are hidden the same way. All of these are among the 3,869 parts in the table (136 of them hidden).

Trackmania 2020 keeps its car and surface tunings in encrypted packs, so every number here is this project's own estimate, set relative to how Trackmania's Stadium car drives on its road (PolyTrack's stock car on the stock road) and measured with `tools/test/tmphys.mjs`. A Trackmania install was read only for its catalogue: the surface materials, the gameplay effect ids, the per-wheel states the car keeps (wetness, icing) and the editor's block styles and categories.

**Box gates** (Stadium, Box gates) come one per block, with any mix of left, right, top and bottom frame edges, so start, checkpoint and finish boxes can be any width and height. Pieces with the same checkpoint number count as one gate, and pieces stacked on each other meet with no gap.

**Floating checkpoints** (next to the expandable checkpoints in every gates tab) are the stock checkpoint's banner on a thin frame in the post colour: no posts, no floor and no collision, so they go anywhere in the air. The floating checkpoint is one fixed frame, a block wide and two layers high. The expandable floating checkpoint is one layer high and joins like the expandable checkpoints: pieces side by side make one wide frame, pieces stacked make a tall one (the sides between them, the banners under a piece and the bottom bars over one go), a piece placed against another takes its number, and Taller and Shorter in the Select tool add or take off a row of them. They join the expandable checkpoints that stand on a floor as well. The trigger fills the frame (`catalog.js` airCheckpoint, `tm_water.js` JOIN_VERTEX, `tools/test/cp_air.mjs`).

**Expandable checkpoints** (next to the finish boxes in every gates tab, and stock grey ones in the Road browser) are the stock platform, road or open road checkpoint, exactly as it looks, one block wide. Put them side by side, facing the same way or back to front, and they join into one wide checkpoint: the posts between them go and the banner runs straight across, like the stock wide checkpoint at any width. A piece placed against another takes its checkpoint number, so joined pieces count as one gate and show one number; their triggers meet with no gap. To make one taller, put an extension (posts and banner, no floor, in platform or road width) on top, or select a piece with the Select tool and press Taller (Shift + T) or Shorter (Shift + G): that adds or takes off a row of extensions across the whole checkpoint, one undo step each. The arch never collides, so a car can't hit a post that isn't drawn.

**Checkpoint colors.** A checkpoint in hand or picked with Select has two rows: **Ground** (Default, which follows the map's environment, Summer, Winter, Desert) and **Banner** (yellow, or one of eight colors; never red, that is the finish). Changing one leaves the other as it is, and all pieces of an expandable checkpoint change together. Blocks that also come in the Block colors have these in a third row, **Block color**, with the yellow banner only. Each pair is one value of the part's color byte: 0 to 3 is the yellow banner on Default, Summer, Winter or Desert ground, 48 to 55 the eight banners on Default ground, and 56 to 79 the eight on a fixed ground, `56 + (ground - 1) * 8 + banner` with Summer 1, Winter 2, Desert 3 (`cpPair`, `cpGround` and `cpBanner` in `tm_runtime.js`). A track with any from 48 up is written as a `PolyTrackBE1` code. Not So Weekly Shorts has the same table in `mod/nsws_checkpoints.js`; `tools/test/cp_colors.mjs` compares the two when `NSWS` is its folder.

**Finish boxes** (Gates in Plastic, Wood, Dirt and Grass, Box gates in Stadium, Ice gates in Ice) are see-through red blocks of finish trigger, one block wide and one block tall (or half as tall), as deep as the stock finish line. Stand one on any road or platform, beside another or on top of one: boxes that touch join into one bigger finish, drawn as one red sheet with a chequered finish frame round the outside of the whole shape (like Trackmania's finish gates), and their triggers meet with no gap. The car drives straight through them. A box leaves its bottom layer free, so it goes onto a road or platform without replacing it. They replace the round finish hoops, which are no longer in the browser; tracks that use hoops still load and finish as before.

**Pipes** (Pipes in Plastic, and road pipes with the stock road's grip in Stadium) are Trackmania's round tubes: the inside is one road wide with its floor at the road's deck, so the road, the open road and a platform curl up into a pipe through their entry pieces and join it edge to edge. There are straights (half, 1, 2 and 4 long), an end cap, curves of radius 30, 50 and 70, chicanes, gentle and medium climbs, open (half) pipes with curves and a piece that closes an open pipe into a full one, and start, checkpoint, finish and effect pipes whose triggers fill the whole tube, so a car on the wall or the ceiling crosses them too. Fast enough, the car rides up the wall and right round over the top. The platform kits (Plastic, Wood, Dirt, Grass, ice and the new snow platforms) also gained Trackmania's platform hills and jumps (crests, dips, kickers, a mound), obstacles (speed bump, block, posts) and diagonal edges; ice gained the bowl corners and curved walls the other kits have; Water has the water road (the stock road under a thin layer of water: wet tyres and spray); and Stadium has small and large grandstands and an arch over the road.

### Fine grid

The grid button (bottom left) now has three steps: large (a whole block), small (a quarter of a block, 5 units) and fine (half of the small step, 2.5 units). On the fine grid every block moves in 2.5-unit steps, sideways and in height (the height buttons and keys go up and down by half a layer). Stock blocks and gates do too: the physics engine only takes them at whole steps, so there they are built like blocks turned by 45 degrees (`offGrid` in `tm_runtime.js`). The cut and copy box goes fine too: its cells are 2.5 units, sideways and in height (half a layer tall), and it starts on the cell under the cursor; it takes a block when something you can see of it is in the box, so the air beside or over a block takes nothing. A track with blocks on the fine grid exports as a normal `PolyTrackBE1…` code with a flag for half steps (see [docs/TRACK_CODE_FORMAT.md](docs/TRACK_CODE_FORMAT.md)).

### Select

**Select** (above Erase in the category column) puts nothing in hand: click a block on the track to select it. It lights up blue and a panel at the bottom gives its name and what you can do with it. Click the same spot again and the next block there is selected instead: blocks crossing on one tile, two z-fighting on one surface, or one hidden inside another (everything in the tile the click went into counts), with "1 of 2 here" in the panel. A click on empty ground lets go. While Select is on, the block under the cursor gets a faint outline.

- **Pick** (G): take a block like this one in hand, with its turn and colour, and go back to placing.
- **Turn** (R): turn it in place, by 45 degrees when the step button says 45°.
- **Move** (arrows in the panel, or Shift + arrow keys): one grid step left, right, away or toward, by the camera's view; **Up** and **Down** (Shift + Page Up / Page Down) one layer, half a layer on the fine grid. It will not go below the ground.
- **Colour**: the same choices as the block menu.
- **Delete** (Delete, X or Backspace).

Each change is one undo step. Esc lets go of the selection; picking anything from the menu, copy, cut or paste leaves Select.

### Between building and testing

- **Driving line:** every Test run is recorded. Back in the editor, the line you drove is drawn on the track, coloured from blue (slow) to red (your top speed), with a pin where the run ended: green on a finish, red where the car stopped, fell or was reset. Hover the line to see the speed and race time at that point.
- **Runs** (the tab next to the track name): it shows your last time, and opens a list of the runs since the editor opened, with the finish time and gap to the best, or how many checkpoints a run reached. Click a run to show its line; **Go to end** moves the camera to where it ended. **Line: On/Off** hides or shows the line.
- **GPS** (the tab after Runs): shows players the route, like the GPS triggers in Trackmania. Drive the route in Test, press **Add GPS** (it takes your best run; **Run** picks another) and click the track where the trigger goes. Click a trigger again to remove it; **Width, length** and **Height** set the size of the next one, and a GPS can have several. When a car drives into a trigger the camera follows that run, while the player's own car and the race clock carry on. It goes back to the car when the run ends, on a respawn, a restart, a camera change or the finish. **Starts at** and **Ends at** show only part of the run, and **From the trigger** starts it where the run goes through the trigger. The camera is behind the car or in the cockpit, and a GPS can also stop as soon as the car leaves the trigger, or play only once per run. Triggers can't be seen while driving. A track holds up to 16 GPS, saved in its code; its id, leaderboard and driving stay the same.
- **From checkpoint** (beside Test): a Test can start at any checkpoint just as one of your test runs went through it: the same spot, speed, spin, race time, checkpoint count and car (a vehicle gate before it counts). Each checkpoint gets a tag (expandable pieces side by side with one number share one); click it, or the track next to it. If several runs went through it, each one gets a coloured arrow where its car was and a row in a list with its speed and time there: pick one. A short **Get ready** holds the car first (the clock waits, and keys you press count straight away). One you haven't driven through yet starts from a standstill at its respawn point at 0:00. Restarting during that Test goes back to the same spot. Every start from a checkpoint is a run of its own in the Runs list ("From CP 1 of #2"), and its own crossings can be picked later too. A run from a checkpoint finishes with **FROM A CHECKPOINT** instead of a personal best: it sets no best, adds no ghost and, embedded in NSWS, is never sent as a run. Esc cancels the pick. The ✕ on a run in the Runs list deletes it.
- **Recovery:** unsaved changes are copied to the browser every few seconds. If the tab closes or crashes before you save, the editor offers them back the next time it opens. Embedded in NSWS, NSWS saves the track instead.

### Plain mode

Embedded in Not So Weekly Shorts, **Turn off Better Editor** puts the editor in plain mode (`TM.ui.setPlain` in `tm_menu.js`, the bridge's `plain` message): the tools stay (Select, cut and copy, the driving line, Runs, From checkpoint), and everything a stock `PolyTrack2` code cannot carry is put away, so the track's code still loads in PolyTrack itself. Hidden while it is on: the new block categories and the Road browser's kit shapes, the fine grid step, the 45° step, the checkpoints' Banner row, Royale spawn picks, Assets, Auto deco and GPS. It switches at once with the track open. A track that already has such things keeps them and gets a note that its code won't load in the main game.

### Auto deco

The **Auto deco** tab beside Assets decorates the open track around its route, the way a person would in the editor rather than by scattering blocks. Pick a theme (Meadow, Autumn, Winter, Desert), a scene (Creatures, Town, Old stones, or Surprise me) and how much (Light, Normal, Lots), then **Decorate**. The theme follows the map's environment until you pick another. With no finished Test run of the route as it is now, it asks first: **Test run** starts one and brings the panel back afterwards, **Decorate anyway** goes on with a guessed route. A run stops counting when the road or the gates change. Every press uses a new seed, which only chooses between things that suit this route, so pressing it again gives a different decoration in place of the last one. It is one undo step, and **Remove** takes the last decoration away. It never moves or removes the track's own parts, and recolours only the road and, if you ask for it, the checkpoint banners (see below).

- **The route.** It uses the line of your best Test run since the editor opened (or your last one), so scenery keeps clear of where you actually drove and flew. With no run yet it follows the road from the start through the checkpoints to the finish, driving over road it already crossed where the route shares it, and bridging only real gaps as jumps.
- **Clear of the driving.** Scenery stays off the road, the space over it, the layer under it and the driving line (with more room round jumps). After a Test run nothing at all, ground included, goes where the car's body went. Without one the route is a guess: it cannot know shortcuts, wide lines or where a jump really flies, and ground or scenery can end up in their way, so drive a Test run first.
- **The underbody, always.** Under every road piece it places the stock block whose top follows the road's deck exactly (flat, 1:2 and 1:4 slopes, quarter-pipe feet, gates; measured from the meshes by [tools/autodeco/twins.js](tools/autodeco/twins.js) for every stock and new road piece), fills it down to the floor and widens it a cell beside the road. Anything still open under a deck (pieces side by side on the fine grid, a turn's corner cells) gets a block under it too. A last pass closes what is left whatever the part is (road on its side, the track's own blocks, pillars, the ground itself), with blocks on their sides for gaps a tile wide, and turns bare floor walled in by ground into ground. It leaves open only what a car may drive in: space over any track part, beside a lower road, in front of a driving face or under an upside-down one, and floor beside road a layer or less off it. A gap too small for any block also stays. Banked pieces with no matching block get a level plinth under their low edge. Road more than 16 layers up (30 on a track that never goes higher, which gets a mountain) gets a floating island instead: every cell within two of the road, level with its underside, three layers thick, rounded at the corners, with a ragged rock underside.
- **In your own words.** The box at the top takes a description ("snowy village by a big lake, 2 dragons, no bridges"): seasons, places, creatures, buildings, bridges, land, numbers, colours, "lots of", "no" and "only", with small typos forgiven. It is read in the page by a word list ([tm_autodeco_prompt.js](tm_autodeco_prompt.js)), nothing is sent anywhere. What is not mentioned stays up to the seed, where it all goes still comes from the track, and the panel says what it understood, what it did not and what there was no room for. Cities, countries and other named places are in [tm_autodeco_places.js](tm_autodeco_places.js), and so are holidays: Christmas, New Year, Halloween, Easter, Lunar New Year, Diwali, Hanukkah and others get their own scenes ([tm_autodeco_rules.js](tm_autodeco_rules.js)), only when the box asks for one.
- **Better Editor blocks on or off.** Off, everything is built from blocks the main game has, trees, rocks and water too ([tm_autodeco_nature.js](tm_autodeco_nature.js)), so the decoration adds nothing that needs Better Editor. **Better Editor terrain** does the same for the ground alone.
- **Terrain.** Smooth lays the ground with slopes, Blocky with whole steps ([tm_autodeco_smooth.js](tm_autodeco_smooth.js)).
- **Precision.** How finely the map is worked out, from Low (fewer parts, for slow computers) to Ultra high (more plants, houses and detail, and more parts).
- **Match road color** (on to begin with) gives the road one colour that suits the map, its start, checkpoints and finish too; Remove gives it its own back. **Match checkpoint color** (off to begin with) does it for the banners over the checkpoints, never the finish. Such a track needs Better Editor.
- **Versions.** The panel keeps the last 15 decorations, also over a page reload, and Back and Forward put one in the place of another. What you mark under **Keep for the next one** (the village, the main building, a bridge) stays where it is while the rest is made again.
- **An area.** With **Decorate: An area**, two clicks pick a part of the map, and only that part is decorated or cleared.
- **One main building.** On tracks that suit it, one big castle, church or palace stands at the end of the drive, centred on the road, with calm ground round it.
- **One scene per map.** The seed picks a scene that suits the theme (a valley of dinosaurs, a village by a lake, a harbour, a castle, a temple in the maples, a mammoth steppe, a lost city and more), and everything belongs to it: land, water, trees, creatures, buildings, bridges and what they are made of ([tm_autodeco_land.js](tm_autodeco_land.js), `STORIES` and `LOOKS`).
- **The land.** One height field over the whole map, a tile exact: level beside the road, then rising or falling away in hills, terraces and cliffs, grass on top and rock down the sides, with slopes where it is gentle. A road high up gets a mountainside, one in the sky gets floating islands.
- **Bridges.** Where the road runs straight and level over the floor with nothing beside or under it, a bridge can carry it over a river instead of earth: arch, viaduct, trestle, suspension, cable-stayed, truss or covered, in the map's materials, as wide as the road, with more supports the longer it is.
- **Sites.** Water goes where the route leaves the most room, best inside a bend. Every spot round the route is then scored (room, how long the driver sees it, distance, what it should be next to): the main building goes where the road looks longest, houses stand close together with their doors to the road, and animals, in the Creatures scene or when the box asks for them, gather at the water.
- **Builds.** Creatures are shaped from a body plan with its own proportions, pose and colours each time and covered with sloped blocks and beams down to the finest step; buildings and bridges come from a construction kit ([tm_autodeco_builds.js](tm_autodeco_builds.js)). Whatever is not joined to the ground is left out, and no two colours lie in one plane, so nothing flickers.
- **Woods** are thick and tall in the middle, thin out to bushes at the edge, keep to one kind of tree in one colour each, and stand more outside the bends. Rocks lie under the cliffs and along the shores.

The scenery comes from the **Scenery** category, right below Grass ([tools/blocks/scenery.js](tools/blocks/scenery.js)), in seven tabs, Festive and Sky among them: Rocks (rocks from pebbles and scree to slabs, wedges, a standing stone and a row of rocks; boulders round, angular, flat-topped, split, balanced, leaning, piled and huge; formations: a spire, cliffs, cliff walls that join end to end in three lengths and heights with a corner, a ledge, an overhang, hoodoos, a mesa, a butte, basalt columns and steps, a ridge, a rock arch, a natural bridge and a rock tunnel you can drive under or through, standing stones, a crag and a rock pinnacle; crystals: clusters, a big crystal, a pillar, small ones, a geode, a crystal boulder, a crystal field and an ice spire), Trees (six sizes up to a giant, a bent and a tall one, pines up to a giant one, a palm and a dead tree), Plants (bushes, tall grass, cacti and a log), Buildings (a cabin, a house, a grandstand and the landmarks: a windmill, a ruined tower, a lighthouse, a water tower, a church, a clock tower, a watchtower, a stone tower, silos, a radio mast, a wind turbine and an obelisk, 30 to 67 units tall) and Roadside (a fence, a stone wall, a lamp post and a flag). They can be placed by hand too.

- **Grass on rocks.** The toggle at the top of the Scenery blocks turns the grass on top of rocks, boulders and formations off, for every one you place from then on (the thumbnails show which). Winter snow and desert sand stay. To change one already placed, pick it with the Select tool and press Grass. A bare rock is its own block, so tracks keep it.
- **Flat ends.** Cliff walls and the other layered rocks are cut flat at the block's edge so they join. Where two stones share that plane, only one of them is drawn there (`flatCuts`), so an open end does not flicker. The collision mesh keeps the whole faces.
- **Random blocks.** The dice at the start of each Scenery section puts a random block from that section in your hand, and a new one after each you place, so a few clicks make a varied outcrop or wood. Holding the mouse down places one per tile. Picking any other block ends it.

- **Solid,** except tall grass and clouds. A car hits trunks, rocks, walls, poles, bushes and cacti, and can land and drive on rocks and roofs, gripping like stock road; the collision is the drawn shape. Tall grass is drawn only, so cars drive straight through it.
- **Recolourable like the game's own blocks**, with the same colour buttons beside the block list. Default follows the environment. Summer is as modelled, Winter puts snow on everything that faces up, and Desert dries the leaves and grass and turns rock and stone to sandstone. Each of the nine custom colours (black, red, orange, yellow, green, teal, blue, purple, brown) paints the block's main part in a shade that suits it: leaves and needles, grass, cacti, rock and stone, a dead tree's or a log's bark, fence planks, roofs, flags, lighthouse stripes, the water tower's tank, the radio mast's bands, seats and canopies, the lamp post, windmill sails, wind turbine blades and ice crystals. Trunks, plaster walls, windows and the grass under a tree keep their colour.

Only scenery blocks and stock parts are added, and both are solid (apart from tall grass), so a car that leaves the road hits them or lands on them. A decorated track is not bit-for-bit the same to drive, even on the road: a stock block touching the underside of a deck moves the car by millionths of a unit, and our blocks share one collision mesh with the background mountain. That cannot be felt, but an input-only replay recorded on the bare track (a personal best, a ghost) can drift until it misses the finish. Decorate before setting times.

## Track codes

A track with only stock blocks still exports as a normal `PolyTrack2…` code with the same track id as before. A track with new blocks exports as `PolyTrackBE1…`: the same layering as PolyTrack2, but with two-byte part ids and a catalogue version. The byte layout is in [docs/TRACK_CODE_FORMAT.md](docs/TRACK_CODE_FORMAT.md).

New block ids start at 1000 and never change: [tools/blocks/ids.json](tools/blocks/ids.json) only ever gets new entries. Stock PolyTrack rejects BE1 codes as invalid.

## Adding these blocks to your own PolyTrack build

This section is for anyone running a modified PolyTrack (a fork, a site or a private build) who wants these blocks, codes and physics. It assumes 0.6.2 bundles. Other versions have the same structure but different minified names.

### 1. Copy the files

| File | Purpose |
|---|---|
| `tm_parts.js` | The part table: ids, names, editor tabs, tiles, trigger boxes, colours, surfaces. Generated. |
| `models/tm_blocks.bin` | All block geometry. Generated; must match `tm_parts.js` (its size is checked). |
| `tm_runtime.js` | Loads geometry, reads and writes BE1 codes, feeds physics, runs surfaces and effects. Defines `self.TM`. |
| `tm_menu.js` | The block browser in the editor. Optional if you build your own menu. |
| `tm_water.js` | Page only: the see-through materials for water and finish boxes (touching blocks drawn as one), splashes and spray, and the per-car hooks (`TM.water.track` / `update` / `dispose`). |
| `tm_vehicles.js` | Page only, after `tm_water.js`: the Snow, Rally and Desert car looks and the wet, icy and muddy tyres. It rides on `tm_water.js`'s car hooks and works the vehicle and tyres out from the car's state (with the runtime's own `TYRES`), so nothing comes back from the worker. |
| `tm_lights.js` | Page only: night lights (`NightLights`). The lit faces of scenery (the `SceneWindow` paint on lamp posts, windows and the lighthouse's lamp room) glow as the track's sun direction nears night (from about 17:30, full from 19:00) and light the blocks and the ground round them: the block and ground materials get a loop over the 12 lamps nearest the camera, with no three.js lights. |
| `tm_zfight.js` | Page only, after `tm_runtime.js`: no flicker where faces of two parts lie in the same plane (z-fighting). Each placed part gets a rank for each way its faces look, among the parts it shares planes with, and the block material's vertex shader draws those faces a hair closer per rank (upright ones: the losing faces a hair further), so the same part always wins (signs and gates, then roads, then planes, then blocks, then scenery). Visual only: tracks, physics, picking and shadow maps are untouched. |
| `tm_touch.js` | Page only, after `main.bundle.js`: the editor on touch screens (hold buttons, sizes, the folding block list). Works through `self.__beCupEditor.hand`, which `tools/patch.js` adds. |
| `tm_pad.js` | Page only, after `main.bundle.js`: the editor with a controller. The menus use `nsws_padnav.js`, and Tests `nsws_gamepad.js` and `nsws_wheel.js`: copies of Not So Weekly Shorts' `mod/` files, to be kept equal. |

The page loads them before the game bundles:

```html
<script defer src="tm_parts.js"></script>
<script defer src="tm_runtime.js"></script>
<script defer src="tm_menu.js"></script>
<script defer src="tm_water.js"></script>
<script defer src="tm_vehicles.js"></script>
```

The physics worker needs the first two as its very first line, because the part enum is built when the bundle starts:

```js
importScripts("tm_parts.js", "tm_runtime.js");
```

### 2. Apply the bundle changes

[tools/patch.js](tools/patch.js) holds every change as a find-and-replace on the formatted 0.6.2 bundles in `_original/formatted/`. Each one has a short name, and the build stops if any of them no longer matches exactly once. On another version, find the same spot by what it does. In order:

**Main bundle (`main.bundle.js`)**

| Change | Why |
|---|---|
| Part id enum calls `TM.addEnum(e)`; categories get one entry per name in `TM_DATA.families` (Plastic to Grass) | The game validates ids and names categories from these enums. |
| Part definitions array concatenates `TM.parts` as definition objects | New blocks become real parts: tiles, triggers, start offsets, colours. The constructor's duplicate-tile check uses a Set, because big blocks have many tiles. |
| Part loader: new parts get a lazy colour map and skip the GLB lookup | A block's mesh is built only when a colour is first asked for, from `TM.renderArrays`. |
| `getPhysicsParts` skips new parts and appends `TM.proxyConfigs()` | See section 4. |
| Checksum check skips ids from 1000 | New parts have no stock checksum. |
| `getCategoryMesh` gets cases for the new categories | Category thumbnails. |
| TrackData writer: two-byte ids and the catalogue version when a track has an id above 255; `~BE1` save-string prefix; `PolyTrackBE1` export prefix | The format. Tracks with only stock parts still write the stock format byte for byte. |
| `fromSaveString` and `fromExportString` try `TM.fromSave` / `TM.fromExport` first | Reading the format. See the `tmCtx` block in `patch.js` for the context object. |
| Track ids of tracks with new blocks go into `TM.extTrackIds`; the leaderboard upload returns early for them | Never send unverifiable runs to Kodub. |
| Full scene rebuild only visits parts that are placed | 2,413 more parts would make every rebuild slow. |
| Placing and removing parts, building the track's meshes and the block material call `TM.zfight` | No flicker where parts share a plane (`tm_zfight.js`). |
| The car's visuals call `TM.water.track`, `TM.water.update` and `TM.water.dispose` | Water splashes, vehicle looks and tyres (`tm_water.js`, `tm_vehicles.js`). |

**Editor bundle (`112.bundle.js`)**

| Change | Why |
|---|---|
| Thumbnail renderer handed to `TM.ui.setThumbnailRenderer` | Thumbnails draw only when on screen. |
| New parts go into `TM.ui.add(panel, button, image, part)` instead of the stock column | The tabbed browser. New categories are inserted under the eraser. |
| Category and environment changes skip eager thumbnails for new parts (`TM.ui.skipEager`, `TM.ui.refresh`) | Rendering hundreds at once stalls the editor. |
| Part selection calls `TM.ui.onSelect`; placing calls `TM.ui.onPlaced` | The browser follows the pipette, and the Recent tab fills up. |

**Physics worker (`simulation_worker.bundle.js`)**

| Change | Why |
|---|---|
| The same enum, category and part definition changes as the main bundle | The worker has its own copy of the part table. |
| `fromSaveString` tries `TM.fromSave` first | The worker reads tracks as save strings. |
| The car setup calls `TM.prepareCar(...)`, uses its vertices and record count, and maps ids through `TM.physicsId` | See section 4. |
| The per-frame wrapper around `updateCarModel` calls `TM.fxControls` before, `TM.fxSkip` to hold frames, and `TM.fxStep` after | Surfaces and effects. |

### 3. Runtime API (`self.TM`)

| Member | Use |
|---|---|
| `parts`, `byId`, `data`, `version` | The part table, parts by id, the raw table, catalogue version. |
| `isTM(id)`, `addEnum(enum)` | New-part test (`id >= 1000`); adds names and ids to an enum object. |
| `palette(part)`, `ranges(part)` | Colour slots and tile ranges for a part definition. |
| `load()` | Page side: fetches `models/tm_blocks.bin` once, returns a promise. |
| `renderArrays(id, slotColors, toRgb)` | Non-indexed positions and colours for one colour slot. `toRgb(hex)` returns linear `[r,g,b]`. Pass THREE.Color values so they match stock vertex colours. For water and finish boxes it also returns `groups` (`[first vertex, count, material]`): material 1 is drawn with `TM.water.material(three)`, asked for straight after, which gives the water or the finish box material (`renderArrays.seeThrough` says which). |
| `prepareCar(carId, mountainVertices, mountainOffset, track, rotatedTiles)` | Worker side. Returns `{ vertices, records }`: the mountain mesh with new-block collision appended, and how many part records the physics will get. |
| `physicsId(id)` | The one-byte id to write into the physics record, or `null` to leave the part out. |
| `proxyConfigs()` | Extra part configurations for the physics Init message. |
| `fxControls(carId, controls)`, `fxSkip(carId, heap)`, `fxStep(carId, heap, stateBuffer)` | The per-frame hooks. |
| `fromSave(str, ctx)`, `fromExport(str, ctx)` | Read BE1 codes. Return `null` for anything else, so the stock readers can run next. |
| `SAVE_PREFIX`, `EXPORT_PREFIX`, `extTrackIds` | Format prefixes; ids of tracks that must not be uploaded. |
| `HALF_STEPS`, `halfSteps(track)`, `fineOk(id)` | The fine grid: the byte widths flag for half-step positions, whether a track has any part off whole steps, and whether a part may be placed there (ours and not a gate). |
| `cellsOf(v)`, `tileCells(x, y, z)`, `tileKeys(x, y, z)`, `tileInBox(...)` | The whole tile cells a (possibly half-step) tile covers, for the editor's part grid, and whether a tile overlaps a box of cells (last argument the cell size: 1, or 0.5 for the fine grid's cut and copy box). |
| `partInBox(part, x0, y0, z0, x1, y1, z1, cell)`, `shapeTris(entry)` | Cut and copy: whether a box (first and last cell, both included, cells `cell` tiles wide: 1, or 0.5 on the fine grid) takes a placed part, by what is drawn of it rather than its tile cells (the empty inside of a corner or the air over a slope takes nothing; drawing past a block's own cells, like a slope fill's, counts); and what is drawn of a part, 9 floats a triangle in its own frame. |
| `surfaces` | Grip, launch, bounce and drag per surface. Tune here. |
| `zones(track)`, `surfaceIndex(track)`, `surfaceAt(index, x, y, z)` | A track's effect and gate zones, and the surface at a point. The page uses them for water and vehicles. |
| `fxTouch(zone, x, y, z, qx, qy, qz, qw)` | Whether a car at that position and quaternion touches an effect zone (its hull with its wheels, `FX_BOX`): the first-touch test the physics fires effects on, shared with the page's banner and wheel looks. |
| `bumperTouch(zone, points, x, y, z, qx, qy, qz, qw)` | Whether a car already in a bumper plate's zone is down on it (`points`: where its wheels meet the ground, 3 numbers each): what the kick and the banner fire on. Always true for a bumper gate. |
| `VEHICLES`, `vehicleGates`, `WATER`, `TYRES` | The cars (with `look` hints for drawing them), which gate gives which car, water, and the tyre model: the table of what each surface does to wet, iced and muddy tyres, `step` (one physics frame of a tyre) and `grip`. `tm_vehicles.js` and `tm_hud.js` step their tyres with this same code. |
| `ui` | The block browser hooks (`tm_menu.js`). |

### 4. How the physics fits in

The physics engine (`polytrack_physics.wasm`) is stripped and reads part ids as one byte, so new blocks can't be registered with it by id. Instead:

- **Collision:** every new block's collision triangles are transformed into world space and appended to the mountain (terrain) mesh the engine already takes for each car. Rotations are exact integer matrices (`rotations` in `tm_parts.js`, derived from the game's own quaternions), so every machine gets the same floats.
- **Gates:** checkpoints, finishes and starts need the engine's trigger boxes. Each distinct trigger box is a proxy part with a spare one-byte id (190 and up), registered through `proxyConfigs()` with a tiny triangle far below the world. A gate block writes its proxy id in the part records.
- **Surfaces:** each physics frame, `fxStep` looks up the block under each wheel's contact point and writes that wheel's friction slip. These are Bullet `btWheelInfo` structs: 284 bytes each, contact normal at +0, contact point at +16, in-contact flag at +84, friction slip at +228, suspension force at +276. The wheel array pointer is at `car + 32` then `+144`; the rigid body is at `car + 36` (linear velocity at +312, angular at +328, inverse mass at +344). The car object comes from the engine's `unordered_map<int, Car*>`, with its bucket array pointer at address 18848 and bucket count at 18852 (`carPointer` in `tm_runtime.js`).
- **Effects** add velocity or mask inputs in the same frame hooks, so ghosts, replays and the game's own run verifier all see identical runs. Slow motion holds every other frame and advances the engine's frame counter at `car + 172`.
- **Surfaces inside a block:** a part can list boxes in its own frame (`r`) with their own surface, such as grass strips or dirt verges. Everything else on the part uses its own surface (`u`). On the new surfaces, launch, engine and brake effects count by the share of wheels on each.
- **Vehicles:** a vehicle gate changes the car's grip, engine, top-end drag, flight steadying and suspension (spring, damper and rest length fields of the wheel structs). The Stadium car gate writes every changed field back to the stock value read on the first frame.

These offsets are for the 0.6.2 engine, whose wasm is the same file as 0.6.0. A different engine build needs them checked again.

**Physics versions:** `physics.json` holds the physics version and, for each earlier version, a commit that still drives that way. Any change to how cars drive (the physics in `tm_runtime.js`, collision meshes, a part's surface or effect data) runs `node tools/physics-bump.js` first and goes in with the bumped file. Not So Weekly Shorts uses it to move older leaderboard times to an Old physics board and to replay them on their own commit.

### 5. Data formats

`tm_parts.js` sets `self.TM_DATA`:

| Field | Meaning |
|---|---|
| `parts[]` | `n` name, `i` id, `l` label, `t` tab, `s` section, `f` category (index into `families`), `b` bounds, `c` tile ranges `[[min],[max]]`, `m` render meshes, `ph` collision mesh, `d` trigger box, `o` start offset, `x` effect zone (`type`: Turbo, Super, Ultra, Roulette, ReactorUp, ReactorDown, Reactor2Up, Reactor2Down, ReactorOriented, Reactor2Oriented, Bumper, Bumper2, NoGrip, ResetWheels, CarSnow, CarRally, CarDesert, CarStadium, Water and the rest), `p` proxy id, `u` physics surface, `r` surface boxes, `h` hidden: still loads and works on tracks, but the editor's menu no longer offers it (the turbo roulette, the old reactor down and oriented plates and the round finish hoops) |
| `families` | Category names in `f` order: 0 Plastic, 1 Wood, 2 Stadium, 3 Ice, 4 Water, 5 Dirt, 6 Grass. The game's category enum value is `f + 9`. |
| `materials`, `materialNames` | Default colour per material index |
| `palettes[f]` | Colour slots per category: environments 1-3 and custom 32-40, as `{ id, colors: { material: hex } }` |
| `noPhysics` | Material indices that are drawn but never collide (water, finish boxes) |
| `rotations[axis][rotation]` | 3x3 integer matrices, row-major |
| `proxies` | Proxy ids with their trigger box and start offset |
| `binBytes`, `hash`, `version`, `tabs` | Integrity, catalogue version, menu tab order |

`u` is the `SURFACES` index in `tm_runtime.js`: 0 plastic, 1 wood, 2 penalty grass, 3 platform ice, 4 bobsleigh, 5 dirt, 6 grass, 7 snow, 8 road (the bump road: stock grip, its own entry); absent means the stock road. An `r` entry is `[[lo], [hi]]` (penalty grass) or `[[lo], [hi], u]`.

Each mesh entry is `[material, positionsOffset, floatCount, indicesOffset, indexCount]` into `models/tm_blocks.bin`: Float32 positions and Uint16 indices, every chunk 4-byte aligned. Positions are in the part's frame: the origin at the block centre, y up, travel at rotation 0 along -z, one block 20 units wide and 5 units per layer.

## Making your own blocks

Blocks are defined in code in [tools/blocks/catalog.js](tools/blocks/catalog.js) (plastic, wood, dirt, grass and the road kit), [tools/blocks/ice.js](tools/blocks/ice.js) (ice) and [tools/blocks/shared.js](tools/blocks/shared.js) (Stadium and water), [tools/blocks/pipes.js](tools/blocks/pipes.js) (pipes) and [tools/blocks/extras.js](tools/blocks/extras.js) (platform hills, obstacles and diagonals, snow platforms, the water road, stands) and [tools/blocks/scenery.js](tools/blocks/scenery.js) (the Scenery category: faceted rocks, trees, plants and buildings) and [tools/blocks/stockblocks.js](tools/blocks/stockblocks.js) (the stock game's shapes in each kit's look: [tools/blocks/stock/parts.js](tools/blocks/stock/parts.js) reads the stock part list out of the game and its models, and the kit's pattern is cut into the driving faces), using the helpers in [tools/blocks/geom.js](tools/blocks/geom.js): profile sweeps along paths, surface patches, prisms and boxes. Colours are in [tools/blocks/build.js](tools/blocks/build.js).

```bash
cd tools && npm install
node blocks/build.js
```

This writes `tm_parts.js`, `models/tm_blocks.bin` and `docs/BLOCKS.md`. New names get the next free id. Never renumber or remove entries in `ids.json`, or existing codes will point at the wrong blocks.

Auto deco reads `tm_autodeco_data.js`, made by `node tools/autodeco/twins.js` (which stock blocks fit under each driving part, from the meshes; about 5 minutes) and then `node tools/autodeco/data.js` (`solids.js` there reads the shapes of the stock blocks). Run both again after adding road blocks. To check it, `node tools/autodeco/check.js` decorates every bundled track and looks for mistakes, `node tools/autodeco/bench.js <out dir> [names...]` draws each creature, building and bridge, and `node tools/test/autodeco.mjs <code file> [theme ...]` does it in the editor (with `GPU=1` for screenshots as the game looks).

Rules the build enforces: no geometry below the part's own layer, known materials only, and no more than 66 distinct trigger boxes (the spare one-byte ids).

## Rebuilding everything

```bash
cd tools && npm install
node build-all.js
```

This formats `_original/app` into `_original/formatted`, copies the assets to the root, generates the blocks, then applies `tools/patch.js`. `tm_runtime.js`, `tm_menu.js`, `tm_water.js`, `tm_vehicles.js` and `tm_tools.js` are edited by hand and are not regenerated.

## Repository layout

| Path | Contents |
|---|---|
| repository root | The playable game |
| `_original/app` | Untouched PolyTrack 0.6.2 files |
| `_original/formatted` | The same bundles, formatted; the input to `patch.js` |
| `tools/blocks` | Block generator |
| `tools/autodeco` | Auto deco's tables (road ground fits, part ids, orientations) and an offline renderer |
| `tools/patch.js`, `tools/deobfuscate.js`, `tools/build-all.js` | Build steps |
| `tools/physics-bump.js`, `physics.json` | Physics version for leaderboards that keep runs (see How the physics fits in) |
| `tools/test` | Headless Chrome tests that drive real cars (they expect Chrome at the standard Windows install path) |
| `docs` | Block list, track code format, a map of the formatted code |

## Known limits

- The catalogue follows Trackmania 2020's block families for plastic, wood, ice, water, dirt and grass, plus the bump road and stadium scenery. It is not a complete copy of every Trackmania block: there are no castle roads, no snow roads (only snow platforms) and no pipe junctions.
- On the tightest plastic loop (radius 20), a car can lose the loop if it steers at the wrong moment.
- `models/tm_blocks.bin` is about 66 MB (about 30 MB compressed), so the first load takes longer than the stock game.
- The code under `_original/` and the formatted bundles keep PolyTrack's minified names. [docs/MODULE_MAP.md](docs/MODULE_MAP.md) says where things are.
