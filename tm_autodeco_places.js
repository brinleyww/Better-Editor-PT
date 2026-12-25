// Auto deco's reader: what the player typed ("mimic tokyo", "new york but snowy", "beach, then jungle, a volcano at the
// end") -> what the map is to be. Plain word lists and rules that run in the page and in the worker; nothing is sent anywhere.
// Loaded before tm_autodeco_prompt.js, whose read() hands over to this one.
//
// PLACES: cities, countries, landmarks, kinds of place, seasons, moods, games and films, one line each. A place takes over
//   everything from its parents that it does not say itself. THINGS: what can stand on a map, with its names in English,
//   Spanish, French, German and Portuguese, whether we can build it, and the nearest thing we do.
// read(text) -> the wish tm_autodeco_prompt.js always gave ({want, no, theme, look, ruin, kind, only, heard, missed}) and
//   place, style, kindOf, must [{key, label, n, size, colour, where, asked, can, nearest, part}], avoid, sections [{from, to, blend (how long the change over
//   takes, all three as parts of the drive), name, theme, style, look, must}], colours, plants, water, land, amount, light, moods, fixed, cannot, unknown, reading.
//   Also clear (free tiles beside the road, clearOf: of which things), must[].side, notAt, max (at most n), sections[].avoid (refused there only).
// able: the keys of THINGS the land really builds. Whoever builds a new one adds its key (TM.autodecoPlaces.able.add('neon')):
//   from then on it is asked for by its own name, until then the nearest thing is, and the player is told so.
(function () {
  'use strict';
  const root = typeof self != 'undefined' ? self : globalThis;
  root.TM = root.TM || {};

  // ==== colours =======================================================================================================
  // The game has no pink: purple is the nearest.
  const COLOURS = {
    red: [33, 'red crimson scarlet rojo roja rouge rot* rote roten vermelho vermelha'],
    orange: [34, 'orange naranja anaranjado laranja'],
    yellow: [35, 'yellow gold golden amarillo amarilla jaune gelb gelbe amarelo amarela dorado dourado'],
    green: [36, 'green verde vert verte grun grune gruen grunen'],
    teal: [37, 'teal turquoise cyan aqua turquesa turkis'],
    blue: [38, 'blue navy azul bleu bleue blau blaue blauen'],
    purple: [39, 'purple violet lila morado morada roxo roxa violett magenta lilac lavender_coloured'],
    pink: [39, 'pink rosa rosado rose-coloured cherry-coloured'],
    brown: [40, 'brown marron braun braune marrom cafe-coloured'],
    black: [32, 'black negro negra noir noire schwarz schwarze schwarzer preto preta pitch-black'],
    grey: [1, 'grey gray gris grau graue cinza silver'],
    white: [2, 'white blanco blanca blanc blanche weiss weisse weissen branco branca'],
    beige: [3, 'beige cream tan sand-coloured'],
  };

  // ==== things ========================================================================================================
  // key: [label, how, names]. how: 'y' built now; 'city' built by tm_autodeco_city.js; 'part:Name' a Scenery part of that name
  // is there and has to be placed; 'no:key:words' not built, key (may be empty) is the nearest and words say it.
  // names: a space between two, _ inside a name of several words. Plurals and the like are found without being listed.
  const THINGS = {
    // creatures
    dinosaurs: ['dinosaurs', 'y', 'dino dinosaur dinosaurs dinosaurio dinosaurier dinossauro dinosaure prehistoric cretaceous raptor velociraptor'],
    animals: ['animals', 'y', 'animal animals wildlife creature beast animales animaux tiere animais zoo'],
    hunter: ['T. rex', 'y', 't-rex t_rex trex tyrannosaurus tyrannosaur rex carnivore allosaurus'],
    sail: ['spinosaurus', 'y', 'spinosaurus spinosaur dimetrodon spino'],
    longneck: ['longneck', 'y', 'long_neck longneck brachiosaurus brachiosaur brontosaurus brontosaur diplodocus sauropod brachio'],
    plated: ['stegosaurus', 'y', 'stegosaurus stegosaur stego'],
    horned: ['triceratops', 'y', 'triceratops trike styracosaurus'],
    armoured: ['ankylosaurus', 'no:plated:a stegosaurus', 'ankylosaurus ankylosaur ankylo'],
    mammoth: ['mammoth', 'no:rhino:a rhino', 'mammoth mastodon mamut mammut'],
    elephant: ['elephant', 'no:rhino:a rhino', 'elephant elefante elefant'],
    giraffe: ['giraffe', 'no:rhino:a rhino', 'giraffe jirafa girafe girafa'],
    camel: ['camel', 'no:cow:cows', 'camel dromedary camello chameau kamel camelo'],
    bear: ['bear', 'no:cow:cows', 'bear grizzly oso ours bar_bear urso polar_bear'],
    stag: ['deer', 'no:cow:cows', 'stag deer moose elk antler ciervo cerf hirsch cervo'],
    dragon: ['dragon', 'no:hunter:a T. rex', 'dragon wyvern drake drache drachen dragao dragoes dragones drachens'],
    horse: ['horse', 'no:cow:cows', 'horse pony mustang stallion caballo cheval chevaux pferd pferde cavalo'],
    rhino: ['rhino', 'y', 'rhino rhinoceros rinoceronte'],
    crocodile: ['crocodile', 'no:rhino:a rhino', 'crocodile croc alligator cocodrilo crocodilo krokodil'],
    cow: ['cows', 'y', 'cow cattle bull ox oxen calf vaca vache kuh kuhe'],
    zebra: ['zebras', 'no:cow:cows', 'zebra zebras donkey'],
    sheep: ['sheep', 'y', 'sheep lamb lambs oveja mouton schaf ovelha'],
    goat: ['goats', 'no:sheep:sheep', 'goat goats cabra chevre ziege'],
    llama: ['llamas', 'no:sheep:sheep', 'llama alpaca'],
    hippo: ['hippos', 'no:rhino:rhinos', 'hippo hippopotamus'],
    bison: ['bison', 'no:cow:cows', 'bison buffalo'],
    predator: ['big cats and wolves', 'no::left out, we have none', 'wolf wolves lion tiger gorilla panda panther leopard lobo loup lowe tigre leon'],
    monster: ['monster', 'no:hunter:a T. rex', 'monster kraken kaiju'],
    godzilla: ['Godzilla', 'no:hunter:a T. rex', 'godzilla king_kong'],
    smallfry: ['small animals', 'no::left out, they would be a dot beside the road', 'penguin bird birds fish shark whale dolphin rabbit bunny cat dog chicken pig monkey kangaroo butterfly duck swan seagull turtle snake spider bat owl eagle parrot flamingo squirrel fox crab frog koala turkey_bird vogel vogels pajaros oiseaux passaros fishes jellyfish'],
    people: ['people', 'no::left out, we have no figures', 'people crowd person spectators audience villagers gente zombie zombies soldier robot robots alien aliens ghost ghosts witch skeleton statue_of_liberty_people fans audience_people ghost_people'],

    // houses and what stands with them
    village: ['village', 'y', 'village town hamlet settlement neighbourhood neighborhood suburb pueblo pueblito aldea dorf vila villages ville_village kleinstadt aldeia dorfer aldeas pueblos'],
    city: ['modern city', 'city:village', 'cityblocks'],
    house: ['houses', 'y', 'house home cottage hut cabin building bungalow casa casita cabana cabane maison batiment haus hauser hausern hauschen hutte predio edificio edificios edificacao homes maisonnette casas maisons huisje houses'],
    manor: ['manor', 'y', 'manor mansion villa estate school university museum'],
    inn: ['inn', 'y', 'inn tavern pub restaurant cafe diner tea_house teahouse bar_inn wirtshaus gasthaus auberge posada taberna'],
    church: ['church', 'y', 'church chapel cathedral monastery iglesia eglise kirche igreja catedral cathedrale dom_church kathedrale'],
    tower: ['tower', 'y', 'tower watchtower keep turret torre tour_tower turm turme torres control_tower towers'],
    barn: ['barn', 'y', 'barn stable shed granero grange scheune celeiro'],
    windmill: ['windmill', 'y', 'windmill mill molino moulin windmuhle moinho molinos'],
    lighthouse: ['lighthouse', 'y', 'lighthouse light_house faro phare leuchtturm farol phares faros leuchtturme'],
    castle: ['castle', 'y', 'castle castel castles fortress fort palace citadel stronghold castillo chateau burg schloss castelo palacio palais festung'],
    temple: ['temple', 'y', 'temple shrine parthenon templo tempel'],
    pagoda: ['pagoda', 'y', 'pagoda pagode'],
    torii: ['red gate', 'y', 'torii torii_gate shrine_gate red_gate'],
    pyramid: ['pyramid', 'y', 'pyramid ziggurat piramide pyramide'],
    aqueduct: ['aqueduct', 'y', 'aqueduct acueducto aquedut'],
    obelisk: ['obelisk', 'y', 'obelisk monolith'],
    well: ['well', 'y', 'well wells'],
    market: ['market', 'y', 'market mercado marche markt bazaar souk market_stall stalls'],
    row: ['row houses', 'y', 'row rows townhouse town_house terraced_house row_house rowhouse gabled_houses gable_houses'],
    camp: ['camp', 'y', 'camp campsite campground tent campfire campamento zelt acampamento'],
    ship: ['ship', 'y', 'ship galleon longship barco_pirata pirate_ship navire schiff navio cruise_ship'],
    boat: ['boats', 'y', 'boat sailboat fishing yacht gondola barco bateau boot boote ferry canoe lancha'],
    skyscraper: ['skyscrapers', 'city:tower', 'skyscraper high_rise highrise office_tower glass_tower tall_building tall_buildings big_building big_buildings skyline rascacielos gratte_ciel gratteciel hochhaus hochhauser wolkenkratzer arranha_ceu arranha_ceus apartment apartments flats towerblock tower_block'],
    midrise: ['mid-height buildings', 'city:row', 'midrise office offices city_building city_buildings'],
    shops: ['shops', 'city:market', 'shop store shopping shopping_mall shopping_street mall supermarket boutique tienda laden geschaft loja magasin shopfront tiendas laden_shops geschafte lojas magasins boutiques kiosk stores'],
    neon: ['neon signs', 'city:lamp:lamps', 'neon neon_sign neon_light led_lights neonlicht neones neon_lights'],
    signs: ['signs', 'city:market', 'sign billboard screen advert advertisement ads signboard cartel carteles schild schilder panneau panneaux enseignes letreros placas hollywood_sign'],
    narrow: ['narrow streets', 'city:row', 'narrow_street narrow_road alley alleyway alleys backstreet narrow_streets small_streets tight_streets callejon gasse callejuela'],
    street: ['streets', 'city:village', 'street lane avenue boulevard road_side_houses strasse strassen calle rue rua sidewalk pavement crosswalk zebra_crossing'],
    lattice: ['steel tower', 'city:tower', 'lattice_tower steel_tower radio_tower_city iron_tower'],
    clocktower: ['clock tower', 'part:ClockTower:church', 'clock_tower clocktower clock countdown countdown_clock'],
    needle: ['needle tower', 'city:tower', 'needle_tower tv_tower television_tower space_needle fernsehturm'],
    hotel: ['big hotels', 'city:inn', 'hotel resort'],
    casino: ['casino hotels', 'city:inn', 'casino'],
    palehouses: ['pale rows of houses', 'city:row', 'haussmann'],
    colourhouses: ['colourful houses', 'y=row', 'colorful_house colourful_house colorful_houses colourful_houses coloured_houses colored_houses casas_coloridas casas_de_colores maisons_colorees bunte_hauser colorful_building colourful_building'],
    whitehouses: ['white houses', 'y=house', 'whitewashed'],
    woodhouses: ['wooden houses', 'y=house', 'wooden_house wood_house log_cabin log_house wooden_cabin wooden_hut chalet holzhaus casa_de_madera'],
    stonehouses: ['stone houses', 'y=house', 'stone_house brick_house old_house old_building old_houses old_buildings'],
    dome: ['domes', 'no:temple:temples', 'dome domed onion_dome cupola'],
    minaret: ['slender towers', 'y=tower', 'minaret minarets thin_tower mosque moschee mezquita'],
    stadium: ['stadium stands', 'part:Stand:', 'stadium arena grandstand stand stands bleachers tribune tribuna estadio stade stadion colosseum coliseum soccer_field football_field soccer_stadium football_stadium'],
    barrier: ['barriers', 'y=fence', 'barrier guard_rail guardrail crash_barrier armco leitplanke guard_rails kerb railing railings guardrails'],
    tyres: ['tyre walls', 'y', 'tyre_wall tire_wall tyre_walls tire_walls tyre_barrier tire_barrier tyre_barriers tire_barriers tyre_stack tire_stack tyre_stacks tire_stacks tires tyres reifen reifenstapel'],
    fence: ['fences', 'y', 'fence picket valla zaun cerca cloture'],
    flags: ['flags', 'no::left out', 'flag banner bandera drapeau fahne bandeira pennant'],
    lamp: ['lamps', 'y', 'lamp lantern street_light streetlight street_lamp lamppost lamp_post light_post farola laterne lampadaire'],
    lights: ['lights', 'part:Lights:lamp', 'lights lighting illumination fairy_lights string_lights bright_lights luces lumieres lichter luzes glowing glow illuminated lit_up'],
    torch: ['torches', 'no:lamp:lamps', 'torch torches brazier antorcha fackel tocha flambeau'],
    statue: ['statue', 'no:obelisk:an obelisk', 'statue sculpture monument estatua denkmal mount_rushmore mt_rushmore giant_head giant_heads'],
    fountain: ['fountain', 'y', 'fountain fuente fontaine brunnen'],
    greatwall: ['long stone wall with towers', 'no:castle:a castle with towers', 'great_wall giant_wall big_wall huge_wall high_wall tall_wall city_wall city_walls long_wall castle_wall castle_walls stone_wall fortified_wall'],
    ruinhouse: ['ruined buildings', 'y=house', 'broken_building broken_buildings destroyed_building ruined_building ruined_house broken_house destroyed_buildings collapsed_building'],
    rubble: ['rubble', 'y=cliffs', 'rubble debris wreckage'],
    graves: ['gravestones', 'part:StandingStones:', 'grave gravestone graveyard cemetery tomb tombstone cementerio friedhof cimetiere cemiterio'],
    igloo: ['igloos', 'part:Igloo:', 'igloo'],
    treehouse: ['tree houses', 'no:house:small houses', 'treehouse tree_house'],
    stilts: ['huts on stilts', 'no:house:small houses', 'stilt_house stilts bungalows_on_water'],
    watertower: ['water tower', 'part:WaterTower:tower', 'water_tower watertower'],
    silo: ['silos', 'part:Silos:barn', 'silo silos'],
    mast: ['radio mast', 'part:RadioMast:tower', 'radio_mast radio_tower antenna'],
    turbine: ['wind turbines', 'part:WindTurbine:windmill', 'wind_turbine turbine windrad wind_farm'],

    stonering: ['ring of standing stones', 'part:StandingStones:obelisk', 'standing_stone stone_ring ring_of_stones menhir menhirs dolmen'],
    umbrellas: ['beach umbrellas', 'y', 'umbrella umbrellas parasol parasols sun_lounger beach_chairs beach_umbrella beach_umbrellas sombrilla sombrillas'],
    beachhuts: ['beach huts', 'no:house:small houses', 'beach_hut beach_huts beach_bar beach_house beach_houses tiki_bar tiki_hut strandhutte'],
    wreck: ['shipwreck', 'no:ship:a whole ship', 'shipwreck shipwrecks ship_wreck wreck wrecks sunken_ship wrecked_ship broken_ship stranded_ship schiffswrack epave naufragio pecio barco_hundido naufragado navire_echoue'],
    treasure: ['treasure', 'no::left out', 'treasure treasures treasure_chest chest tesoro tresor schatz tesouro'],
    pit: ['pit building', 'y', 'pit_lane pits pit_stop pit_area pit_box pit_boxes pit garage garages paddock boxengasse boxes_f1'],
    boards: ['sponsor boards', 'no::left out', 'sponsor sponsors sponsor_board sponsor_boards sponsor_banner sponsor_banners ad_board ad_boards advertising_board advertising_boards hoardings werbung publicidad publicite propaganda'],
    skilift: ['ski lift', 'no::left out', 'ski_lift chairlift chair_lift gondola_lift cable_cars'],
    slide: ['slides and swings', 'no:odd:odd big shapes', 'slides swing swings seesaw'],
    machines: ['old machines and scrap', 'no:rocks:rocks', 'machine machines machinery scrap scrap_metal scrap_heap junk wrecked_cars car_wrecks maquinas maschinen gears cogs'],
    bench: ['benches', 'no::left out', 'bench benches picnic_table'],

    saloon: ['saloon', 'y', 'saloon saloons western_bar cowboy_bar'],
    motel: ['motel', 'y', 'motel motels roadhouse truck_stop'],
    gasstation: ['petrol station', 'y', 'gas_station gas_stations petrol_station petrol_stations gas_pump gas_pumps fuel_station service_station gasolinera tankstelle station_service posto_de_gasolina'],
    dam: ['dam', 'no:cliffs:high cliffs', 'dam dams staudamm'],
    oilrig: ['oil rig', 'no:tower:a tower', 'oil_rig oil_rigs oil_platform oil_pump derrick'],
    base: ['base', 'y', // ("moon base": the moon and a base on it, two words)
      'base bases colony outpost military_base bunker bunkers'],
    aurora: ['northern lights', 'no::the sky is set in the track settings', 'northern_lights aurora aurora_borealis polarlicht polarlichter'],
    // work and traffic
    factory: ['factories', 'y', 'factory factories warehouse warehouses refinery power_plant fabrica usine fabrik fabriken powerplant power_station'],
    chimney: ['chimneys', 'y', 'chimney smokestack chimenea cheminee schornstein chamine smoke smokestacks'],
    container: ['containers', 'y', 'container containers shipping_container shipping_containers cargo freight crate crates barrel barrels'],
    pipes: ['pipes', 'no::left out', 'pipe pipes pipeline tubes'],
    crane: ['cranes', 'y', 'crane cranes grua grue kran guindaste'],
    scaffold: ['unfinished buildings', 'no:house:houses', 'scaffold scaffolding half_built unfinished half_finished'],
    dirtpile: ['piles of earth', 'y=hills', 'dirt_pile pile_of_dirt gravel dirt cones cone'],
    vehicles: ['parked cars', 'city:', 'car cars taxi truck van traffic vehicle auto autos bus buses coche voiture lorry'],
    train: ['trains', 'no::left out', 'train railway railroad tram subway metro monorail rails tren zug eisenbahn trem bonde cable_car'],
    plane: ['aircraft', 'no::left out', 'airplane plane aeroplane helicopter aircraft jet airport airfield'],
    tractor: ['tractors', 'no:barn:a barn', 'tractor traktor tracteur trator harvester'],
    wagon: ['wagons', 'no:barn:a barn', 'wagon cart carriage stagecoach'],

    // the land
    craters: ['craters', 'no:rocks:rocks', 'crater craters krater cratere crateres impact_crater'],
    coral: ['coral', 'no:trees:bushes in bright colours', 'corals coral korallen corail coraux corales corais seaweed kelp algae anemone'],
    reeds: ['reeds and stumps', 'no::left out', 'reed reeds cattails stump stumps tree_stump tree_stumps'],
    fire: ['fire', 'no::black ground with glowing red and orange', 'fire flames flame burning feuer flammen fuego feu fogo'],
    terraces: ['stone terraces', 'y=hills', 'terrace terraces terraced terrazas terrasses terrassen'],
    lavender: ['lavender fields', 'y', 'lavender lavender_fields lavande lavanda lavendel lavender_field lavendelfeld lavendelfelder'],
    water: ['water', 'y', 'lake pond water sea ocean river stream lagoon bay creek puddle lago laguna rio_river arroyo lac riviere fleuve fluss flusse teich lagoa loch waves agua eau wasser waters'],
    waterfall: ['waterfall', 'y', 'waterfall water_fall cascade cascada cascade chute_deau wasserfall cachoeira cataract waterfalls cascadas wasserfalle cachoeiras cataratas'],
    tunnel: ['tunnel', 'y', 'tunnel cave cavern tunel cueva grotte hohle caverna underpass'],
    bridge: ['bridge', 'y', 'bridge puente pont brucke brucken ponte pontes puentes ponts footbridge overpass'],
    arch: ['arch bridge', 'y', 'arch_bridge arched_bridge stone_bridge'],
    viaduct: ['viaduct', 'y', 'viaduct viaducto viadukt'],
    trestle: ['trestle bridge', 'y', 'trestle wooden_bridge wood_bridge'],
    suspension: ['suspension bridge', 'y', 'suspension suspension_bridge golden_gate_bridge'],
    stayed: ['cable-stayed bridge', 'y', 'cable_stayed cable_bridge'],
    truss: ['truss bridge', 'y', 'truss steel_bridge iron_bridge'],
    covered: ['covered bridge', 'y', 'covered_bridge'],
    trees: ['trees', 'y', 'tree forest wood woods woodland grove leaves leaf oak birch birches foret arbre baum baume baumen wald walder arbol arboles bosque arvore arvores floresta mata foliage_trees poplar orchard treetops baumchen'],
    bushes: ['bushes', 'y=trees', 'bush bushes bushy hedge hedges shrub shrubs shrubbery buisson busch busche arbusto arbustos'],
    plants: ['plants', 'y=trees', 'plant plants vegetation greenery plantas pflanzen plantes'],
    species: ['trees of a kind', 'no:trees:our broad trees', 'birch birches birch_tree birch_trees oak oaks oak_tree oak_trees olive_tree olive_trees olive_grove cypress eucalyptus willow willows willow_tree apple_tree lemon_tree beech'],
    pines: ['pines', 'y', 'pine pine_tree fir fir_tree spruce conifer evergreen pino pinos sapin sapins tanne tannen kiefer pinheiro pinheiros redwood sequoia'],
    palms: ['palms', 'y', 'palm palm_tree palmtree palmera palmeras palmier palmiers palme palmen palmeira palmeiras coqueiro coqueiros cocotero cocoteros cocotier cocotiers coconut coconut_tree'],
    cacti: ['cacti', 'y', 'cactus cacti cactuses kaktus kakteen cactos'],
    blossom: ['cherry trees in blossom', 'y=trees:39', 'cherry_blossom cherry_tree cherry_blossom_tree blossom sakura blossoms cherry cerezos cerisier kirschblute kirschbluten cerejeira blossom_tree'],
    maples: ['red maples', 'y=trees:33', 'maple maple_tree'],
    deadtrees: ['bare trees', 'part:TreeDead:trees', 'dead_tree bare_tree leafless dead_trees burnt_trees creepy_tree'],
    bamboo: ['bamboo', 'y', 'bamboo bambu bambou bambus'],
    vines: ['creepers', 'no:trees:dense trees', 'vine vines ivy creeper liana lianas overgrowth plants_growing'],
    flatacacia: ['flat-topped trees', 'no:trees:trees far apart', 'acacia baobab umbrella_tree'],
    mushrooms: ['giant mushrooms', 'no:trees:red trees', 'mushroom mushrooms toadstool champignon pilz cogumelo'],
    flowerfield: ['flower fields', 'y', 'tulip_field tulip_fields rose_field rose_fields sunflower_field sunflower_fields poppy_field poppy_fields daisy_field daisy_fields daffodil_field daffodil_fields flower_field flower_fields blumenfeld blumenfelder campo_de_flores'],
    flowerbed: ['flower beds', 'y', 'flower_bed flower_beds flowerbed flowerbeds garden_bed garden_beds blumenbeet'],
    flowers: ['flowers', 'no::bushes in bright colours', 'flower flowers tulip tulips rose roses sunflower sunflowers poppy poppies daisy wildflowers flores fleurs blumen flor fiori bluten petals'],
    crops: ['crop fields', 'no:flat:open level fields', 'corn cornfield corn_field wheat crop crops rice_field rice_terrace rice_terraces rice_paddy vineyard vineyards plantation maize field_of_wheat'],
    hay: ['hay bales', 'part:DirtHayBale:crops', 'hay hay_bale hay_bales haystack haystacks straw_bale straw_bales heuballen'],
    rocks: ['rocks', 'y=cliffs', 'rock rocks rocky boulder boulders stone stones roca rocas rocher rochers fels felsen steine pedra pedras piedra piedras'],
    mountains: ['mountains', 'y', 'mountain peak summit mountainous montana_mountain montanas montana_s montagne montagnes berg berge bergen_mountains montanha montanhas mont gebirge sierra mountaintop montana montagna alpe cordillera'],
    snowcaps: ['snow only on the peaks', 'no:mountains:mountains without snow', 'snowcaps snowcapped snow_capped snow_topped'],
    hills: ['hills', 'y', 'hill hilly slope terrain valley colina colinas colline collines hugel ladeira ladeiras colinas_verdes tal_valley valle vallee vale steep mountainside'],
    cliffs: ['cliffs', 'y', 'cliff canyon gorge ravine mesa_cliff badland badlands crag canon klippe klippen falaise acantilado penhasco schlucht'],
    mesa: ['mesas', 'part:Mesa:cliffs', 'mesa mesas butte table_mountain plateau hoodoo hoodoos'],
    rockarch: ['rock arch', 'part:RockArch:cliffs', 'rock_arch natural_arch natural_bridge'],
    flat: ['flat land', 'y', 'flat plain plains flatland steppe field fields campo champ champs feld felder campos prairie open_land grassland grasslands'],
    volcano: ['volcano', 'no:mountains:a dark mountain', 'volcano volcanic volcan vulkan vulcao volcanoes eruption'],
    lava: ['lava', 'no::red and orange ground', 'lava magma lava_river lava_lake'],
    island: ['islands', 'no:water:much water with land in it', 'island islands isle islet isla islas ile iles insel inseln ilha ilhas archipelago floating_island floating_islands'],
    iceberg: ['icebergs', 'part:IceSpire:cliffs', 'iceberg icebergs ice_berg ice_bergs ice_spike ice_spikes ice_spire eisberg eisberge glacier gletscher glaciar'],
    crystals: ['crystals', 'part:CrystalCluster:', 'crystal crystals gem gems diamond diamonds kristall kristalle cristal cristales cristaux geode'],
    dunes: ['dunes', 'y=flat', 'dune dunes duna dunas sand_dune sand_dunes dunen'],
    canal: ['canals', 'y=water', 'canal canals kanal canales canaux gracht waterway'],
    beach: ['beach', 'y=water', 'beachfront'],
    pier: ['pier', 'no:boat:boats at the shore', 'pier jetty dock_pier boardwalk'],
    sky: ['sky', 'no::the sky is set in the track settings', 'sky cielo ciel himmel ceu'],
    skysail: ['clouds', 'part:Cloud:', 'cloud clouds wolken nubes nuages nuvens'],
    ground: ['ground', 'y', 'ground floor grass_ground soil suelo sol_ground boden chao'],
    roofs: ['roofs', 'y', 'roof rooftop techo tejado toit dach dacher telhado tejados'],
    walls: ['walls', 'y', 'wall muro mur mauer parede pared'],

    // feasts and fancy
    xmastree: ['christmas trees', 'part:XmasTree:pines', 'christmas_tree christmas_trees xmas_tree xmas_trees weihnachtsbaum arbol_de_navidad sapin_de_noel arvore_de_natal tannenbaum'],
    presents: ['presents', 'part:Presents:', 'present presents gift gifts regalo regalos cadeau cadeaux geschenk geschenke'],
    sleigh: ['Santa and his sleigh', 'part:Sleigh:', 'sleigh sledge santas_sleigh reindeer rudolph rentier rentiere trineo traineau reno renos'],
    eggs: ['painted eggs', 'part:Bauble:', 'easter_egg easter_eggs painted_eggs egg eggs egg_hunt ostereier huevos_de_pascua oeufs_de_paques'],
    hearts: ['hearts', 'no::left out', 'heart hearts love_heart love_hearts corazon corazones coeur coeurs herz herzen coracao coracoes'],
    gold: ['pot of gold', 'no::left out', 'pot_of_gold pots_of_gold crock_of_gold gold_pot pot_gold'],
    paperdragon: ['dragon', 'no::left out', 'paperdragon'],
    elves: ['elves', 'no::left out, we have no figures', 'xmaselves'],
    candles: ['candles', 'no:lamp:lamps', 'candle candles diya diyas oil_lamp oil_lamps vela velas kerze kerzen bougie bougies'],
    rainbowarch: ['rainbow over the road', 'no::left out', 'rainbowarch'],
    ghosts: ['ghosts', 'no::left out', 'ghost ghosts ghoul ghouls zombie zombies skeleton skeletons witch witches vampire vampires monster monsters fantasmas gespenster'],
    lanterns: ['paper lanterns', 'part:Lights:', 'paper_lantern paper_lanterns red_lanterns chinese_lanterns sky_lanterns lampions farolillos'],
    candy: ['candy canes', 'part:CandyCaneBig:', 'candy_cane candy_canes candy sweets candies bonbons'],
    lollipops: ['lollipops', 'no:trees:round trees in bright colours', 'lollipop lollipops lolly lollies cotton_candy sugar_floss'],
    cakes: ['cakes', 'no:house:small houses in light colours', 'cupcake cupcakes cake cakes donut donuts doughnut muffin ice_cream icecream cookie cookies chocolate'],
    snowman: ['snowmen', 'part:Snowman:', 'snowman snowmen schneemann'],
    pumpkins: ['pumpkins', 'no::orange bushes', 'pumpkin pumpkins jack_o_lantern jack_o_lanterns calabaza calabazas kurbis kurbisse citrouille citrouilles abobora aboboras'],
    balloons: ['balloons', 'part:Balloons:', 'balloon balloons globos luftballons'],
    hotair: ['hot air balloons', 'part:Balloon:balloons', 'hot_air_balloon hot_air_balloons air_balloon air_balloons hotair_balloon hotair_balloons montgolfiere montgolfieres heissluftballon heissluftballons globo_aerostatico globos_aerostaticos balao_de_ar_quente baloes_de_ar_quente'],
    airship: ['airships', 'part:Airship:', 'airship airships zeppelin zeppelins blimp blimps dirigible dirigibles luftschiff luftschiffe dirigeable'],
    fireworks: ['fireworks', 'part:Firework:', 'firework fireworks fire_works fuegos_artificiales feux_dartifice feuerwerk fogos_de_artificio'],
    bones: ['giant bones', 'no:cliffs:pale rocks', 'bone bones skull skulls fossil fossils'],
    rainbow: ['all the colours in turn', 'no::trees and bushes in several colours', 'rainbow regenbogen arcoiris arcenciel'],
    stars: ['stars and planets', 'no::left out', 'star stars asteroid asteroids galaxy_stars'],
    rocket: ['rockets', 'no:tower:a tower', 'rocket spaceship ufo space_ship spacecraft'],
    ferris: ['ferris wheel', 'no::left out', 'ferris_wheel roller_coaster rollercoaster carousel'],
    toyblocks: ['bright toy blocks', 'no::left out', 'toy_block toy_blocks building_block building_blocks lego_brick lego_bricks duplo'],
    odd: ['odd big shapes', 'no:obelisk:big standing stones', 'odd_shape geometric abstract shapes giant_objects'],
  };
  // Creatures and buildings: what "no animals" and "no buildings" take out.
  const BEASTS = 'longneck horned plated armoured mammoth elephant giraffe camel stag bear hunter sail dragon horse rhino crocodile cow sheep dinosaurs'.split(' '),
    BUILT = 'village city house manor inn church tower barn windmill lighthouse castle temple pagoda pyramid row market camp skyscraper midrise shops hotel casino palehouses colourhouses whitehouses woodhouses stonehouses factory clocktower lattice needle dome minaret street narrow ruinhouse'.split(' '),
    HOMES = 'village city house manor inn row palehouses colourhouses whitehouses woodhouses stonehouses ruinhouse'.split(' '),
    GROWS = 'pines palms cacti blossom maples deadtrees bamboo vines flatacacia'.split(' ');

  // ==== places ========================================================================================================
  // id | names, by commas | parents | settings + what must be seen - what must not | what it is called
  // settings: t theme, s style of the city, l look, u kind (wild town old city), d land (flat hills steep mountains cliffs),
  // w water (none pond river canal lake sea most), g ground colour, c wall colours, r roof colour, f leaf colour, e trees (none few some
  // many dense), p plants (pines palms trees cacti deadtrees bamboo), q how much (little much), a accent colours, m only a mood or
  // a trait, x ruined (y n), k what kind of place, in words (_ for a space).
  // must: key, key.colour, key! (big or many), key? (small or few), key*2 (that many), key@back (far away), key~ (only taken where there is room; never told), key^ (told, but nothing is asked of the old scenes for it).
  // "want:" what the first reader wished for with this word, so that old prompts stay what they were.
  const SEASONS = `
winter|winter,wintery,wintry,snow,snowy,snowing,snowed,ice,icy,frozen,cold,freezing,icey,chilly,frost,frosty,helado,helada,congelado,congelada,gelee,gele,gefroren,gefrorener,congelados,verglast,eisig,nieve,nevado,nevada_snow,invierno,neige,neigeux,enneige,enneigee,enneiges,hiver,schnee,verschneit,verschneite,eis,inverno,neve,gelo,hielo,glace,schneebedeckt||t:winter|winter
desert|desert,sand,sandy,dusty,dry,arid,desierto,arena,wuste,wueste,deserto,areia,sandig,dessert||t:desert k:sand_and_dry_plants + cacti^ rocks^|desert
autumn|autumn,fall,october,foliage,otono,automne,herbst,outono,herbstlich,autumnal||t:autumn|autumn
meadow|summer,summery,meadow,green,grassy,grass,lush,verano,ete,sommer,verao,wiese,wiesen,pradera,prairie_green,prado,cesped,hierba,gras,sunny,soleado,sonnig,ensoleille,ensolarado,earth,planet_earth,wiesen_grun,prairies||t:meadow|summer meadow
barewinter|bare_winter||t:autumn g:grey a:grey,blue f:brown e:some p:deadtrees + deadtrees|winter without snow
spring|spring,springtime,primavera,printemps,fruhling||t:meadow k:fresh_green + flowers blossom~|spring`;
  const MOODS = `
calm|calm,peaceful,quiet,relaxing,relaxed,chill,serene,tranquil,tranquilo,ruhig,calme,gentle,relax,zen_mood,friedlich,paisible||m:y u:wild q:little - animals|calm
cozy|cozy,cosy,comfy,snug,gemutlich,acogedor,acogedora,aconchegante,douillet||m:y q:little + village? lamp~ flowers~ - animals castle temple|cozy
simple|simple,minimal,minimalist,minimalistic,clean,tidy,plain_map,sparse_map,laptop,lag,laggy,low_end,slow_pc,less_stuff,fewer_things,not_much_stuff,less_objects,fewer_objects,less_parts,fewer_parts,less_blocks,fewer_blocks,less_decoration,less_decorations,fewer_decorations,less_deco,less_detail,less_details,fewer_details,basic,low_detail,low_poly,fps,performance,einfach,sencillo,simples,lightweight||m:y q:least|simple, few things
nothing|nothing_much,not_much,nothing_really,barely_anything,almost_nothing,empty,emptiness,barren,nowhere,middle_of_nowhere,bare,vacio,vide,leer,vazio,desolate,deserted_land,lonely,lonesome,solitary||m:y q:least e:few|open and nearly empty
sad|sad,sadness,melancholy,melancholic,depressing,bleak,triste,traurig||m:y q:least e:few f:brown p:deadtrees + deadtrees|sad and quiet land
busy|busy,crowded,lively,bustling,packed,full_of_stuff,lots_of_stuff,lots_of_things,lots_of_detail,lots_of_details,super_detailed,very_detailed,highly_detailed,cluttered,voll||m:y q:much|busy
detailed|detailed,detail,details,small_details,little_details,tiny_details,fine_details,nice_details,neat_details,intricate,detalles,details_close_up||m:y + flowers? rocks? fence? lamp?|small things beside the road
modest|modest||m:y q:little|not too much of it
varied|varied||m:y|a bit of everything
deepsnow|deepsnow,blizzard,blizzards,snowstorm,snowstorms,whiteout,avalanche,snowdrift,snowdrifts,snowfall||m:y t:winter e:few a:white,grey|deep snow, few colours
sandstorm|sandstorm,sandstorms,dust_storm,duststorm||m:y t:desert e:few a:beige,orange|bare sand
openland|openland,wide_landscape,wide_view,far_views,spacious_map||m:y q:little e:few|open land with a far view
epic|epic,majestic,dramatic,grand,breathtaking,spectacular,awesome_views,legendary,mythical,mythic,heroic,cinematic,insane_views||m:y d:mountains q:much + mountains! cliffs waterfall~|dramatic
spooky|spooky,scary,haunted,creepy,horror,eerie,dark_and_scary,ghostly,nightmare,terrorifico,gruselig,effrayant,assustador,embrujado,sinister,unheimlich,silent_hill||m:y x:y e:many p:deadtrees g:black f:black a:purple + deadtrees graves tower~|spooky
evil|evil,villain,hell,hellish,demon,demonic,satanic,infierno,holle,enfer,inferno,underworld,doom||m:y g:black a:red,orange d:cliffs e:few + lava rocks.black tower - flowers|dark and evil
dark|dark,darkness,gloomy,moody,gothic_mood,shadowy,oscuro,sombre,dunkel,escuro||m:y g:black a:purple|dark ground
colourful|colorful,colourful,colours,colors,vibrant,bright,rainbow_colours,multicolored,multicolour,colorido,colorida,coloridas,coloridos,colore,bunt,farbenfroh,happy,cheerful,vivid||m:y a:red,orange,yellow,teal,blue,purple q:much + rainbow~|colourful
pastel|pastel,cute,kawaii,soft_colours,soft_colors,pastell,adorable,girly||m:y a:purple,teal,yellow,white f:purple + blossom|soft colours
silly|silly,meme,skibidi,brainrot,funny,random,weird,crazy,goofy,sigma,ohio,absurd,wacky,loco,toilet,trippy,psychedelic,surreal||m:y a:red,yellow,teal,purple + rainbow odd! balloons|silly and colourful
abandoned|abandoned,ruin,ruins,ruined,ancient,lost,overgrown,old,derelict,forgotten,destroyed,broken,decayed,abandonado,abandonada,ruinas,ruinen,verlassen,abandonne,crumbling,desolated||m:y x:y|ruins
rainy|rain,rainy,raining,wet,storm,stormy,rainy_season,monsoon,lluvia,pluie,regen,chuva,thunderstorm,thunder,lightning,foggy,fog,mist,misty,windy_weather,cloudy,overcast,niebla,nebel,brouillard,weather||m:y w:pond a:grey|
night|night,nite,nighttime,at_night,by_night,midnight,night_sky,dark_sky,black_sky,starry_sky,moonlight,noche,nuit,nacht,nachts,noite,nocturnal,evening||m:y + lights~ lamp~|
daytime|early_morning,morning,morning_light,afternoon,noon,midday,evening_light,midnight_sun||m:y|
sunset|sunset,sunrise,dusk,dawn,golden_hour,sunset_light,golden_light,red_sky,orange_sky,pink_sky,atardecer,sonnenuntergang,coucher_de_soleil,por_do_sol||m:y f:34 a:orange,red|warm colours
futuristic|futuristic,future,sci_fi,scifi,sci-fi,high_tech,futurista,futuriste,futuristisch,science_fiction,advanced||m:y s:cyber u:city a:teal,purple + skyscraper neon lights - barn windmill|futuristic
modern|modern,contemporary,moderno,moderna,moderne,moderner||m:y s:modern a:white,teal + skyscraper?|modern buildings
rich|luxury,luxurious,fancy,elegant,expensive,rich,posh,lujo,luxe||m:y c:white a:yellow + manor|elegant
dirty|dirty,grimy,rusty,polluted,muddy,mud,rust,sucio,dreckig||m:y g:brown a:brown,orange|brown and rusty
tropical|tropical,tropic,exotic,tropen,tropisch||m:y t:meadow p:palms e:many f:green + palms|tropical
warm|warm,hot,heiss,caliente,chaud,quente||m:y - snowman|warm`;
  const KINDS = `
city|city,cities,downtown,metropolis,urban,cityscape,big_city,megacity,ciudad,stadt,grossstadt,ville,cidade,centre_ville,innenstadt,metropole,inner_city,city_center,city_centre,town_center_modern,financial_district,concrete_jungle,uptown||s:modern u:city d:flat e:few k:modern_city + skyscraper shops signs lamp midrise~ street~ - barn windmill camp|modern city
countryside|countryside,country_side,campagne,landschaft,rural_area,backcountry||t:meadow u:town d:flat k:open_green_country + crops barn trees house?~ - skyscraper castle|countryside
lowcity|old_town,old_city,historic_city,historic_town,historical_city,altstadt,casco_antiguo,vieille_ville,cidade_velha,old_quarter,centro_historico||s:old u:town l:timber d:flat e:few k:old_town + row house narrow church~ - skyscraper|old town
smallcity|smallcity||t:meadow u:town l:timber d:flat e:some k:streets_of_low_houses + house! row shops~ market lamp fence~ trees~ - skyscraper midrise|town of low houses
egypt|egypt,egyptian,pharaoh,nile,egipto,agypten,egypte,egito||t:desert k:desert_kingdom + pyramid obelisk palms~ statue~|Egypt
oasis|oasis,oase||t:desert + water palms village|oasis
western|western,cowboy,wild_west,old_west,gold_rush,oeste,far_west,wilder_westen,frontier_town,ghost_town||t:desert l:timber k:wild_west_town + village woodhouses saloon cliffs cacti mesa@back watertower wagon - skyscraper pines|Wild West
arabia|arab,arabian,arabic,morocco,moroccan,persian,persia,arabia,marokko,maroc,marruecos,middle_east,middle_eastern,arabian_nights,aladdin,agrabah,dust_2,de_dust,de_dust2||t:desert l:adobe k:clay-walled_town + village market~ minaret~ palms|Arabia
savanna|savanna,savannah,safari,africa,african,serengeti,kenya,kenyan,tanzania,lion_king,sabana,savane,savana,afrika,afrique,masai_mara,pride_rock||t:desert u:wild d:flat e:few k:dry_grassland + rhino~ flatacacia - skyscraper|savanna
japan|japan,japanese,asia,asian,samurai,ninja,shogun,japon,japones,japonais,japanisch,japao,oriental,edo,feudal_japan||t:autumn l:east k:old_Japan + pagoda torii village|Japan
china|china,chinese,chinois,chinesisch,shaolin,ancient_china,kung_fu,forbidden_city||t:autumn l:east c:33,2 r:35 k:old_China + pagoda torii~ village|China
zen|zen,japanese_garden,zen_garden,tea_garden,bonsai,koi_pond||t:meadow l:east u:wild q:little w:pond d:flat k:tidy_garden + blossom pagoda? torii bridge? lamp - skyscraper|Japanese garden
sandstone|sandstone||t:desert l:sandstone|sandstone
rome|roman,greek,classical,ancient_rome,ancient_greece,romans,gladiator,roman_empire,romano,antike,antique||l:marble k:marble_temples + temple aqueduct|classical temples
alps|alps,the_alps,alpine,swiss,switzerland,tyrol,tyrolean,austria,austrian,alpen,alpes,schweiz,suiza,suisse,osterreich,swiss_alps,matterhorn,zermatt,hallstatt,innsbruck,st_moritz||t:meadow l:alpine d:mountains p:pines k:mountain_valley + village woodhouses~ pines mountains snowcaps|the Alps
viking|viking,vikings,nordic,norse,wikinger,vikingo,ragnarok,valhalla||t:winter l:alpine d:mountains w:lake + ship village pines water mountains~|the North
medieval|medieval,middle_ages,knight,kingdom,fairytale,fairy_tale,fairy,fantasy,king,queen,mittelalter,mittelalterlich,edad_media,moyen_age,idade_media,reino,princess,prince,dnd,dungeons_and_dragons,crusader,camelot,king_arthur,magic,magical,enchanted,wizard||l:castle k:castle_and_village + castle village|medieval
farm|farm,farmland,farms,rural,harvest,barnyard,ranch,granja,rancho,ferme,bauernhof,fazenda,farmhouse,agriculture,countryside_farm||t:meadow d:flat k:barns_and_pasture + barn windmill house fence~ crops - castle skyscraper|farm
harbour|harbour,harbor,port,coast,coastal,seaside,dock,docks,marina,puerto,hafen,hafenstadt,porto_harbour,costa,kuste,cote_sea,seaport,waterfront||w:sea k:harbour + water boat pier lighthouse|harbour
fishingvillage|fishing_village,fishing_town,fischerdorf|harbour|l:timber u:town + village - castle|fishing village
pirate|pirate,pirates,pirata,piraten,pirate_cove,treasure_island,caribbean_pirates||w:sea t:meadow p:palms k:pirate_bay + water ship pier palms boat~ treasure~ lighthouse|pirate bay
beach|beach,beaches,playa,playas,plage,strand,praia,praias,seashore,shore,shoreline,sandstrand,tropical_beach||w:sea t:desert u:wild d:flat p:palms f:green k:sand_and_sea + beach palms umbrellas beachhuts~ boat~ - pines camel|beach
christmas|christmas,xmas,navidad,noel,weihnachten,weihnachtlich,natal,christmassy,holiday_season,advent,yuletide,yule||t:winter l:alpine c:3,40 r:33 k:Christmas_town_round_its_tree + xmastree presents~ candy~ lights~ village pines snowman~ sleigh~ - pumpkins animals|Christmas
santaland|santaland,santa,santa_claus,father_christmas,papa_noel,pere_noel,weihnachtsmann,papai_noel,santas_village,santas_workshop,north_pole|christmas|c:40 r:33 k:Santa's_village + sleigh presents xmastree snowman~|Christmas
xmasmarket|xmasmarket,christmas_market,weihnachtsmarkt,christkindlmarkt,marche_de_noel,mercado_navideno|christmas|k:market_round_the_Christmas_tree + market~ xmastree presents~|Christmas
candychristmas|candychristmas,gingerbread_village,gingerbread_house,gingerbread_town,lebkuchenhaus|christmas|c:34 r:40 k:gingerbread_town_with_candy_canes + candy xmastree presents~|Christmas
newyear|newyear,new_year,new_years_eve,new_years,silvester,nochevieja,reveillon||t:winter l:timber c:2,3 r:38 a:35,38 k:town_square_under_fireworks + fireworks lights village|New Year
lunarnewyear|lunarnewyear,chinese_new_year,lunar_new_year,spring_festival,tet_festival||t:meadow l:east c:2 r:33 f:39 a:33,35 k:red_gates_and_lanterns + pagoda lanterns~ fireworks~ village blossom~|Lunar New Year
halloween|halloween,trick_or_treat,samhain||t:autumn g:brown a:orange,purple p:deadtrees c:32,39 r:34 k:bare_trees_and_a_haunted_house + deadtrees pumpkins graves village~ - flowers presents castle|Halloween
dayofthedead|dayofthedead,day_of_the_dead,dia_de_los_muertos||t:desert l:adobe a:34,39 c:3,34 r:33 k:marigolds,_candles_and_coloured_flags + graves~ flags~ lights~ village~|Day of the Dead
easter|easter,ostern,pascua,paques,pascoa||t:meadow l:timber c:2 r:35 a:35,37,39 f:39 k:spring_land_with_painted_eggs + eggs blossom flowers~ village~ - deadtrees|Easter
birthday|birthday,birthday_party,geburtstag,cumpleanos,anniversaire,aniversario||a:33,35,37,38 k:party_round_a_cake + balloons lights~ presents~ flags~|birthday
partyland|partyland,party,fiesta,celebration||a:33,35,37,38 + balloons lights~ flags~ fireworks~|party
carnival|carnivalfest,mardi_gras,karneval,fasching||a:39,36,35 k:parade_in_purple,_green_and_gold + balloons flags lights~|Carnival
festival|festival,carnival_party||a:red,yellow,teal,purple + balloons lights flags fireworks~|party
valentines|valentines,valentine,valentines_day,valentinstag,san_valentin,saint_valentin||t:meadow l:timber f:39 c:2 r:33 a:33,39 k:hearts_and_blossom + blossom flowers~ - deadtrees|Valentine's Day
valentine|romantic,love,romantico||f:purple a:red,purple + blossom flowers|romantic
hanukkah|hanukkah||t:winter l:marble c:2 r:38 a:38,35 k:great_candlestick_in_blue_and_gold + lights village~ - pumpkins xmastree presents|Hanukkah
diwali|diwali||t:meadow l:sandstone c:3,34 r:34 a:35,39,34 k:rows_of_lamps_before_a_temple + lights fireworks~ temple~ flowers~|Diwali
ramadan|ramadan||t:desert l:adobe c:2,3 r:37 a:35,37 k:lanterns_and_a_crescent + lights palms village~|Ramadan and Eid
harvestfest|harvestfest,erntedank,erntedankfest||t:autumn l:timber c:33,3 r:40 a:34,35 k:harvest_at_the_barn + pumpkins hay~ crops~ barn|Thanksgiving
stpatrick|stpatrick||t:meadow l:timber c:2 r:36 f:36 a:36,35 k:green_hills_and_a_rainbow + flags~ village~ trees|St Patrick's Day
nationalday|nationalday,nationaldayusa,nationaldayfrance,nationaldaycanada,nationaldayengland,nationaldaymexico,nationaldayindia,nationaldaygermany,nationaldaynetherlands,nationaldayitaly,nationaldayireland,nationaldaybrazil,nationaldayjapan,nationaldayaustralia,nationaldaynewzealand,nationaldayswitzerland,nationaldayalps,nationaldaynorway,nationaldaysweden,nationaldayfinland,nationaldaydenmark,nationaldaypoland,nationaldaysingapore,nationaldayspain,nationaldaychina,nationaldaykorea,nationaldayturkey,nationaldayrussia,nationaldaygreece,nationaldayportugal,nationaldaybelgium,nationaldayargentina,nationaldaycolombia,nationaldayperu,nationaldaycuba,nationaldayjamaica,nationaldayukraine,nationaldaysouthafrica,nationaldayvietnam,nationaldayphilippines,nationaldayindonesia||l:timber c:2 k:flags_and_fireworks + flags fireworks village~|national day
nature|nature,natural,wild,wilderness,naturaleza,natur,natureza,outdoors,landscape,wildnis||u:wild m:y|wild nature
jungle|jungle,rainforest,rain_forest,jungla,selva,dschungel,regenwald,amazon,amazonas,amazonian,tropical_forest,congo||t:meadow u:wild e:dense w:river p:palms f:green k:thick_jungle + trees! palms vines waterfall~ - pines house|jungle
forest|forest_track||u:wild + trees!|forest
bambooforest|bamboo_forest,bamboo_grove,arashiyama||t:meadow l:east u:wild e:dense f:green p:bamboo k:dense_bamboo + bamboo! house? torii~ - pines|bamboo forest
swamp|swamp,swampy,marsh,bog,bayou,wetland,everglades,mangrove,pantano,marais,sumpf,shrek,shreks_swamp||t:meadow w:pond d:flat u:wild e:few p:deadtrees g:brown k:wet_lowland + water deadtrees reeds vines~ - mountains house village trees pines|swamp
magicforest|fairy_forest,enchanted_forest,magic_forest,magical_forest,elven_forest,mystical_forest,mystic_forest,zauberwald,bosque_encantado,bosque_magico,foret_enchantee||t:meadow u:wild e:dense f:purple a:purple,teal,yellow k:dense_wood_in_strange_colours + trees! mushrooms flowers lights~ - skyscraper|magic forest
garden|garden,gardens,botanical,jardin,garten,jardim,park,parque,parc,parkland,city_park,central_park_green||t:meadow u:wild d:flat w:pond e:some k:kept_garden + trees flowerbed flowers~ water? lamp~ fence~ fountain~ bench~ - rockarch cliffs|garden
cottagegarden|cottage_garden,grandmas_garden,grandma_garden,my_grandmas_garden,grannys_garden,grandparents_garden,backyard,back_yard,omas_garten|garden|k:kept_garden_at_a_house + house flowerbed trees flowers~ water? lamp~ fence~ bench~|cottage garden
volcanoland|volcano_land,volcanic_land,volcano_world,volcanic_island,lava_world,lava_land,land_of_lava||t:desert d:mountains g:black a:red,orange e:none + volcano lava rocks.black|volcano land
canyonland|canyonland,red_canyon||t:desert d:cliffs e:few k:red_rock_walls + cliffs mesa|canyon
arctic|arctic,polar,antarctic,antarctica,antartica,south_pole,antarktis,antartida,tundra,ice_age,siberian_ice,greenland,ice_world,ice_land||t:winter u:wild e:none w:sea k:ice_and_cold_water + iceberg water - pines trees house|the ice
tundra|taiga,siberia,siberian,sibirien||t:winter u:wild d:flat p:pines e:some k:cold_forest + pines|Siberia
heaven|heaven,sky_world,cloud_world,in_the_sky,in_the_clouds,above_the_clouds,cielo_world,himmel_world,paradise_sky,floating_world||t:winter a:white,yellow + island skysail temple~|sky islands
underwater|underwater,under_water,under_the_sea,below_the_sea,below_the_ocean,under_the_ocean,under_the_waves,bottom_of_the_sea,bottom_of_the_ocean,deep_sea,submarine,submarines,atlantis,ocean_floor,sea_floor,seabed,coral_reef,reef,bikini_bottom,spongebob,sunken_city,underwater_city,lost_city_of_atlantis,city_of_atlantis||t:meadow w:most g:3 a:teal,orange,purple k:much_water,_bright_bushes_and_rocks + coral water! rocks temple~|land full of water
space|space,planet,planets,outer_space,galaxy,cosmic,cosmos,space_station,weltraum,espacio,espace,espaco,universe,alien_planet,milky_way,death_star||t:desert g:black a:purple,teal,white e:none u:wild k:bare_dark_ground + rocks crystals stars - trees village|space
moon|moon,lunar,mond,lune,luna,the_moon||t:winter g:1 e:none u:wild d:hills k:grey_empty_ground + craters rocks - trees water village|the moon
mars|mars,martian,red_planet||t:desert g:34 e:none u:wild d:cliffs k:red_rock_desert + rocks cliffs craters - trees water village|Mars
cyberpunk|cyberpunk,cyber,cyber_city,synthwave,vaporwave,retrowave,outrun,neon_city,night_city,blade_runner,dystopian,dystopia,cyberpunk_2077,neo_tokyo,tron,the_matrix,coruscant,futuristic_city,sci_fi_city,future_city||s:cyber u:city g:black a:purple,teal,blue e:none q:much k:dense_city_full_of_signs + neon skyscraper! narrow lights pipes~ - barn windmill flowers|cyberpunk city
steampunk|steampunk,victorian,industrial_revolution,clockpunk||s:london u:town c:34,40 + clocktower chimney pipes row|steampunk
industrial|industrial,industry,industrial_area,industrial_zone,factory_zone,factory_area,industriegebiet,zona_industrial,shipyard,oil_refinery,junkyard,scrapyard,steel_mill,zone_industrielle||s:factory u:city g:brown c:1,40 e:none k:works_and_yards + factory chimney container pipes~ silo watertower~ mast~ - flowers castle temple church pagoda|industrial area
construction|construction,construction_site,building_site,baustelle,obra,chantier,en_construccion,quarry,under_construction||s:factory u:city g:brown e:none k:building_site + crane scaffold dirtpile fence~|construction site
mine|mine,mining,mineshaft,gold_mine,coal_mine,mina,bergwerk||t:desert d:cliffs u:wild + tunnel trestle rocks crystals~ wagon|mine
apocalypse|apocalypse,apocalyptic,post_apocalyptic,postapocalyptic,wasteland,wastelands,fallout,nuclear,nuclear_wasteland,mad_max,radioactive,apocalipsis,apokalypse,endzeit,after_the_end||t:desert u:wild d:cliffs x:y g:brown e:none k:bare_wasteland + rubble rocks cliffs machines dunes ruinhouse~ deadtrees~ - trees pines palms flowers house village neon crops|wasteland
gothic|gothic,gotico,gotisch|medieval|x:n g:black a:purple e:some k:castle_and_church + castle church tower deadtrees~ graves~|Gothic
deadcity|abandoned_city,ruined_city,destroyed_city,broken_city,ghost_city,overgrown_city,lost_civilization,chernobyl,pripyat,last_of_us,the_last_of_us,zombie_apocalypse,war,warzone,war_zone,bombed,bombed_city,ruins_of_a_city||t:meadow u:old x:y e:many f:green k:overgrown_with_green + ruinhouse vines rubble trees - neon|ruins
castleland|castleland||l:castle + castle|castle country
icecastle|ice_castle,ice_palace,frozen_castle,elsa,frozen_elsa,arendelle,ice_kingdom,snow_queen||t:winter l:castle c:2 r:38 a:white,teal k:ice_castle + castle.white iceberg crystals pines - lava|ice castle
candyland|candyland,candy_land,candy_world,willy_wonka,sweets_world,sugar_rush,sweets_land,chocolate_factory,gingerbread||t:meadow c:39,37,35 r:39 f:39 a:39,37,35 k:sweets_in_light_colours + candy! lollipops cakes trees~ - rocks cliffs|candy land
mountainroad|mountain_road,mountain_pass,touge,hill_climb,hillclimb,pass_road,serpentine,switchbacks,bergstrasse,puerto_de_montana,col_road||d:mountains e:many k:road_along_the_mountain + mountains barrier pines cliffs~|mountain road
racetrack|race_track,racetrack,racing_circuit,race_circuit,motorsport,formula_1,formula_one,f1,f1_track,f1_circuit,grand_prix,speedway,raceway,rennstrecke,circuito,autodromo,nascar,indycar,racing,circuit||t:meadow d:flat e:few k:race_circuit + stadium tyres flags pit boards - camel rockarch church castle village windmill tower|race circuit
stadiumland|stadium_theme,olympic,olympics,trackmania,trackmania_stadium,tm_stadium,trackmania_2020,nations_forever||s:stadium t:meadow d:flat e:none q:little k:stadium + stadium! lights flags barrier~ - ruinhouse|stadium
rally|rally,rallye,wrc,dirt_rally,offroad,off_road,colin_mcrae||t:meadow u:wild d:hills e:many k:forest_stage + trees hills|rally stage
golf|golf,golf_course||t:meadow d:hills w:pond e:some q:little + flags hills water?|golf course
skiresort|ski,ski_resort,skiing,snowboard,ski_slope,ski_village,aspen,whistler,chamonix,courchevel|alps|t:winter + skilift woodhouses pines flags~|Ski resort
playground|playground,toy,toys,toy_world,lego,lego_city,hot_wheels,micro_machines,bedroom,toy_story,skate_park,skatepark,kitchen,giant_desk,giant_kitchen,living_room,bmx_park||t:meadow a:red,yellow,blue,green k:bright_toy_blocks + toyblocks balloons house~ slide~|toy world
funfair|funfair,amusement_park,theme_park,disneyland,disney,circus,carnival,fairground||a:red,yellow,blue k:fairground + castle~ flags lights balloons ferris|theme park
airport|airport_world,runway||s:modern u:city d:flat e:none + plane lamp flags|airport
suburbia|suburbs,suburban,suburbia,american_suburb,springfield_usa,residential,neighborhood_houses||t:meadow l:timber u:town d:flat e:some k:rows_of_family_houses + house! trees fence|suburb
plateauland|highlands,highland,moor,moorland,heath||t:meadow d:hills e:few + hills rocks - palms|highlands`;
  const COUNTRIES = `
europe|europe,european,europa|lowcity|t:meadow|Europe
usa|usa,america,american,united_states,states|city|s:newyork|America
france|france,french,francia,frankreich,franca|lowcity|c:3,2 r:1 t:meadow + church crops|France
provence|provence,lavender_fields,tuscan_france|france|f:purple d:hills + lavender|Provence
italy|italy,italian,italia,italien,italie|lowcity|c:34,3,35 r:34 d:hills t:meadow + tower|Italy
tuscany|tuscany,tuscan,toscana,toskana,siena|italy|e:few + house crops hills - narrow|Tuscany
amalfi|amalfi,amalfi_coast,positano,cinque_terre,sorrento,capri,portofino,riviera|italy|d:steep w:sea + colourhouses cliffs boat|Amalfi coast
spain|spain,spanish,espana,spanien,espagne,espanha,andalusia,mallorca,ibiza|lowcity|c:2,3 r:34 d:hills t:desert p:palms + whitehouses castle~|Spain
portugal|portugal,portuguese,algarve|lowcity|t:meadow c:2,35,38 r:34 d:hills w:sea + colourhouses hills|Portugal
germany|germany,german,deutschland,alemania,allemagne,alemanha|lowcity|c:2,34 r:33 t:meadow + church trees castle~|Germany
bavaria|bavaria,bayern,bavarian,neuschwanstein,oktoberfest,rothenburg|germany|l:alpine d:mountains t:meadow + castle woodhouses mountains@back pines - skyscraper|Bavaria
blackforest|black_forest,schwarzwald,foret_noire,selva_negra||t:meadow l:alpine d:hills e:dense p:pines f:36 k:dark_pine_woods + pines! woodhouses? hills - palms skyscraper|Black Forest
netherlands|netherlands,holland,dutch,niederlande,holanda,kinderdijk,pays_bas|lowcity|c:33,34,40 d:flat w:canal t:meadow + windmill canal flowerfield - mountains|Holland
belgium|belgium,belgian,brussels,belgica,belgien|lowcity|c:33,34 r:1 w:canal t:meadow + clocktower|Belgium
england|england,english,british,britain,great_britain,uk,united_kingdom,inglaterra,angleterre,cotswolds|lowcity|t:meadow c:34,3 r:1 d:hills + stonehouses church trees|England
scotland|scotland,scottish,schottland,escocia,ecosse,skye,isle_of_skye,glencoe,loch_ness,edinburgh_highlands|plateauland|u:wild l:castle d:mountains w:lake + castle water|Scotland
ireland|ireland,irish,irlanda,irland,irlande,cliffs_of_moher|plateauland|w:sea d:cliffs + cliffs castle? house?|Ireland
wales|wales,welsh,snowdonia|plateauland|d:mountains + castle|Wales
greece|greece,grecia,griechenland,grece,greek_island,mykonos,santorini,cyclades,crete,oia||t:desert u:town l:adobe c:2 r:38 d:steep w:sea e:few k:white_hillside_town + whitehouses roofs.blue water boat~ temple~ - pines skyscraper|Greek island
turkey|turkey,turkish,turkei,turquia,turquie|lowcity|t:desert d:hills c:3,2 r:33 + dome minaret market|Turkey
cappadocia|cappadocia,goreme,fairy_chimneys||t:desert u:wild d:cliffs k:rock_towers + rocks! house? hotair mesa|Cappadocia
russia|russia,russian,rusia,russland,russie,ussr,soviet|city|t:winter s:modern p:pines + dome|Russia
iceland|iceland,icelandic,islandia,islande,reykjavik||t:meadow u:wild g:black f:36 d:mountains w:river e:none k:dark_rock_and_moss + rocks.black waterfall iceberg@back mountains - palms skyscraper trees|Iceland
norway|norway,norwegian,noruega,norwegen,norvege,fjord,fjords,fiord,scandinavia,scandinavian,lofoten,geiranger|viking|t:meadow w:sea d:mountains c:33 k:red_wooden_houses_between_cliffs_and_water + house.red water cliffs boat waterfall~ mountains snowcaps~ pines|Norway
sweden|sweden,swedish,finland,finnish,denmark,danish,suecia,schweden,finlandia,suede|viking|t:meadow d:flat c:33 + house.red water trees - mountains|Sweden
lapland|lapland,rovaniemi|christmas|- candy|Lapland
faroe|faroe,faroe_islands|iceland|g:36 w:sea + cliffs house?|Faroe Islands
croatia|croatia,dubrovnik,croatian,montenegro,kotor|lowcity|w:sea c:3 r:34 d:steep + greatwall boat|Croatia
czech|czech,czechia,prague,prag,praga,budapest,vienna,wien,viena,bratislava,krakow,poland,polish,hungary,hungarian|lowcity|s:paris c:3,35,2 r:33 w:river + clocktower bridge palehouses castle@back|Prague and Vienna
romania|romania,transylvania,transilvania,dracula,vampire,bran_castle|medieval|d:mountains e:dense x:n p:pines a:33 + castle pines - palms|Transylvania
india|india,indian,indien,inde,rajasthan,jaipur,taj_mahal||t:desert u:town l:marble c:3,34 k:palaces_and_bazaars + temple dome market palms|India
mumbai|mumbai,delhi,new_delhi,bangalore,kolkata,bombay|city india|s:hongkong t:meadow q:much + market vehicles |Indian city
nepal|nepal,himalaya,himalayas,everest,mount_everest,tibet,tibetan,k2,kathmandu||t:winter l:east d:mountains e:few u:wild k:highest_mountains + mountains! flags temple? - palms|Himalaya
thailand|thailand,thai,phuket,krabi,phi_phi,vietnam,vietnamese,cambodia,angkor_wat,angkor,laos,halong,ha_long_bay||t:meadow l:east w:sea p:palms e:many d:cliffs k:tropical_coast + temple cliffs boat palms house~|South-East Asia
indonesia|indonesia,bali,balinese,java,ubud,philippines,filipino||t:meadow l:east e:many p:palms d:hills w:river k:green_terraces + temple palms crops volcano@back|Bali
korea|korea,korean,south_korea,corea,coree|japan|t:autumn c:2,37 - torii|Korea
mongolia|mongolia,mongolian,genghis_khan,kazakhstan,central_asia||t:meadow u:wild d:flat e:none k:wide_steppe + flat camp hills@back|Mongolia
silkroad|silk_road,samarkand,uzbekistan,iran,iranian,afghanistan,iraq,babylon,mesopotamia|arabia|a:teal,yellow + dome|Silk Road
jordan|petra,jordan,wadi_rum||t:desert u:old l:sandstone d:cliffs e:none x:y k:city_cut_in_rock + temple cliffs|Petra
israel|jerusalem,israel,bethlehem,holy_land|arabia|c:3 d:hills + dome whitehouses|Jerusalem
sahara|sahara,sahel,algeria,libya,tunisia,mauritania,gobi,gobi_desert,namib,namibia,kalahari,empty_quarter||t:desert u:wild d:flat e:none k:sand_sea + dunes! rocks? - water village|Sahara
southafrica|south_africa,cape_town,johannesburg,table_mountain_city|city|d:mountains w:sea s:miami t:meadow + mesa@back|South Africa
madagascar|madagascar|savanna|t:meadow + trees|Madagascar
australia|australia,australian,outback,uluru,ayers_rock,alice_springs,australien,australie||t:desert u:wild g:34 d:flat e:few k:red_outback + mesa.red rocks.red deadtrees? - pines|Australian outback
newzealand|new_zealand,middle_earth,nueva_zelanda,neuseeland,queenstown||t:meadow u:wild d:mountains w:lake e:some k:green_mountains + mountains water trees sheep~|New Zealand
mexico|mexico,mexican,mexiko,mexique,yucatan,oaxaca,guanajuato,forza_horizon_mexico,forza_horizon_5||t:desert u:town l:adobe c:33,35,38,34 d:hills p:cacti k:colourful_desert_town + colourhouses cacti church~ volcano@back - skyscraper pines|Mexico
maya|maya,mayan,aztec,chichen_itza,tikal,el_dorado,tomb_raider,indiana_jones,uncharted||t:meadow u:old l:sandstone x:y e:dense p:palms d:mountains k:lost_city_in_the_jungle + pyramid temple trees! mountains~|lost jungle city
machupicchu|machu_picchu,inca,incas,incan,cusco,peru,peruvian,peruano,sacred_valley|maya|d:steep e:some k:stone_city_on_a_mountain + terraces! ruinhouse stonehouses mountains! - palms|Machu Picchu
cuba|cuba,cuban,kuba|lowcity|t:meadow p:palms c:35,37,33,38 w:sea + colourhouses palms vehicles~|Cuba
caribbean|caribbean,jamaica,bahamas,barbados,maldives,seychelles,bora_bora,fiji,tahiti,polynesia,mauritius,punta_cana,karibik,caribe,caraibes,malediven,cancun,puerto_rico|beach|t:desert e:many w:most c:37,35 k:sandy_islands + island palms! water!|tropical island
hawaii|hawaii,hawaiian,honolulu,maui,oahu,moana,hawai,waikiki||t:meadow u:wild d:mountains w:sea p:palms e:many k:green_island + palms volcano@back beach waterfall~ flowers - pines skyscraper|Hawaii
brazil|brazil,brazilian,brasil,brasilien,bresil|jungle|w:sea + colourhouses palms|Brazil
argentina|argentina,patagonia,chile,chilean,andes,torres_del_paine,ushuaia,bolivia,ecuador,colombia,anden||t:meadow u:wild d:mountains w:lake e:few k:big_bare_mountains + mountains! water iceberg@back flat|the Andes
canada|canada,canadian,kanada,quebec,banff,yukon,vancouver_island,british_columbia,quebec||t:meadow l:alpine u:wild d:mountains w:lake p:pines e:dense k:lakes_and_pine_woods + pines! mountains water woodhouses?|Canada
alaska|alaska,alaskan|canada|t:winter + iceberg@back|Alaska
california|california,californian,kalifornien,big_sur,pacific_coast_highway,highway_1,malibu||t:desert u:wild d:steep w:sea p:palms e:some k:dry_hills_by_the_sea + palms hills cliffs water house?|California
texas|texas,texan,oklahoma,new_mexico,santa_fe|western|- wagon|Texas
arizona|arizona,utah,monument_valley,moab,route_66,route66,sedona,arches_national_park,death_valley,nevada,nevada_desert,phoenix_arizona,radiator_springs||t:desert u:wild d:cliffs g:34 e:few p:cacti k:red_rock_desert + mesa! cacti rockarch~ cliffs - trees|Arizona
florida|florida,key_west,orlando,tampa,florida_keys|beach|t:meadow + palms! house.white|Florida
louisiana|louisiana,new_orleans,mississippi|swamp|u:town e:some + house colourhouses|Louisiana
colorado|colorado,rocky_mountains,rockies,yosemite,montana,wyoming,yellowstone,idaho,oregon,washington_state,big_sky_country,national_park||t:meadow u:wild d:mountains p:pines e:many w:river k:pine_valleys + pines mountains cliffs waterfall~|Rocky Mountains
newengland|new_england,vermont,maine,massachusetts,salem||t:autumn l:timber u:town e:many w:sea k:red_woods_and_white_churches + church.white maples covered~ house.white|New England
greenlandcity|nuuk|arctic|+ colourhouses|Greenland`;
  const CITIES = `
tokyo|tokyo,tokio,shibuya,shinjuku,akihabara,harajuku,ginza,roppongi,osaka,nagoya,yokohama,tokyo_drift,sapporo|city japan|s:tokyo t:meadow l:east c:2,1 e:some q:much a:red,teal,yellow,blue f:39 + narrow neon lattice.red blossom signs~ - pagoda village camel cacti pines|Tokyo
kyoto|kyoto,nara,gion,fushimi_inari,kanazawa,nikko,takayama,kioto|japan lowcity|s:old t:autumn l:east e:many k:old_town_of_wood_and_temples + pagoda torii! maples narrow - row church skyscraper neon|Kyoto
fuji|mount_fuji,mt_fuji,fuji,fujisan,hakone,fuji_mountain|japan|t:meadow d:flat w:lake e:some f:39 k:lake_below_the_mountain + mountains!*1@back snowcaps@back blossom torii water - village skyscraper|Mount Fuji
akina|akina,mount_akina,mt_akina,initial_d,haruna,mount_haruna,irohazaka,japanese_mountain_road|mountainroad japan|t:autumn e:dense + maples barrier torii~ - village pagoda|Akina
hongkong|hong_kong,kowloon,hongkong|city|s:hongkong t:meadow d:steep w:sea c:2,3,37,34 q:much k:very_high,_dense_city + skyscraper! signs narrow neon hills@back boat - farm|Hong Kong
shanghai|shanghai,shenzhen,guangzhou,beijing,peking,pekin,chongqing,wuhan|city china|s:hongkong t:meadow w:river + needle.purple neon~ skyscraper! pagoda~ - village|Shanghai
macau|macau,macao|city|s:vegas w:sea + casino neon|Macau
taipei|taipei,taiwan,taiwanese|city|s:hongkong t:meadow d:hills + needle.teal signs market hills@back|Taipei
seoul|seoul,busan,gangnam|city korea|s:tokyo t:autumn w:river + skyscraper neon signs hills@back - village|Seoul
singapore|singapore,singapur,marina_bay,kuala_lumpur,malaysia,singapour|city|s:dubai t:meadow w:sea p:palms e:some k:glass_city + skyscraper! palms water flowers~ lights|Singapore
bangkok|bangkok,saigon,ho_chi_minh,hanoi,manila,jakarta|city thailand|s:hongkong t:meadow w:river d:flat q:much + market signs temple boat - cliffs|Bangkok
newyork|new_york,new_york_city,nyc,manhattan,brooklyn,times_square,big_apple,nueva_york,wall_street,spiderman,spider_man,queens_ny,harlem,metropolis_superman,empire_state|city|s:newyork c:33,40,1 q:much t:meadow k:high_brick_and_stone_city + skyscraper! watertower~ vehicles.yellow signs street~ - village palms|New York
gotham|gotham,gotham_city,batman,arkham|newyork|g:black a:purple,yellow q:much k:city_of_high_stone_towers + clocktower~ statue~ lights lamp|Gotham City
chicago|chicago,detroit,philadelphia,cleveland,pittsburgh,minneapolis,milwaukee,windy_city|city|s:newyork w:river c:33,1,40 t:meadow k:high_brick_and_glass_city + skyscraper! water bridge truss - palms village|Chicago
boston|boston,baltimore,washington_dc,dc,georgetown|city|s:london c:33 w:sea t:meadow + row.red church midrise boat|Boston
losangeles|los_angeles,la_city,hollywood,beverly_hills,santa_monica,venice_beach,hollywood_hills,san_diego,sunset_boulevard,los_santos,gta_5,gta_v,gta5,gta_san_andreas|city|s:miami t:desert p:palms c:2,3 d:flat e:some k:low_wide_city + palms! midrise hills@back skyscraper?@back signs~ - pines|Los Angeles
sanfrancisco|san_francisco,san_fransisco,san_fran,golden_gate,sf,frisco,lombard_street,alcatraz|city|s:sanfran t:meadow d:steep w:sea c:2,37,35,38 k:houses_on_steep_hills + suspension.red colourhouses hills! water - cacti skyscraper|San Francisco
seattle|seattle,portland,vancouver,toronto,montreal,calgary|city|s:modern w:sea p:pines e:many d:hills t:meadow + needle water pines mountains@back|Seattle
vegas|las_vegas,vegas,vegas_strip,las_vegas_strip,the_strip,reno,sin_city|city|s:vegas t:desert p:palms a:39,37,35,33 q:much c:3,39,37,35 k:bright_hotel_strip_in_the_desert + casino neon lights palms signs pyramid?~ - pines church|Las Vegas
miami|miami,miami_beach,south_beach,vice_city,gta_vice_city,fort_lauderdale,miami_vice|city|s:miami t:meadow w:sea p:palms c:2,37,39 e:some k:white_low_city_by_the_beach + hotel.white palms! beach neon~ - pines|Miami
houston|houston,dallas,austin,atlanta,denver,phoenix,san_antonio,albuquerque,kansas_city,nashville,charlotte,indianapolis,columbus|city|s:modern t:meadow + skyscraper vehicles~|American city
mexicocity|mexico_city,ciudad_de_mexico,cdmx,mexiko_stadt,monterrey,guadalajara,tijuana|city mexico|s:modern t:meadow c:33,35,38,34 k:big_city + colourhouses midrise church mountains@back - pines|Mexico City
havana|havana,la_habana,habana,havanna,old_havana,trinidad|cuba|s:havana k:low_old_colourful_town + colourhouses palms vehicles~ water - skyscraper|Havana
rio|rio_de_janeiro,rio_city,copacabana,ipanema,favela,sao_paulo,salvador,florianopolis,rio|city|s:rio t:meadow d:steep w:sea p:palms e:many c:33,34,35,37,38 k:city_between_beach_and_steep_hills + statue.white@back colourhouses beach palms mountains.green - pines|Rio de Janeiro
buenosaires|buenos_aires,santiago,lima,bogota,medellin,quito,la_paz,caracas,montevideo,cartagena|lowcity|s:paris t:meadow d:hills c:35,33,3 + colourhouses mountains@back church|South American city
london|london,londres,londra,westminster,big_ben,tower_bridge,soho,camden,sherlock,sherlock_holmes,piccadilly|city|s:london t:meadow c:34,40 w:river e:some k:brick_city + clocktower row bridge vehicles.red lamp water - palms neon cacti|London
edinburgh|edinburgh,glasgow,dublin,york,belfast,cardiff,oxford,cambridge|england|s:london l:castle c:1 + castle@back narrow stonehouses|old British town
manchester|manchester,liverpool,birmingham,leeds,sheffield,newcastle|city england|s:london c:34 + chimney row|English city
paris|paris,parisian,eiffel,eiffel_tower,tour_eiffel,eiffelturm,torre_eiffel,montmartre,champs_elysees,arc_de_triomphe,notre_dame,louvre|city|s:paris t:meadow c:3 r:1 w:river e:some k:city_of_pale_stone + lattice.brown palehouses trees lamp bridge~ - skyscraper neon palms cacti|Paris
lyon|lyon,marseille,bordeaux,toulouse,strasbourg,lille,nantes,carcassonne,mont_saint_michel,avignon,colmar,normandy,bretagne,brittany|france|w:river + bridge tower stonehouses|old French town
riviera|french_riviera,cote_dazur,cannes,saint_tropez,st_tropez,nice_france|lowcity|s:miami t:meadow w:sea p:palms c:2,3 r:34 d:steep + hotel.white boat palms|French Riviera
monaco|monaco,monte_carlo,monaco_f1,monaco_gp,monaco_grand_prix,montecarlo|racetrack city|s:monaco w:sea d:steep c:3,2 r:34 e:few p:palms k:race_through_the_harbour_town + midrise.beige boat! barrier stadium water tunnel~ - farm barn skyscraper|Monaco
romecity|rome,roma,rom_city,vatican,naples,napoli,neapel,pompeii,palermo,sicily,sicilia|rome italy|s:paris l:marble c:34,3 k:old_city_of_temples + temple aqueduct dome~ row stadium - barn|Rome
venice|venice,venecia,venedig,venise,veneza,venezia,burano,murano|lowcity|s:venice t:meadow w:canal c:34,33,3,35 r:34 e:none k:town_in_the_water + canal! colourhouses bridge! boat tower~ - skyscraper palms pines mountains|Venice
florence|florence,firenze,florenz,milan,milano,turin,torino,verona,bologna,pisa,leaning_tower|italy|s:paris w:river + dome palehouses bridge tower|old Italian city
barcelona|barcelona,madrid,valencia,seville,sevilla,granada,malaga,bilbao,toledo,sagrada_familia|spain|s:paris c:3,34 + palehouses church palms - castle|Spanish city
lisbon|lisbon,lisboa,lissabon,lisbonne,porto,sintra,alfama|portugal|s:lisbon d:steep k:hillside_town + colourhouses roofs.orange hills! water train~ - skyscraper pines|Lisbon
berlin|berlin,hamburg,frankfurt,munich,munchen,cologne,koln,stuttgart,dusseldorf,leipzig,dresden|city germany|s:modern c:3,1 e:some w:river + midrise needle trees - barn castle|German city
zurich|zurich,geneva,lucerne,luzern,bern,interlaken,lauterbrunnen,salzburg|alps lowcity|t:meadow w:lake c:3,2 + mountains@back water clocktower - narrow|Swiss town
amsterdam|amsterdam,utrecht,delft,rotterdam_old,haarlem|netherlands|s:amsterdam c:33,34,40,38,32 e:some k:narrow_gabled_houses_on_canals + row! canal! bridge boat trees - skyscraper windmill mountains church|Amsterdam
bruges|bruges,brugge,ghent,gent|belgium|s:amsterdam c:33,34 e:some k:narrow_gabled_houses_on_canals + row! canal! bridge boat trees - skyscraper windmill mountains|Old canal town
copenhagen|copenhagen,kopenhagen,nyhavn,stockholm,oslo,bergen,gothenburg,helsinki,trondheim,tallinn,riga|lowcity|s:amsterdam t:meadow w:sea c:33,35,38,34 + row boat water church|northern harbour town
moscow|moscow,moscu,moskau,moscou,kremlin,red_square,st_petersburg,saint_petersburg,novosibirsk,kiev,kyiv,minsk,moskva|city russia|s:moscow t:winter c:33,3 k:big_snowy_city + dome tower.red midrise church - palms woodhouses|Moscow
istanbul|istanbul,estambul,constantinople,ankara,byzantine,constantinopla,hagia_sophia|turkey|s:istanbul t:desert w:sea d:steep c:3,2 r:33 k:dense_houses_on_slopes_by_the_water + dome minaret house! water market - pines skyscraper|Istanbul
athens|athens,atenas,athen,athenes,acropolis,sparta,olympus,mount_olympus|rome|s:old t:desert c:2 d:hills + temple whitehouses hills|Athens
cairo|cairo,el_cairo,kairo,le_caire,giza,luxor,alexandria,sphinx|egypt lowcity|s:adobe l:adobe t:desert c:3 e:few p:palms k:sand-coloured_town + pyramid@back house! palms market minaret - skyscraper church|Cairo
marrakech|marrakech,marrakesh,casablanca,fez,tangier,tunis,algiers,timbuktu,chefchaouen,medina|arabia lowcity|s:adobe c:34,3 + market narrow palms minaret - church|Marrakech
dubai|dubai,abu_dhabi,doha,qatar,burj_khalifa,emirates,uae,kuwait,riyadh,saudi_arabia,bahrain|city|s:dubai t:desert w:sea p:palms c:37,2 k:glass_city_in_the_sand + needle! skyscraper palms water - pines church|Dubai
telaviv|tel_aviv,beirut,haifa|city|s:miami t:desert w:sea p:palms c:2 + palms beach midrise|city on the Mediterranean
lagos|lagos,nairobi,accra,addis_ababa,kinshasa,dakar,abidjan|city|t:meadow p:palms c:3,34 + market palms midrise|African city
sydney|sydney,melbourne,brisbane,perth,auckland,wellington,adelaide,gold_coast|city|s:miami t:meadow w:sea e:some + water bridge boat skyscraper|harbour city
baku|baku,azerbaijan,baku_f1,tbilisi,yerevan|city|s:paris t:desert w:sea c:3 + greatwall skyscraper@back palehouses|Baku`;
  const SPOTS = `
greatwall|great_wall_of_china,great_wall,chinese_wall,gran_muralla,muraille_de_chine,chinesische_mauer|china|t:meadow d:mountains e:some u:old + greatwall! tower hills - village pagoda|Great Wall
grandcanyon|grand_canyon,gran_canon,colorado_river,bryce_canyon,zion,antelope_canyon,horseshoe_bend|arizona|k:deep_red_canyon + cliffs!.red water? - cacti|Grand Canyon
niagara|niagara,niagara_falls,iguazu,victoria_falls,angel_falls||t:meadow u:wild d:cliffs w:river e:many + waterfall! cliffs trees|great waterfalls
stonehenge|stonehenge,standing_stones,stone_circle,druid,celtic||t:meadow u:old d:flat e:few + stonering! hills? rocks~ - skyscraper|stone circle
easterisland|easter_island,moai,rapa_nui||t:meadow u:old w:sea e:none + statue! hills|Easter Island
kilimanjaro|kilimanjaro,mount_kenya|savanna|+ mountains!*1@back snowcaps@back|Kilimanjaro
vesuvius|vesuvius,etna,mount_etna,krakatoa,mount_doom,eyjafjallajokull|volcanoland||volcano
nurburgring|nurburgring,nuerburgring,nordschleife,green_hell,the_ring_germany,eifel,hockenheim|racetrack|d:hills e:dense p:trees k:race_road_through_dense_woods + trees! barrier fence~ stadium?~ - palms skyscraper|Nurburgring
spaf1|spa_francorchamps,francorchamps,spa_circuit,spa,eau_rouge,ardennes,spa_track|racetrack|d:hills e:dense p:pines + pines! hills - palms|Spa
monza|monza,imola,mugello,silverstone,brands_hatch,donington,goodwood,le_mans,estoril,jerez,catalunya,hungaroring,red_bull_ring,zandvoort,zolder,assen,brno|racetrack|e:some + trees|European circuit
suzuka|suzuka,fuji_speedway,motegi,tsukuba|racetrack|e:some f:39 + blossom hills|Suzuka
laguna|laguna_seca,sonoma,cota,circuit_of_the_americas,road_atlanta,watkins_glen,willow_springs|racetrack|t:desert d:hills + hills|American circuit
bathurst|bathurst,mount_panorama,phillip_island|racetrack|d:mountains t:meadow + trees hills|Bathurst
daytona|daytona,indianapolis_speedway,indy_500,talladega,indy|racetrack|+ stadium! palms~|oval speedway
interlagos|interlagos,brazilian_gp|racetrack|e:some p:palms + palms|Interlagos
bahrainf1|bahrain_f1,bahrain_circuit,sakhir,yas_marina,losail,jeddah|racetrack|t:desert p:palms + palms lights|desert circuit
isleofman|isle_of_man,isle_of_man_tt,tt_race,country_lane,country_lanes,country_road|england|u:town + stonehouses greatwall?~ hills - narrow|Isle of Man
pikespeak|pikes_peak,stelvio,stelvio_pass,transfagarasan,trollstigen,col_de_turini,mont_ventoux,furka,gotthard,grossglockner|mountainroad|t:meadow e:some d:mountains + cliffs|high mountain pass
dakar_rally|dakar_rally,paris_dakar,baja|sahara|+ flags camp|Dakar rally
rainbowroad|rainbow_road,mario_kart_rainbow_road|space|a:red,orange,yellow,green,blue,purple k:many_colours + rainbow! stars crystals island - village trees|Rainbow Road
mariokart|mario_kart,mario,super_mario,mushroom_kingdom,luigi,toad,nintendo|| t:meadow d:hills a:red,yellow,green + mushrooms castle hills pipes~ flags~|Mushroom Kingdom
bowser|bowsers_castle,bowser_castle,bowser,ganon,ganondorf|evil|l:castle + castle.black|Bowser's castle
greenhill|green_hill_zone,sonic,sonic_the_hedgehog||t:meadow d:cliffs p:palms w:lake + palms cliffs flowers waterfall rockarch|Green Hill Zone
minecraft|minecraft,minecraft_world,blocky,voxel,roblox,terraria||t:meadow d:cliffs e:some k:world_of_plain_blocks + trees cliffs house water~|Minecraft world
nether|nether,the_nether|volcanoland||the Nether
fortnite|fortnite,pubg,battle_royale||t:meadow a:purple,teal d:hills + house trees hills tower|Fortnite island
animalcrossing|animal_crossing,stardew,stardew_valley,harvest_moon|farm|e:some w:river + house flowers trees|little farm village
pokemon|pokemon,pallet_town,kanto||t:meadow l:timber + house trees water flowers|Pokemon town
zelda|zelda,breath_of_the_wild,botw,hyrule,tears_of_the_kingdom,totk,ghibli,studio_ghibli,totoro,howls_moving_castle,genshin,genshin_impact,shadow_of_the_colossus||t:meadow u:old d:hills e:some q:little x:y k:wide_green_land_with_old_ruins + ruinhouse? hills mountains@back trees castle@back~ - skyscraper|wide green Hyrule
skyrim|skyrim,elder_scrolls,whiterun,winterfell,game_of_thrones,westeros,the_witcher,witcher,castle_black,the_north,north_of_the_wall,narnia,god_of_war|medieval|t:winter d:mountains p:pines l:castle + castle mountains pines|snowy fantasy land
eldenring|elden_ring,dark_souls,bloodborne,diablo,limgrave|medieval|x:y a:yellow,purple e:some + castle ruinhouse deadtrees|dark fantasy land
hogwarts|hogwarts,harry_potter,hogsmeade,hogwarts_castle,wizarding_world|medieval|t:meadow l:castle d:mountains w:lake e:dense f:36 k:great_castle_by_a_dark_wood + castle! tower trees.green water hills - skyscraper|Hogwarts
diagon|diagon_alley|lowcity|s:london + narrow shops signs|Diagon Alley
shire|shire,the_shire,hobbit,hobbits,hobbiton,bag_end||t:meadow l:timber u:town d:hills e:some k:green_hills_and_small_houses + village? hills flowers trees water? - skyscraper|the Shire
rivendell|rivendell,elven,elves,elf,elvish,lothlorien||t:autumn l:marble d:cliffs e:many + waterfall temple arch trees|elven valley
minastirith|minas_tirith,gondor,helms_deep,rohan|medieval|l:castle c:2 d:mountains + castle!.white mountains greatwall~|white fortress
mordor|mordor,lord_of_the_rings_mordor,isengard,barad_dur,sauron|evil|t:desert e:none d:cliffs k:black_volcano_land + volcano lava tower.black rocks.black mountains - flowers water village trees|Mordor
lotr|lord_of_the_rings,lotr,the_hobbit|newzealand|l:castle + castle|Middle-earth
upsidedown|upside_down,stranger_things,the_upside_down,hawkins|spooky|t:autumn a:red,blue e:many k:dead_wood + deadtrees! vines ruinhouse - flowers palms|the Upside Down
tatooine|tatooine,star_wars,mos_eisley,jakku,dune_movie,arrakis,dune_planet|sahara|l:adobe u:town + dome house? cliffs machines dunes|desert planet
hoth|hoth|arctic||Hoth
endor|endor,ewok,ewoks,kashyyyk||t:meadow u:wild e:dense p:pines f:36 + pines! treehouse|Endor
naboo|naboo,wakanda,asgard|rome|w:lake a:yellow + temple waterfall|shining capital
pandora|pandora,avatar,avatar_movie|jungle|a:teal,purple f:39 + island crystals waterfall|Pandora
jurassic|jurassic_park,jurassic_world,jurassic,isla_nublar,dinosaur_park,dino_park,ark_survival|jungle|+ dinosaurs hunter fence - house|Jurassic Park
barbie|barbie,barbieland,barbie_world,hello_kitty|pastel|m:n u:town c:39 f:39 a:39,2 k:everything_pink + house.pink palms|Barbie world
wonderland|alice_in_wonderland,wonderland,mad_hatter|medieval|a:purple,red,yellow + mushrooms castle flowers|Wonderland
squidgame|squid_game|playground|a:39,37|Squid Game
backrooms|backrooms,the_backrooms|nothing|m:n g:35 c:35 + odd|the Backrooms
forza|forza,forza_horizon,forza_horizon_4,the_crew,need_for_speed,nfs,asphalt,gran_turismo||t:meadow d:hills e:some + trees hills house flags|open country road
gta|gta,grand_theft_auto,gta_6,gta_vi|losangeles||GTA city
wipeout|wipeout,f_zero,fzero,f-zero|cyberpunk||future racing city
hillsofrome|windows_xp,bliss,windows_wallpaper||t:meadow u:wild d:hills e:none q:little + hills - rocks|green hills`;

  // Things one city is known by: thing (empty: we have none like it) > place : names. Alone they mean the city with that thing in it,
  // beside another place only the thing, and after a "no" the thing goes and the city stays.
  const LANDMARKS = `
lattice>paris:eiffel,eiffel_tower,tour_eiffel,eiffelturm,torre_eiffel
lattice>tokyo:tokyo_tower
needle>tokyo:tokyo_skytree,skytree
clocktower>london:big_ben,elizabeth_tower
bridge>london:tower_bridge,london_bridge
ferris>london:london_eye
>london:buckingham_palace
>paris:arc_de_triomphe,arc_de_triomph,louvre
church>paris:notre_dame
statue>newyork:statue_of_liberty,lady_liberty,estatua_de_la_libertad,freiheitsstatue
>newyork:empire_state,empire_state_building,chrysler_building
needle>dubai:burj_khalifa
hotel>dubai:burj_al_arab
suspension>sanfrancisco:golden_gate
island>sanfrancisco:alcatraz
statue>rio:christ_the_redeemer,cristo_redentor,christus_statue
church>barcelona:sagrada_familia
dome>moscow:kremlin,st_basils,saint_basils,basilius_kathedrale
dome>istanbul:hagia_sophia,blue_mosque
temple>athens:acropolis,akropolis
statue>cairo:sphinx
>berlin:brandenburg_gate,brandenburger_tor
stadium>romecity:colosseum,coliseum,coliseo,colisee,kolosseum
tower>florence:leaning_tower,leaning_tower_of_pisa,tower_of_pisa
needle>seattle:cn_tower
>sydney:sydney_opera_house,opera_house
temple>india:taj_mahal
mountains>fuji:mount_fuji,mt_fuji,fuji,fujisan,fuji_mountain
greatwall>greatwall:great_wall_of_china,great_wall,chinese_wall,gran_muralla,muraille_de_chine,chinesische_mauer
statue>easterisland:moai
mountains>alps:matterhorn`;

  // Pictures typed on a phone, as words. One that is not here says nothing.
  const PICTURES = '\u{1F334} palm|\u{1F3DD} island|\u{1F3D6} beach|\u{1F30A} sea|\u{1F41A} beach|\u{1F3C4} beach|\u{26F1} beach umbrella|\u{2744} snow|\u{2603} snowman|\u{26C4} snowman|\u{1F328} snow|\u{1F3BF} ski resort|\u{26F7} ski resort|\u{1F3C2} ski resort|\u{1F9CA} iceberg|\u{1F30B} volcano|\u{1F525} fire|\u{1F3F0} castle|\u{1F3EF} japanese castle|\u{1F3D9} city|\u{1F306} city sunset|\u{1F307} city sunset|\u{1F303} city night|\u{1F309} bridge night|\u{1F3E2} office|\u{1F3EC} shop|\u{1F3EA} shop|\u{1F3E8} hotel|\u{1F3E0} house|\u{1F3E1} house|\u{1F3D8} houses|\u{1F3DA} ruined house|\u{1F6D6} hut|\u{1F3ED} factory|\u{26EA} church|\u{1F54C} mosque|\u{1F54D} temple|\u{26E9} torii|\u{1F3DB} temple|\u{1F5FC} eiffel tower|\u{1F5FD} statue of liberty|\u{1F5FF} moai|\u{1F5FB} mount fuji|\u{1F3D4} snowy mountains|\u{26F0} mountains|\u{1F3D5} camp|\u{26FA} camp|\u{1F3DC} desert|\u{1F335} cactus|\u{1F42A} camel|\u{1F42B} camel|\u{1F383} pumpkin|\u{1F47B} spooky|\u{1F480} spooky|\u{1F987} spooky|\u{1F578} spooky|\u{1F9DB} vampire|\u{1F9DF} zombie apocalypse|\u{1F338} cherry blossom|\u{1F33A} flowers|\u{1F33B} sunflowers|\u{1F337} tulips|\u{1F339} roses|\u{1F33C} flowers|\u{1F490} flowers|\u{1F332} pine|\u{1F333} tree|\u{1F343} trees|\u{1F33F} plants|\u{1F340} green|\u{1F341} maple autumn|\u{1F342} autumn|\u{1F384} christmas|\u{1F385} santa|\u{1F936} santa|\u{1F6F7} sleigh|\u{1F381} presents|\u{1F36D} lollipop|\u{1F36C} candy|\u{1F370} cake|\u{1F9C1} cupcake|\u{1F366} ice cream|\u{1F369} donut|\u{1F344} mushroom|\u{1F38B} bamboo|\u{1F38D} bamboo|\u{1F33E} wheat field|\u{1F33D} corn field|\u{1F69C} tractor|\u{1F404} cow|\u{1F42E} cow|\u{1F411} sheep|\u{1F40E} horse|\u{1F434} horse|\u{1F418} elephant|\u{1F992} giraffe|\u{1F43B} bear|\u{1F98C} deer|\u{1F40A} crocodile|\u{1F98F} rhino|\u{1F9A3} mammoth|\u{1F995} longneck|\u{1F996} t rex|\u{1F409} dragon|\u{1F432} dragon|\u{1F680} rocket|\u{1F6F8} ufo|\u{1F47D} space|\u{1F319} night|\u{1F311} moon|\u{1F315} moon|\u{1F31A} moon|\u{2B50} stars|\u{1F31F} stars|\u{1FA90} space|\u{1F30C} space|\u{2604} space|\u{1F31E} sunny|\u{2600} sunny|\u{1F305} sunset sea|\u{1F304} sunset mountains|\u{1F308} rainbow|\u{1F327} rain|\u{26C8} storm|\u{1F32B} fog|\u{1F6A2} ship|\u{26F5} boat|\u{1F6A4} boat|\u{26F2} fountain|\u{1F3EE} lantern|\u{1F488} neon|\u{1F3B0} casino|\u{1F3B2} casino|\u{1F3A1} ferris wheel|\u{1F3A2} roller coaster|\u{1F3AA} circus|\u{1F388} balloons|\u{1F386} fireworks|\u{1F387} fireworks|\u{1F389} party|\u{1F38A} party|\u{1F382} birthday|\u{1F973} party|\u{1F9E7} chinese new year|\u{1F54E} hanukkah|\u{1FA94} diwali|\u{1F95A} easter eggs|\u{1F423} easter|\u{1F430} easter|\u{1F983} thanksgiving|\u{2618} st patricks day|\u{1F340} st patricks day|\u{1F498} valentines|\u{1F49D} valentines|\u{1F496} valentines|\u{1F3C1} race track|\u{1F3CE} race track|\u{1F3DF} stadium|\u{1F682} train|\u{1F686} train|\u{2708} airplane|\u{1F697} cars|\u{1F695} taxi|\u{1F48E} crystals|\u{1F3F4}\u{200D}\u{2620} pirate|\u{2620} pirate|\u{1F920} cowboy|\u{1F977} ninja|\u{1F9D9} wizard|\u{1F9DD} elves|\u{1F478} princess|\u{1F916} futuristic|\u{1F4A7} water|\u{1F40B} sea|\u{1F42C} sea|\u{1F420} coral reef|\u{1FAB8} coral|\u{1FAA8} rocks|\u{1FAB5} wood|\u{1F6B7} no|\u{1F6AB} no|\u{274C} no|\u{1F645} no|\u{27A1} then|\u{2192} then|\u{1F51C} then|\u{1F7E5} red|\u{1F534} red|\u{2764} red|\u{1F7E7} orange|\u{1F7E8} yellow|\u{1F7E9} green|\u{1F7E6} blue|\u{1F535} blue|\u{1F7EA} purple|\u{1F7E3} purple|\u{2B1B} black|\u{26AB} black|\u{1F5A4} black|\u{2B1C} white'.split('|'),
    FLAGS = 'jp japan|us usa|fr france|it italy|es spain|pt portugal|de germany|nl netherlands|be belgium|gb england|uk england|ie ireland|gr greece|tr turkey|ru russia|is iceland|se sweden|fi finland|no norway|dk denmark|ch switzerland|at austria|cz czech|pl poland|hu hungary|hr croatia|ro romania|in india|np nepal|th thailand|vn vietnam|id bali|ph philippines|kr korea|cn china|mn mongolia|eg egypt|ma morocco|ke kenya|tz tanzania|za south africa|mg madagascar|au australia|nz new zealand|mx mexico|pe peru|cu cuba|jm jamaica|br brazil|ar argentina|cl andes|co colombia|ca canada|mc monaco|sg singapore|ae dubai|sa arabia|hk hong kong|tw taiwan|ua kiev|az baku|jo petra|il jerusalem'.split('|');

  // Holidays: which place is which, and how it is meant. Their scenes are built by tm_autodeco_rules.js.
  const FEASTS = {
    christmas: ['christmas', 'town'], santaland: ['christmas', 'santa'], xmasmarket: ['christmas', 'market'], candychristmas: ['christmas', 'candy'], newyear: ['newyear'], lunarnewyear: ['lunar'], halloween: ['halloween'], dayofthedead: ['dead'], easter: ['easter'],
    birthday: ['birthday'], partyland: ['birthday', 'party'], carnival: ['carnival'], valentines: ['valentine'], hanukkah: ['hanukkah'], diwali: ['diwali'], ramadan: ['ramadan'], harvestfest: ['harvest'], stpatrick: ['stpatrick'], nationalday: ['national'],
  };
  // The colours of a country's flag, for its national day.
  const FLAGC = { usa: [33, 2, 38], france: [38, 2, 33], canada: [33, 2], england: [38, 2, 33], mexico: [36, 2, 33], india: [34, 2, 36], germany: [32, 33, 35], netherlands: [34, 2, 38], italy: [36, 2, 33], ireland: [36, 2, 34], brazil: [36, 35, 38], japan: [2, 33], australia: [38, 2, 33], newzealand: [38, 2, 33], switzerland: [33, 2], alps: [33, 2], norway: [33, 2, 38], sweden: [38, 35], finland: [2, 38], denmark: [33, 2], poland: [2, 33], singapore: [33, 2], spain: [33, 35], china: [33, 35], korea: [2, 33, 38], turkey: [33, 2], russia: [2, 38, 33], greece: [38, 2], portugal: [36, 33], belgium: [32, 35, 33], argentina: [37, 2], colombia: [35, 38, 33], peru: [33, 2], cuba: [38, 2, 33], jamaica: [36, 35, 32], ukraine: [38, 35], southafrica: [36, 35, 33], vietnam: [33, 35], philippines: [38, 2, 33], indonesia: [33, 2] };
  // How they are really typed -> one word of ours. "Easter Island", a party hat and the city of New York are none.
  const FEAST = / (?:christmas|santaland|xmasmarket|candychristmas|newyear|lunarnewyear|halloween|dayofthedead|easter|birthday|party|carnivalfest|valentines|hanukkah|diwali|ramadan|harvestfest|stpatrick|nationalday\w*) /;
  const DAYS = [
    // (The eggs alone are the holiday, if they are wanted.)
    [/\beaster (?=eggs?\b)/g, (a, i, s) => (/\b(?:no|without|not|any|zero)(?: \w+)? $/.test(s.slice(0, i)) ? a : ' easter with ')],
    [/\beaster (?=islands?\b)/g, 'easter '],
    [/\bparty (?:hats?|buses|bus|vans?|poopers?|members?|animals?|tricks?)\b|\b(?:political|third|search|green|labou?r|republican|democratic) part(?:y|ies)\b|\bchristmas islands?\b|\bboxing (?:ring|match|gloves?)\b/g, ' '],
    // "Not too scary", "cute", "for kids": Halloween without its graves (see wish.gentle).
    [/\b(?:(?:but|and|just|only|please|make it|keep it|its|it is|is|nothing|no|not|dont|do not|never|isnt|without|be|being|make|too|so|very|that|really|overly|super|all|at all|as|much|any|a|bit) )*(?:not|no|nothing|never|without|isnt|dont)(?: (?:make|be|being|it|too|so|very|that|really|overly|super|all|as|much|any|a|bit|to))* (?:scary|spooky|creepy|frightening|terrifying|gory|horror|bloody)(?: (?:stuff|things?|parts?|looking|at all|please|one))*\b/g, (a, i, s) => (/hal+[aeo]+w+[ei]+n/.test(s) ? ' @gentle ' : a)],
    [/\b(?:(?:family|kids?|child(?:ren)?) friendly|friendly|cute|wholesome|(?:good |fun |ok |safe )?for (?:the |my |little |small |young )*(?:kids?|children|toddlers|family))\b/g, (a, i, s) => (/hal+[aeo]+w+[ei]+n/.test(s) ? ' @gentle ' : a)],
    [/\b(no|without|not any|minus) (?:any |the )?christmas (?=(?:presents?|gifts?|lights?|music|songs?|decorations?|stuff|people|crowds?|houses?|markets?)\b)/g, '$1 '],
    [/\b(?:merry |happy |a |the |my |very )+(?=(?:x ?-?mas|chr|new ?y|hal+o|easter|birth|valent|diwal|c?hanuk|thanksg|lunar|chinese new|st |saint |eid|ramad|fourth|4th))/g, ' '],
    [/\bx ?-?mas+\b|\bchri?s?t?m+[aeiu]s+s?\b|\bchirstmas\b|\bcristmas\b|\bcrhistmas\b|\bchristams\b|\bchrist mas\b|\bkerst(?:mis)?\b|\bjul(?=(?:tid|en)?\b)(?:tid|en)?\b|\bboxing day\b|\b(?:the )?(?:winter |xmas )?holidays? season\b|\bhappy holidays?\b|\bwinter holidays?\b/g, 'christmas'],
    [/\bhaunted (?:houses?|mansions?|manors?|castles?|villages?|forests?|woods?)\b(?=.*\b(?:pumpkins?|witch(?:es)?|ghosts?|candy corn)\b)/g, 'halloween'], [/\bwhite christmas\b/g, 'christmas snow'], [/\bchristmas (?:eve|day|time|ish|y|sy|theme[ds]?|vibes?|mood|spirit|style|morning)\b/g, 'christmas'],
    [/\b(no|without|minus|skip|not|except|but no|remove|less) (?:any |the )?(?:santas?(?: claus)?|father christmas)\b/g, '$1 sleigh'],
    [/\bsanta (?=(?:barbara|cruz|fe|maria|clara|ana|rosa|marta|catarina|lucia|teresa|elena|helena|rita|clarita|catalina|marina|ponsa|margherita|coloma|eulalia)\b)/g, ''],
    [/\bsantas (?:sleigh|sled|sledge|reindeers?)\b/g, 'sleigh'],
    [/\b(?:santa|santas|santa claus|elf|elfs|elves|christmas elves) (?:claus )?(?:little )?(?:village|workshop|work shop|town|factory|home|house|land|lodge|grotto|place|hut|world)\b(?:,? (?:at|on|in|near|from) (?:the )?north ?pole\b)?|\b(?:the )?north ?pole(?: with santa| village| workshop)?\b|\bsanta claus\b|\bsanta\b(?! (?:monica|barbar[a-z]*|cruz|fe|maria|clara|ana|rosa|marta|catarina|lucia|teresa|elena|helena|rita|clarita|catalina|marina|ponsa|margherita|coloma|eulalia)\b)/g, (a) => ' santaland ' + (/\bel[fv]/.test(a) ? ', xmaselves , ' : '')],
    [/\bchristmas (?=santaland)|(?<=santaland) +christmas\b/g, ' '],
    [/\bchristmas (?:markets?|fair|town square|stalls?)\b|\bchrist ?kindl? ?mark(?:t|et)\b|\bweihnachtsmarkt\b/g, ' xmasmarket '],
    [/\b(?:candy(?: ?cane)?(?: ?land)?|gingerbread|sweets?|sugar|cookie) (?:village |town |house |world )?christmas\b|\bchristmas (?:themed )?(?:candy ?land|candy ?world|candy ?cane land|gingerbread(?: (?:village|town|house|land))?|(?:in|with) (?:a )?candy ?land|candy (?:village|town|world))\b|\bcandy ?cane (?:lane|land|village|town)\b|\bgingerbread (?:village|house|town|land|city)s?\b/g, ' candychristmas '],
    [/\b(?:chinese|lunar|korean|vietnamese|asian|cny)(?: (?:lunar|moon))? (?:new ?years?(?: eve| day| festival)?)\b|\bcny\b|\bspring festival\b|\bseollal\b|\btet (?:festival|holiday)\b|\byear of the (?:\w+ )?(?:dragon|snake|horse|goat|sheep|monkey|rooster|dog|pig|rat|ox|tiger|rabbit)\b|\blantern festival\b|\bmid ?autumn (?:festival|day)\b|\bmoon festival\b|\bnouvel an chinois\b|\bano nuev[oa] chino\b|\bchinesisches neujahr\b/g, ' lunarnewyear '],
    [/\bnye\b|\bnew ?years? ?(?:eve|day|party|celebrations?|countdown|night|fireworks)?\b(?! (?:resolutions?))|\b(?:the )?(?:turn of the year|ball ?drop|hogmanay)\b|\bsyl?vester(?! stall)\b|\bnoche ?vieja\b|\bano nuev[oa]\b|\bano novo\b|\bnouvel an\b|\bneujahr\b|\b(?:countdown to|welcome to|happy) 20[2-9]\d\b/g, ' newyear '],
    [/\bnewyear +(?:20\d\d|party|themed?|eve)\b/g, ' newyear '], [/\b20\d\d +newyear\b/g, ' newyear '],
    [/\b(?:all )?hal+[aeo]+w+[ei]+n+(?:s|y)?\b|\bspooky (?:season|month|szn)\b|\btrick ?(?:or|and|n) ?treat(?:ing|ers?)?\b|\ball hallows(?: eve)?\b|\bnoche de brujas\b|\b31(?:st)? (?:of )?october\b|\boctober 31(?:st)?\b/g, ' halloween '],
    [/\bd(?:ia|ay) (?:de|of) (?:los |the )?(?:muertos|dead)\b|\bdia de muertos\b/g, ' dayofthedead '],
    [/\beast[ea]r(?:n)? (?:sunday|monday|day|time|weekend|bunn(?:y|ies)|rabbits?|theme[d]?|holidays?|egg hunt)\b|\bostern\b|\bsemana santa\b/g, ' easter '],
    [/\b(?:happy |be my )?valentine?s?(?: day| s day|s day| theme[d]?)?\b(?! (?:park|street))|\b(?:14(?:th)?(?: of)? feb(?:ruary)?|feb(?:ruary)? 14(?:th)?)\b|\bdia de los enamorados\b|\bvalentinstag\b/g, ' valentines '],
    [/\bc?hann?u[ck]?k?k?ah?\b|\bmenorahs?\b/g, ' hanukkah '],
    [/\b(?:diwali|divali|deepavali|deepawali|dipawali|diwaly|dewali)(?: festival| night)?\b/g, ' diwali '],
    // Two religions call theirs the festival of lights: beside a name of a holiday it says no other one.
    [/\b(?:the )?(?:hindu |indian |jewish )?festival of lights?(?: in india)?\b/g, (a, i, s) => (/ (?:hanukkah|diwali|christmas|santaland|newyear|lunarnewyear|ramadan) /.test(s) ? ' lights ' : /hindu|india|rangoli|diyas?\b/.test(s) ? ' diwali ' : ' hanukkah ')],
    [/\b(?:eid(?: ?(?:al|ul|el))?(?: ?(?:fitr|adha))?(?: mubarak)?|ramad[ah]n(?: kareem| mubarak)?|ramazan|bayram)\b/g, ' ramadan '],
    [/\b(?:thanks ?giv[ei]?n?g?(?: day| dinner)?|friendsgiving|harvest (?:festival|fest|feast|home|holiday)|erntedank(?:fest)?|accion de gracias|action de graces?)\b/g, ' harvestfest '],
    [/\b(?:st|saint|san|sankt)\.? ?(?:patt?ri[ck]+s?|paddys?|pattys?)(?: ?s)?(?: day)?\b|\b(?:paddys|patricks) day\b|\bleprechauns?(?: land| village)?\b|\bshamrocks?\b/g, ' stpatrick '],
    [/\b(?:(?:4|four)th(?: of)? july|july (?:the )?(?:4|four)th|july 4|4 july|(?:american|us|usa) independence day|independence day (?:of |in )?(?:america|the us|the usa|usa|us)|memorial day|presidents day)\b/g, ' nationaldayusa '],
    [/\b(?:bastille day|quatorze juillet|14 juillet|14th (?:of )?july|fete nationale)\b/g, ' nationaldayfrance '], [/\b(?:cinco de mayo|dieciseis de septiembre|5 de mayo|grito de dolores)\b/g, ' nationaldaymexico '],
    [/\bkings ?day\b|\bkoningsdag\b/g, ' nationaldaynetherlands '], [/\bsyttende mai\b/g, ' nationaldaynorway '], [/\b(?:tag der deutschen einheit|german unity day)\b/g, ' nationaldaygermany '], [/\b(?:guy fawkes|bonfire) (?:night|day)\b/g, ' nationaldayengland '],
    [/\bindia(?:n)? (?:independence|republic) day\b/g, ' nationaldayindia '], [/\b(?:canada|australia|swiss national|bundesfeier) day\b/g, (a) => ' nationalday' + (a[0] == 'c' ? 'canada ' : a[0] == 'a' ? 'australia ' : 'switzerland ')],
    [/\b(?:national|independence|republic|liberation|victory|revolution|constitution|flag) (?:day|holiday|celebration)\b|\bdia (?:de la independencia|nacional)\b|\bnationalfeiertag\b/g, ' nationalday '],
    [/^ *(christmas|santaland|xmasmarket|candychristmas|halloween|newyear|lunarnewyear|easter|valentines|birthday|hanukkah|diwali)\b *,? *(?:but |only |in |for |on )+(?:the )?(first|second) half(?: only)? *$/, '$2 half $1'],
    [/\b(?:birth ?days?|b ?-?days?|brithday|birtday|bithday|cumple(?:anos)?|geburtstag(?:sfeier)?)(?: part(?:y|ies)| bash| cakes?| celebration| theme[d]?)?\b/g, ' birthday '],
    [/\b(?:pool|garden|street|disco|dance|house|kids|office|surprise) part(?:y|ies)\b|\bpart(?:y|ies) (?:time|theme[d]?|town|land|vibes?)\b/g, ' party '],
    [/\bmardi ?gras\b|\b(?:rio |venice |brazilian |new orleans )?carnaval\b|\bcarnival (?:in|of|at) (?=rio|venice|cologne|new orleans|brazil)|\b(?:rio|venice|brazilian|cologne) carnival\b|\bkarneval\b|\bfasching\b/g, (a) => ' carnivalfest ' + (/rio|brazil/.test(a) ? 'rio ' : /^venice/.test(a) ? 'venice ' : '')],
    // A rainbow of a holiday stands over the road; it is no colour of the ground then.
    [/\b(?:(?:a|an|the|big|giant|huge|great|double|one) )*rainbows?\b(?! (?:colou?r|road|coloured|colored|trees|houses|ground))/g, (a, i, s) => (/ stpatrick /.test(s) || (/^(?:a|the|big|giant|huge|great|double|one) /.test(a) && FEAST.test(s)) ? ' rainbowarch ' : a)],
    [/\bheart (?=of (?:the|a|my|town|city)\b)/g, ' '],
  ];

  // ==== the words round them ==========================================================================================
  const NUMBERS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, dozen: 12, couple: 2, pair: 2, several: 4, single: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, deux: 2, trois: 3, quatre: 4, cinq: 5, eine: 0.5, zwei: 2, drei: 3, vier: 4, funf: 5, dois: 2, duas: 2, quatro: 4 };
  const words = (s) => s.trim().split(/\s+/);
  const MANY = new Set(words('lots lot many much more tons full loads plenty dense densely thick endless hundreds thousands muchos muchas mucho mucha mas muitos muitas muito beaucoup viele vielen viel mehr plein tupido denso dichten dichter dichte dicht zillion everywhere heaps')),
    BIG = new Set(words('big huge bigger larger taller higher large giant massive tall high enormous gigantic towering great colossal vast grande grandes gran enorme enormes gigante alto altos alta altas gross grosse grossen grosser grosses hohe hohen riesig riesige geant geante grands haute hautes mega biggest wide')),
    FEW = new Set(words('few fewer less little sparse sparsely scattered minimal_few pocos pocas poco menos wenig wenige weniger peu moins poucos poucas pouco menos handful occasional')),
    SMALL = new Set(words('small tiny low light mini smaller shorter lower pequeno pequena pequenos pequenas petit petite petits petites klein kleine kleinen kleiner kleines chico bajas pequenino little')),
    NOT = new Set(words('no not without none never remove except minus zero hate avoid nor neither sin sans ohne kein keine keinen sem nicht pas ni skip lose excluding')),
    // Say nothing about the map. No typo rule touches them.
    PLAIN = new Set(words(`parked herd herds flock flocks change changes trip trips journey travel travelling cruise cruising tour guarding guarded sum da dat dis luv kool smol rly plz pls wanna deep early last nothing faster slower thru path paths sun district highway freeway motorway autobahn climb climbs climbing hidden flying square silent tracks rise wit default table pizza soccer football hazlo haga hagan hacer hazme quisiera than until till after active di della nel actual entire separate particular certain fine exactly anyway time times thinking thought tell told idea ideas sick dope epic_ insane cooler nicer prettier please_ thx ty bruh fr ngl tbh asap work works working job done finished_ able try trying hope hopefully wait wish wishes ask asking asked request dinner lunch breakfast remember remind reminds always often sometimes usually today tomorrow yesterday lives lived life called_ name a an the of in on by for from some my me i it its is are be as like make made want need please would should can could that this these those there them has have near next beside around along over under between up down very really just kind sort style
styled themed theme deco decoration decorate decorated to at map track road roads place places world scene looking look looks feel feels vibe vibes nice cool beautiful pretty good best bunch kid kids child children childrens where which who what when also plus through across every each all any other something things thing stuff
put add give get chasing standing walking swimming hiding watching living real realistic build built create pls plz idk ok okay so u ur we you your our they was were will go goes going gone if mimic mimicking imitate imitating copy resemble resembling replica recreate inspired based similar reminiscent
version type esque ish maybe perhaps somewhere anywhere if possible possibly u can lets let us use using used have having show shows shown see seen visible driving drive drives driven race racing_verb car_race turn curves curve corner corners side sides both left right top bottom out
of off inside outside within itself bit parts part whole entire everything all kinds lot too then_ even still already do does did done am im id ill ive youre dont_ cant wont isnt arent about how why because since while during again new different various own same such stuffs area areas background_ section zone
environment setting atmosphere ambience aesthetic aesthetics design designed layout landscape_ scenery view views color colour colored coloured colors_ sized shaped made_of filled covered lined surrounded surrounding running run runs growing grow grows leading lead leads coming come comes hanging lying placed located set
cute_ amazing awesome great_ perfect fun interesting unique favourite favorite super extra quite fairly pretty_ rather much_ way possible thats whats theres heres hes shes theyre not_ yes yeah yo hey hi hello thanks thank bro lol lmao haha man dude guys omg wow uh um hmm well_ actually basically literally honestly just_ simply
player players game games level levels polytrack auto autodeco ai generate generated generator mode surprise anything whatever random_ choose pick decide feeling mood sense kinda sorta gonna wanna gotta tho though cause cuz em th nd st rd per via etc eg ie
bord lined connected joined linked separated called named turns lovely gorgeous spaces index lager forty cater hamburger hamburgers presently homely keeper rowed boots booted spacey spacious loves loving screened stages staged signed fired springy hotly dryer colder presenter spotted starry townie treed waller watered watery welles woody wooded walled yorker think guess pretty open wall_to_wall like_ some_ into_ onto toward towards against above below behind_ front back close far away long short middle_ end_ first last second third half other another others else more_ most least enough lots_ always often sometimes maybe_ never_ here everywhere_ start_ finish_ line lap laps jump jumps loop loops
un una unos unas el la los las lo del al de y o en es son por para como pista mapa quiero algo haz hacer estilo bonito bonita lindo hermosa hermoso con_ que se mi hay cerca lado mucho_ muy tipo todo todos toda carretera camino
le les des du au aux et ou une est sont dans sur je veux avec_ qui que ce cette comme piste carte style_ joli jolie tres route pres petit_ genre vers fais mets moi
der die das den dem ein einen einem einer und_ oder_ ist sind im am auf an zu von vom bei ich will mochte eine strecke karte wie so schon schone schonen sehr bitte mach etwas durch neben uber unter entlang aus
um uma uns umas os as do da dos das na nas nos em ao pelo pela eu quero faz faca bonito_ lindo_ estrada perto como_ tipo_ fazer mapa_ e
road-side roadside kindof lotsof alot moving move real_life irl reallife photo picture image movie film series show_ book song`).map((w) => w.replace(/_$/, '')));
  // Ordinary words close to ours: a typo rule must not turn them into something ("power" is no tower).
  const COMMON = new Set(words(`power powers late later like liked lake_ hose hours hour race races rice rise rises risk ring rings king_ sing song long along among wing wings thing things think thank tank bank banks bark dark_ park_ part party_ port_ post most mist moist mouse house_ horse_ nurse course coarse court count county country counter
mount mouth month mother other brother bother better letter litter later water_ wafer winner dinner inner winter_ writer hunter_ thunder under wonder ponder powder border order older holder folder shoulder boulder_ builder bigger digger trigger finger ginger singer
beard beer been bean beam bead bend bent best beast_ feast least last cast_ castle_ cattle_ battle bottle little middle_ riddle saddle paddle puddle_ candle handle bundle bungle jungle_ single_ tingle angle ankle uncle eagle
boat_ boot boost coast_ toast roast boast coat goat_ goal coal bowl foul soul soup group ground_ round sound pound found wound mound around_ hound bridge_ bride bright_ brick brisk brush bring brown_ crown drown frown crowd cloud_ clown
fast faster feast fist fish_ dish wish wash cash crash trash track_ trick truck_ stuck stock stack stick sticky stone_ store_ story storm_ score scare scale scary_ share shape shade shadow shake shame shine shiny ship_ shop_ shot shoe shore_ short shirt shift swift
tree_ three_ free freeze breeze green_ greed greet great_ treat threat thread bread break brake drake_ dream cream_ scream stream_ steam_ stem step steep_ steel steer sheep_ sleep sleepy slope_ slow slowly low_ show snow_ grow blow glow_ flow flower_ flour floor_ flood blood blend black_ block blocks blank plank plane_ planet_ plant_ plate plastic
hill_ hall hell_ hull bull ball balls bell belt tall_ tail tale table cable_ stable_ able apple maple_ marble_ marker market_ basket bucket ticket pocket rocket_ socket
wall_ walk wait want_ wand sand_ hand hands land lands band bands brand grand_ stand_ start_ smart heart hard card yard guard board bored cord ford food foot good_ wood_ mood hood hook book look_ lock rock_ sock clock_ cook cooked cooler cool_
love_ live lively line lines lime time times tire tired wire fire firs fires fine mine_ mind wind windy window windows wine pine_ pink_ pin pit pitch pick pack page paper pipe_ ripe wipe swipe
fall_ fell feel_ fill film_ file field_ feld fold gold_ cold_ bold told hold sold old_ mold bolt colt salt silk milk mild wild_ will well_ wells_ welcome
road_ rode rope roof_ room rooms broom zoom root route router smooth_ tooth truth youth south north forth worth_ earth hearth death dead deaf leaf_ lead leader reader ready real_ red_ bed led lid lad lab
cart_ car_ care cars_ cave_ cove cover covers clover cost costs lost_ list lift left_ loft soft_ sift gift_ give gives given gave game_ gate gates garage gas
color_ colour_ column common comment commit company compare complete complex corner_ correct curve_ curvy cut cuts cute_ cube
detail details detailed_ dirt_ dirty_ draw drawing drift drifting drifts drive_ driver driver's drop drops dry_ dust dusty dune_
easy eat edge edges eight_ else empty_ end_ engine enjoy enough enter even event ever every_ exact exactly exit expert express extreme extra_ eye eyes
face faces fact fair fake family famous fan far_ fat favor fear feature feed few_ fight final finally find finish_ first_ fit five_ fix fly flying follow force form forward four_ fresh friend friendly friends front_ fruit full_ fun_ funny_ fuzzy
girl glass gloss go_ grass_ gravel_ gray_ grid grip guess guide gun guy half_ happen happy_ hate_ head health hear heat heavy height help her here_ hero hers hide high_ highway him his hit hole holes holy hope hot_ huge_ human hurt
idea image_ inch indoor info iron item items jeep job join joke jump_ jumpy keep_ key kick kid kids kill kiss kit knee knife knock know known lamb_ lane_ large_ laser laugh launch law layer lazy learn leave leaves_ leg less_ lesson level_ life limit lion_ lip
loud luck lunch lung machine main make_ maker many_ march mark mask mass master match material math matter max mean meat medium meet mega_ melt member memory menu mess metal method mile min miss mix mixed mode_ model modern_ moment money more_ morning motor move_ movie_
music must my_ nail name names narrow_ neat neck need_ nerd nest net network never_ next_ nice_ nine_ noise none_ normal nose note number nut object objects ocean_ odd_ office_ often_ oil open_ option outdoor outer oval oven over_ own_ pain paint painted pair_ pass path paths pattern pay peace people_ pepper person_
piece pieces pig_ pillar pillars pilot pizza plan play plot plus_ point poison pole police pool poor pop popular pot press price prince_ print private prize problem process product project proper proud public pull pump punch pure push quality quick quiet_ radio rail_ raise ramp range rare rate raw reach rear reason record rest result ride right_ river_ rubber rug rule rush
sad safe sail_ sale sauce save scene_ school_ science screen_ sea_ seat second_ secret seed self sell send serious serve seven_ sewer sharp sheet shell shock side_ sign_ silent silver_ similar_ sister six_ size skate skill skin skip sky smell smile smoke snap social solid solo some_ soon sort_ space_ spare spark speed spell spend spike spin spirit sport sports spot spray square
squad stage stain stair stairs star_ state stay steak stop straight strange straw street_ stress stretch strike string strip strong stuff_ stunt style_ sub such_ sugar suit summer_ sun sunny_ super_ sure surf surface surprise_ sweet switch swim system tap target task taste taxi_ team tear tech teen tell ten_ tennis term test text texture then_ they_ thin throw thumb tight tile tilt tiny_ tip title toe tone tool top_ total touch
tough tour toy_ trade traffic_ trail trap travel tree_ trip triple tube turbo turn_ twin twist twisty two_ type_ ugly unit up_ urban_ use_ useful valley_ value van_ vast_ video vine_ visit voice void volume vote wagon_ warm_ waste watch wave waves wax way_ weak wear weather_ web week weird_ west wet_ wheel wheels where_ white_ wide_ width wife win wing_ wise witch_ word work worked works world_ worm worse wrap write wrong year yellow_ young zero_ zip zone_ zoom_ chain chair change charge chart cheap cheese chest chicken_ child choice choose_ church_ class clean_ clear climb close_ cloth clothes cotton cousin
rome_ roman_ rust_ russian_ pony_ parrot_ patch bamboo_ boredom frame fence_ dance france_ prance chance glance trance since_ spain_ stain brain train_ drain grain chain_ gain rain_ main_ pain_ chili china_ chin spinach peach beach_ reach_ teach each_ coach cherry_ berry ferry_ merry sorry carry curry hurry
desk dusk_ disk tent_ tend send_ rent vent lent gent mint hint lint pint print_ sprint spring_ spinning winding grinding bending landing sending ending_ breaking braking baking making taking walking_ talking working parking barking`).map((w) => w.replace(/_$/, '')).filter((w) => w.length > 3));

  // Which words tell a language; a few of ours are only read in one ("see" is a lake in German only).
  const SPEAKS = {
    es: words('un una el los las con sin y muy muchos muchas quiero ciudad montanas del al bosque playa por para como desierto pueblo nieve lago castillo casas edificios'),
    fr: words('le les des une avec sans et dans du aux je veux tres beaucoup foret ville montagne neige chateau maison arbres plage et au'),
    de: words('der die das den mit ohne und ein eine einem einer kleinen vielen viele wald stadt berge schnee durch im am ich dichten burg hauser strand'),
    pt: words('um uma com sem e muito muitas muitos os cidade praia neve floresta casas do da na montanhas castelo arvores ladeiras eu quero no'),
    en: words('the a and with of is no lots big some near at in on trees my make like want'),
  };
  const ONLY = {
    es: { rio: 'river', mar: 'sea', sol: '', sur: '', sin: 'without', con: 'with', y: 'and', o: 'or', pero: 'but', luego: '@then', despues: '@then', solo: 'only', casi: '', mas: 'more', montana: 'mountain' },
    fr: { mer: 'sea', pin: 'pine', pins: 'pines', avec: 'with', et: 'and', ou: 'or', mais: 'but', puis: '@then', ensuite: '@then', or: 'gold', rose: 'pink', plus: 'more', moins: 'less', seulement: 'only', ville: 'city', village: 'village', tour: 'tower', pas: 'no', colore: 'colourful', colorees: 'colourful', port: 'harbour', cote: 'coast', nuit: 'night', desert: 'desert', champ: 'field' },
    de: { see: 'lake', meer: 'sea', mit: 'with', und: 'and', oder: 'or', aber: 'but', bergen: 'mountains', erst: 'first', zuerst: 'first', dann: '@then', danach: '@then', nur: 'only', rot: 'red', hell: 'bright', tal: 'valley', die: '', am: '', bar: '', fern: '', stein: 'rock', nacht: 'night', dom: 'cathedral', insel: 'island', bunt: 'colourful', bunten: 'colourful', bunte: 'colourful', alte: 'old', alten: 'old' },
    pt: { rio: 'river', mar: 'sea', com: 'with', e: 'and', ou: 'or', mas: 'but', depois: '@then', no: '', na: '', so: 'only', mais: 'more', menos: 'less', neon: 'neon', casas: 'houses' },
  };

  const TONGUES = new Set([...Object.values(SPEAKS).flat(), ...Object.values(ONLY).flatMap((o) => Object.keys(o))]);

  // ==== the lists, made ready =========================================================================================
  const say = (s) => s.replace(/_/g, ' '),
    lex = new Map(), // word or words -> what it means
    COLOUR = {},
    colourName = { 1: 'grey', 2: 'white', 3: 'beige', 32: 'black', 33: 'red', 34: 'orange', 35: 'yellow', 36: 'green', 37: 'teal', 38: 'blue', 39: 'purple', 40: 'brown' };
  let longest = 1;
  const learn = (list, means, sep) => {
    for (const w0 of list.split(sep)) {
      const w = say(w0.trim()).replace(/\*$/, '').replace(/-/g, ' ');
      if (!w || lex.has(w)) continue;
      lex.set(w, means);
      longest = Math.max(longest, w.split(' ').length);
    }
  };
  for (const k in COLOURS) (COLOUR[k] = COLOURS[k][0]), learn(COLOURS[k][1], { t: 'colour', k, c: COLOURS[k][0] }, ' ');
  lex.delete('rot'); // English too; read in German only
  const tint = (v) => (v in COLOUR ? COLOUR[v] : +v);

  const PLACES = {};
  const FIELD = { t: 'theme', s: 'style', l: 'look', u: 'kind', d: 'land', w: 'water', g: 'ground', c: 'walls', r: 'roof', f: 'leaf', e: 'trees', p: 'plants', q: 'amount', a: 'accents', m: 'mood', x: 'ruin', k: 'is' };
  function must(token) {
    const m = /^([a-z]+)([!?~^@.*].*)?$/.exec(token);
    if (!m) throw Error('places: ' + token);
    const rest = m[2] ?? '',
      c = /\.([a-z]+)/.exec(rest)?.[1],
      many = /\*(\d+)/.exec(rest)?.[1];
    return { key: m[1], size: rest.includes('!') ? 1 : rest.includes('?') ? -1 : 0, colour: c ? COLOUR[c] : null, tint: c ?? null, n: many ? +many : null, where: /@back/.test(rest) ? 'back' : null, soft: rest.includes('~'), hint: rest.includes('^') };
  }
  function enter(lines, group) {
    for (const line of lines.trim().split('\n')) {
      const [id, names, up, rest, label] = line.split('|');
      const own = { id, group, label: label ?? id, must: [], avoid: [], up: up.trim().split(' ').filter(Boolean) };
      let to = null;
      for (const w of rest.trim().split(/\s+/)) {
        if (w == '+') to = own.must;
        else if (w == '-') to = own.avoid;
        else if (to == own.must) to.push(must(w));
        else if (to) to.push(w);
        else if (w) {
          const i = w.indexOf(':'),
            f = FIELD[w.slice(0, i)],
            v = w.slice(i + 1);
          own[f] = f == 'is' ? say(v) : f == 'walls' || f == 'accents' ? v.split(',').map(tint) : f == 'roof' || f == 'leaf' || f == 'ground' ? tint(v) : f == 'mood' || f == 'ruin' ? v == 'y' : v;
        }
      }
      own.own = own.must.length;
      // (Its land alone: what is left of a country when the player describes a land and no city of it.)
      if (group == 'named' && lines == COUNTRIES) PLACES[id + '*'] = { ...own, up: [], must: [], avoid: [], style: undefined, kind: undefined, is: undefined };
      PLACES[id] = own;
      if (group == 'thing') continue;
      learn(names, { t: 'place', k: id }, ',');
    }
  }
  for (const l of LANDMARKS.trim().split('\n')) {
    const [, k, place, names] = /^(\w*)>(\w+):(.*)$/.exec(l);
    for (const q of names.split(',')) learn(q, { t: 'place', k: place, land: { k, label: say(q).replace(/(^| )(?!(?:of|the|de|la) )\w/g, (c) => c.toUpperCase()) } }, ',');
  }
  // Named places first: a longer name always wins, and of one name the first that is entered.
  enter(CITIES, 'named'), enter(SPOTS, 'named'), enter(COUNTRIES, 'named'), enter(KINDS, 'kind'), enter(MOODS, 'mood'), enter(SEASONS, 'season');
  for (const id in PLACES) {
    const fill = (p) => {
      if (p.done) return p;
      p.done = true;
      p.family = new Set([p.id]);
      for (const u of p.up) {
        const q = fill(PLACES[u]);
        for (const f of q.family) p.family.add(f);
        for (const f of Object.values(FIELD)) if (p[f] === undefined && f != 'mood' && q[f] !== undefined) p[f] = q[f];
        for (const m of q.must) if (!p.avoid.includes(m.key) && !p.must.some((o) => o.key == m.key)) p.must.push(m);
        for (const a of q.avoid) if (!p.avoid.includes(a) && !p.must.some((o) => o.key == a)) p.avoid.push(a);
      }
      return p;
    };
    fill(PLACES[id]);
  }

  const INFO = {}, // key -> {label, how, part, near, nearSay, as, colour}
    able = new Set();
  for (const k in THINGS) {
    const [label, how, names] = THINGS[k],
      i = (INFO[k] = { key: k, label, how: how.split(/[:=]/)[0], near: null, nearSay: '' });
    const [, a, b] = how.split(':');
    if (how[0] == 'y') {
      const [, as] = how.split('=');
      if (as) (i.as = as.split(':')[0]), (i.colour = +as.split(':')[1] || null);
      able.add(k);
    } else if (i.how == 'part') (i.part = a), (i.near = b || null);
    else (i.near = a || null), (i.nearSay = b || '');
    learn(names, { t: 'thing', k }, ' ');
  }
  for (const k in INFO) if (INFO[k].near && !INFO[k].nearSay) INFO[k].nearSay = INFO[INFO[k].near].label;
  // What tm_autodeco_city.js makes of itself in every city, and what more in one. It takes no other orders: the rest is not possible there.
  const IN_CITY = words('city midrise shops street lamp bridge garden'),
    HIGH = 'skyscraper vehicles trees bushes plants ', // of the big modern ones
    IN_STYLE = {
      modern: HIGH, tokyo: HIGH + 'signs neon narrow lattice blossom torii pagoda train', newyork: HIGH + 'signs watertower statue train', paris: 'vehicles trees bushes lattice palehouses row dome', london: 'vehicles trees row clocktower ferris', vegas: HIGH + 'signs neon casino hotel palms pyramid ferris', miami: HIGH + 'signs hotel palms beach water boat ferris',
      hongkong: HIGH + 'signs neon narrow water boat ferris train', dubai: HIGH + 'needle palms hotel water boat', rio: 'vehicles trees palms colourhouses statue mountains hills beach water boat', venice: 'canal water boat row colourhouses tower dome', amsterdam: 'trees canal water boat row church',
    },
    // Which city is built for a style it has no own plan for; the ones not named here are old towns, which the land builds.
    BUILT_AS = { cyber: 'hongkong', monaco: 'miami', moscow: 'modern' };
  const cityFor = (style) => {
    const own = root.TM.autodecoCity?.STYLES;
    return !own || !style ? null : style in own ? style : BUILT_AS[style] in own ? BUILT_AS[style] : null;
  };
  // The place each plan is made for: another one that is built with it is told so.
  const HOME = { modern: 'city' },
    STYLED = { bruges: 'amsterdam', chicago: 'newyork', gotham: 'newyork', cyberpunk: 'hongkong' }; // near enough to be called what they are
  // city: the style that is built, or null for the land. On the land lamps and fences stand by houses only.
  const BY_HOMES = ['lamp', 'fence'];
  const can = (k, city = null, homes = true) => (city ? IN_CITY.includes(k) || (IN_STYLE[city] ?? '').split(' ').includes(k) : able.has(k) && (homes || !BY_HOMES.includes(k)));
  // What the old names stand for in the wish: the thing itself, what it is a kind of, or the nearest that is built.
  const stand = (k) => {
    for (let i = 0; i < 4 && k; i++) {
      const o = INFO[k];
      if (!o) return null;
      if (o.as) return o.as;
      if (can(k)) return k;
      k = o.near;
    }
    return null;
  };

  // Every single word in our names, and by first letter for the typo rule.
  const inNames = new Set(),
    byLetter = {};
  for (const w of lex.keys()) for (const q of w.split(' ')) inNames.add(q);
  for (const w of words('beginning middle background without instead distance mostly finish start then followed surrounded everything everywhere nothing halfway horizon')) inNames.add(w);
  for (const w of inNames) if (w.length > 3 && !(COMMON.has(w) && !lex.has(w))) (byLetter[w[0]] ??= []).push(w);

  // Changed, added, dropped and swapped letters from a to b, and whether one was changed into another.
  function typos(a, b, most) {
    if (Math.abs(a.length - b.length) > most) return 9;
    let p2 = null,
      p = Array.from({ length: b.length + 1 }, (_, i) => i);
    const vowel = /[aeiouy]/;
    for (let i = 1; i <= a.length; i++) {
      const c = [i];
      for (let j = 1; j <= b.length; j++) {
        const x = a[i - 1],
          y = b[j - 1];
        c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (x == y ? 0 : vowel.test(x) && vowel.test(y) ? 1 : 1.6));
        if (i > 1 && j > 1 && x == b[j - 2] && a[i - 2] == y) c[j] = Math.min(c[j], p2[j - 2] + 0.9);
      }
      (p2 = p), (p = c);
    }
    return p[b.length];
  }
  const ENDS = ['s', 'es', 'world', 'map', 'track', 'fall', 'storm', 'field', 'fields', 'zone', 'theme', 'covered', 'filled', 'top', 'tops', 'town', 'ville', 'y', 'ey', 'ly', 'ish', 'ous', 'like', 'esque', 'style', 'themed', 'type', 'land', 'lands', 'side', 'scape', 'ed', 'ier', 'er', 'x'],
    ENDS_DE = ['n', 'en', 'e', 'er', 'em', 'es'];
  function stem(w, lang) {
    if (lex.has(w)) return lex.get(w);
    if (w.endsWith('ies') && lex.has(w.slice(0, -3) + 'y')) return lex.get(w.slice(0, -3) + 'y');
    if (w.length > 3 && !PLAIN.has(w) && !COMMON.has(w))
      for (const e of lang == 'de' ? [...ENDS, ...ENDS_DE] : ENDS) {
        if (!w.endsWith(e)) continue;
        const s = w.slice(0, -e.length);
        if (w.length < 5 && e != 's') continue;
        if (s.length > 2 && lex.has(s) && (lex.get(s).t != 'colour' || e == 'ish' || e == 'y')) return lex.get(s);
      }
    return null;
  }
  // -> {m: meaning, fixed: what it was taken for}
  function lookUp(w, lang) {
    const m = stem(w, lang);
    if (m) return { m };
    if (w.length < 4 || PLAIN.has(w) || COMMON.has(w)) return null;
    // Two of our words written as one.
    for (let i = 3; i <= w.length - 3; i++) {
      const a = lex.get(w.slice(0, i)),
        b = lex.get(w.slice(i)) ?? stem(w.slice(i), lang);
      if (a && b && w.length > 6 && (a.t == 'thing' ? b.t == 'thing' : a.t == 'place' && !a.land && ['season', 'kind'].includes(PLACES[a.k].group) && (b.t == 'thing' || (b.t == 'place' && PLACES[b.k].group == 'kind' && b.k != a.k)) && (i > 3 || a.k == 'winter')) && !/^(field|port|land|hill|town|stone|wood|home|well|keep|park|house|lane|star|row|car|deer|camp|plain|cart|vale)$/.test(w.slice(i)) && !/^(rex|row|car|cat|dog|pig|bat|owl|fox|art|bar)$/.test(w.slice(0, i))) return { m: b, also: a };
    }
    return null;
  }
  // Ordinary English words that are only a letter or two from one of ours ("turns" is not Turin): a table of bits, five for
  // each word, made from a dictionary by scratch/places/guard.js. Run that again when many names are added.
  const GUARD = /*GUARD*/'yBKPBgD3U0IMTYNHTCSogRpMxiBApOHkZhDGBSAZ0QocgRIMXAQcNCQljFEQAgAkTRQSgkUGKhIEkhqAggZxZQlQDaaxKvKAQIIFYHSogBFFoxgQA2AVoFwYEKIMQwcUHCcbrtG6AJCEZIGCIV0aQQ2gxQpBIecoysYgOgUtApNEEDGIYFEAAdwRpzg8TSwrBQAMrEcJixKGgFyOAh2A3F4XYXaABSAA0NFBUgvbf1EpdAYI58NEdCggPsFJFskSIMEASuS7KhQhBAQADIwYrLeMgFEDLqwiTAEIh8RHgGQrjDDqBhfUrIjyRrARiGIwK5JQQ4TCtCIKwCDQRUDQIK8gCMExGfgCSaKScaUGMAGUEwiIgAwGLYRDgEADgo8hhFH1QgTYUGZAwCEWRBgvCkOMawm4DaS1ASjYCJQVYA5JhJI+QPwAiDDk88omZABQhKEgJoQCgMyEuFMmM1IBu1QsCnIheABKDFSUpAyAIIiYYQlfCXLwQMtxFQlLACYAhEwQBiPzJIKaYcHFhhgxOWUpwAQEYSK5UBZsgwNthZHAJIRWQjoiPA5kGAgYfSJwlbCMDLAgEYrQGlQEfQFnBdCAB7SpGgBSxoBI0nCICQLuDCAADABEIAUzYKijAKAQAUgSSEBOAAVZJIXJ6ZiaRZaFHl4VYCAgQkoSzkKjJMkgCBgQMIyqQAAwFvBg0kCYFuiw7GAAxCRYWgJ41SwDBsyuRIq84aQxTgcSACQQlAwwYNMSy2oAYTgHKTRgpC0SyViCEQeIjiISIQgbGBAAaLAJE4QAsTAAIUMDMQACAkHgIAAgFWj2AsRUw8OiBJMqBLFFdaCiBOJjQKcQg0RFOXY9OBCBQqAoCgDB6wAQMW0YULKCLtZCInikADAgAISoyWRKchdK6BgqC4UYVwiN7w5RUwaEBAQ/AAAmIpwwjgAYCYZVSygwIBZAh6hjyJh9EgfpATQhRR2GZ4vYfBFpDVwACEHkQCFHGYUdaFvIlAr+DgIEgRdg0wODMSAolSCmwViyZGqCmAJoAEuGSIoBShABAXhjAoAYwhE8goNFqjJAAwhHZWLECwYoGRmsLwBAEjSeCTlGAuhtFIaS41C9ICGIKEMFAVSAA+QAHcikKUCuotCurhHoO1igRYlTwE3VNqCJAJBSkIrwA1OABoggQUNzhUdz5FF7LSx4Anl8ADIMDAL4QiQsaORxkyCEIShhQFNEFSyhBAkjOwCIgABBZXiIKanIPqgUMx0EAIJoGTBGAgDIDUSHi4hNBQKiMAQAQJIxZmhRQPzTFwwaY4B7oqkzQWJGCEkLYYKrTScwQFxQQEAyIMUEHEZfgCLRYynCQeBgAIWy0ANG7YByJiODfPIBBETIhCAOIsAUHFBEQ5IS4OLyIMYuTFgQI+cEMwGgaWwpAAgBdq3QHhADiKsBSMkn8JgaGYoheJMRAIQCIGGHBKABKoUCGcFwXyPYYAhBKsEI6xIENIlCAAKimwhKgkSVGECQxa1GggXkghoKAFOgPYwMpiy0EFAXALP5RxulipABTYIhXNEAzUFHpGgQs1eeoI0QIhBCMsRmCaJoWgARNBUAAkQRbgjdmjwCADwEYSIChiKGALkANADnKBEIgNBwDGhLFBBBSBGKwwGCEDwQ55zpiJBBCgDDFGViAgdEkUWIdY4MAIGFYCqAIJ0qBKHHYpwGCJiOSgQFAO9tTKHwQ7KSoUKODgxRoQKICAg0PmKgpAAT4K32sgArHqZ1ijEEJEQNGQApI4gJAVpQYEMzUfAQiKiJiLIJBiAEIHkUASCIKEwhaKbQABAsFCkkQYKAgX4xBd4lJgK2kAgp0mQhr4KlAEX28WChYYCLzgNTHIeQBp+m4hMBgIgoARkKCJZwwqHoKUG0iQIhH1eAjqN8QEQIg5BVE0jgJhmnQxAAEQJmIALmhCyCMiCaImAIWCfpMEgAAAeIABLiB4VQAlAISBQMqIZgPghkJEnyIEdAxsIQCRyIc6mkiARQJXkPoWIIQYk4EASBNIPSGFRAsBCPCmgRgR2EKxSzhgIIckCAoJBHRCwAUwJQOBoSMi46l+QGAUYFJ2cJUhFBV6ZEoEKRwoBGYIMQRKpqGOdpiekYbARcCHOg1AAyMdkHGlAI4MQyJFOcAYAhTTRdwZZRaGgRhFkJG4AgbgC8akbpKcjgJceU0gEc0DxkKOim40MZyAsaAACLCFyYI2cCkDDwmX8EKLgiAQQKSOrhbLsJovoIwIErQLNFxQAVIrjBScYY0ggWOpiFgoACuSwAAuILOCkUAgK4LAF0ArCJyrLNhWgBCWbARiVqAE1E71AvFg4IpBbFJE0JYkGvFSQQoiRYmhGRIC4HAhbMUhj5BFhCCYUOKpRkASCBiCQKzlcGTBu4BIF0xSogVQGHKmSZHYwBaUGihpGkwAAUAGvAgTHIidNAsUx4hCQAMx7AmCgx8y5hFQKSAvBlPHkgoASAeI6AEDwgmAQFghQgGKCyrNxmhEz0DADfnBbKgQATWpNfACAJD5mXTKAQCEhBQTAKIIZSiEC14giqhxhmxGSAHR3ZTORpEBRYj5VUQDsmc2gkgLOiTiwGQEoBAZItJ0IBw6gw0YqIaTAgiOAiErAwfW4IzABCkdT8DBBYDBQBUSGZXKAu2hi4ggwylhISBAkQ4NH0qYlWSgAYi5YwIIKUFSEiKGGicGGCEHsAKJEChgpgC7sPlBALVco/aAZLpgoABPEEHENWYIgUgNAZHD4Nk0QKiKAMIKtdQC6a2GohGRwhwBPGwFgGRyQZh8cMpG/TRyUDVACoICTIKGBsISsg6IQqnA6cNBUjZolUoBEwLQlEDBmKUEoWIQCljMIgKIggdImKoqgAAUCI0WhLAIIiKQwEKCCESCYBwFJ5FUgZWQkgEgwQlClGRiYCICBhPumQtsPDQ1EmgMLIQIQUYgIv0AMVMxWygIjssADIF6wYZBSkGc3JMSfRmCCYAEcQwAQxCKAlFBAVQBlNBJYxQAXtGhhLbJBqwzFQEEoQJa2gRDMI5ASCMACuBMAxYiAgg0fRwwmyBQGCBVDDBjDEYYoQDBxQ7ebCUBhLoAULQpUBkAhMABYqwcqBxNSjBhEKslBYFAsK4BqgjwUlosxhQug0iGshc4wKgkVUGQSGbFkeUFxqEAB3fnACWSQQgQZCsGyBeAAi/ABEIYyjQSSBBpIQAgsIEWLPOPeIcwIYDUyI7FUETgw0AaMrgYDADBQUWgZiEoKAURAdH4LVMylRAChiiilYMwgAFBRNEYCpIEFhJHFuKCM2qCDiDCyJNeWCEApHB5lnA464AgoBaKESBFFiCIWxIETGUWKFaeAEYQAAAxG+AGAIiSBEx6hmIYoFhYMcgAQAmKlwiRBEgWgYKQJggsEF5MAQxtlhVCgsx4BrTEoorOoDAA6eEsBoDigtAgIwESACIgPzEAJYoxB5oANKEweACUIyaQFoUp451QxxgCKIgFRzy8dS8xEkEAsmBvSQcBZ0EhOSYc7BsECKG4Q4ZGEUaSAhmZQVKBRRDJAZTQDCBpAcZIKIFYd4KqNYRHNd8QkI8iY6EEJmBNtCCgiIFlgF2mgmRagUnejeIRJSANSuBBKKNSVWCEQagaZoA3gDYjhAEIAeKwa5GAIIAKAgDQdDBFbu6KgLg0oso0DmgczsAp7UoQJQgrQhgGOFyg0HAtrAggmp+FHBk1EgAJr4BUKQQBIQIwSGJAoGYdAkQ+ZyKCGAAsgyikRplgEAUkVYiMJWqCJ7QRgISSFM4ERQ4FEEKh5xwKFA3xrgIgBCnykUIIdCEUIhECAhIbAoXHkhFYOcuAgSTAACwCiUCYASgRiWk1EVYBkpQUBuczyMAIEaBDj5KBDooKmACAAUZEDBwpFYMUBIlRoFREAybAAUxN0kOEQEgLSQ0ekU+QorUQSGYxGFQZpQsqBDFxKisQNk1MYIoBWblEEQJCwLKGBLQ4cKadWQmQRI9QRoCUHpBAYQoAzBYbTwMmcABMKSISAIYQ+GQCwI0AwAEBlCSjFSRkAmhaeguIuOmBKiqCpq7RlAUJIBIMAQntAgDAYBIAyBIwnoZ3TAcKJGopzoFWCIcCIhsJwRQpEorblRUQJAOYXRGAaISQJogHBDTIYByHxEoE1AhYKrHZYIQ8xrIRgwgDlafTBgBcy8CKksqSkIrKOKKCYggYgYxaQRAgEOJ2QyeQFNHugiBQIDQgINOjUEFpIWYhqhc4Qy0aBg+vIhA2CEhWDKQADUEsAnFAZhAZnYiRQkdKJ/KpcIDDpIKMHpEEMjkLACVsF4YCD/hBIOBCAthgDKkAFRM5AjRERmpWeRAmBXkuA2Q2uAS6QKEEBSQiAUQKcCmUwZ5kkLE+SBcQ4AjQlBdNa6IBU1SxS1KoAYUmEGoHNARBoUwUBvHAChDA6itkwACYKBkCAAangMDjNyCYRdQFTGoIFFFRQC6EdDUwj9MGAAOHEAQAAQYUYBQDkCFAB9pX0TYypICg8mCCCBICEqABZnLYMaAFC8BZkggaMej0JEiEh4NBNUGBp7RMlKYglQXqY4eY+sUA2SAwwBIHGx1R2SuLYWRaQEdw0YQYmD8SANM4JASPQVGnABVRtYgKOFcKCUEA8A8pEE+yDBI5ECvJjwskbiSqQtQEBUmkIZg8yJwRF02AgVfCWKRRFDFsSCAQaImQxSFH80mQSBggQAVZDB0YRCAZASAYY8QoHSAA6BkEADSNUBgBokKD8GdQZsJSMAEm9oSCEhPAASHeJ0lYgIEYBCFSZKAlYaAmDwQboYCwfLQHcQYIRBI18ECsGFmbgSxAQAANQKpgnCCSBg0GEGhUYky8h1TEKUhpOoOYg7hyRMhAhBhBjAgQEIiULGgkEpDsCSATIJ4kTKtJWAMTqBmVolAbrIZKORBxvIDAhDCKTBhIBxPWBmBggCGBDBAJbAPBgEgiQEcBYXQmAMAiobDgg4UBgFg5QMQFak0CaA0AAWLBGXAkEK0YgpI4aCZUmIAEAwgCZQBClKEWUYZAvNwwDMmMoPEtrcAaEClBGUgW2AwIhBZguE6mZkOqAG2EFPpEyqSnsBEUrZpCCjVIoKD0AozJPMIABh4wkBrmWEDxiIJCJzODkUgNiYYzhFu2iBIaCqiQMMwEZDIKEwmYQgQiUWIFoNqCpgTBAsvlggVEFU4F0GgCC5SjGUQXCShCAe0gUoKGJGCEFdKA4jR0SA4gCAgCCCWxaAuQpAcRbG6kGAGQCBMcVKA0BrJ2VGugAUA3CFBBAQUoAIQDegUUqoS5w5kLaQkNpYmTEMGwPkIB9EahkOkZvJWFSkYEkYGIFSkGCEmtEBBDiQc4gM2BkRtgxlUwHHozOBYk49uH1pVKF2+nA8VCAKCBAlgAhkIamRUBgGA5wqlCAAUOgBhGQodwKAQAFGgMQiQEACJwoEUrPI9kFAWIQAkYkI4PegBY/MAMECuAcgNCYRGBBw4hYKIiCOQhksRKiwBJUcRCBDrXQUWLIIdFkRChCW1CAC6jIxtmQBiQVEmLo+kUmgLDMQpRMDAUQoQswOySawIGqHgBEsUGUEAxgkGCCuaAoicGGFBgOBJRF7gQE4AYHoAQkCEDhMkUKkJgQzHJTjYUQkBgkIEJhYug0RGI0A1WRViAMkAgSWIFNBpu5kAikREGAAUEKiQCKKiaFPC6GrgBxwCpiuJtBhcSHHpShACIr4jQJuaIgyAQisZIGMkEBMIChIiJgeJ5LMkyBgIMAjfplkiEBYolHlDwogA0uyViVFRTXu5Ap2CspNgBoBBEZB+CkYCCCQXGWPwcRCiKYI2zoA6WICCpME6AJWtEQAIQVQICmQsQGABuGgWh9gBRFDgQII2OodVRLBARIEHSOIKhsDgQEYFZAQAlkywW0kDg3DoDESBMwTGDhaIhXneSgQOXyoGN0KmAGggAoFgMAQwwCRQwIIKAATZ0WymjXqpIsaFDATvIGSI0UABQ5diVuAFgcQBiC2e44CZOCxUhRLEAQEt07GsQEkijkU0DIiQIHViki7ygYgNIpKSAUBoAgawQUEXBnMAKvyWTgwQICgiCaAEGskwdSZMCEWVCEQm4Fe34UnCwnMhgLFtAnhkbGgoEqWM0BxpGcJ0iqACslAjg8O3hoGBODklA0xEoQlboiUBgAiLVCdRdiBCRoFweIS1OaGQCvlBCYfhKB31jnKUBAldKSojSXEYAERJCqpMoNcC00wCDYWHCEWEkcTBRL6WJjFA1JBld03DJoIg4kkP8yAEnEUAJIDFCDAcGQIyiIAWVeQIE6MBQi4QCoZiBJGQEEcIogMkhKAmwdE7ACggKwgLoQwYjYMqgUBLaxQBlEFAgSFJAlFCzoAkAoRAIYFHJAPtAMYgIaLwaMDwBUoATCgImElYWHhYgAgRA4iJAkRYwmMTohAtAGJQKAyDoMIADKDWAsSAWIEh1AQKQpWgOxmBQDBAUSQkKQAAABwgFsAmgBmQTJsDCDwAQmKPpDEScF3LhQaGgMGCyChM0DMAiGDvQg7kAVISEFgQCiENAAAkgDVzGDZRQtEgBCLqoQURsNIbAS4VIAjD4CzYVR1DtAIAHFIA+M4LDkACEhBsYAiSAMj1kK1TFw/wkhIFgPZgFBzBTAChgDA6G6BF1QH1O+VglzYRFAmAFNQVUJRC4SMCUgyFggh+itzFgA3JUoQQIJwYE3dmCE9kEYB6eoIQEISCYIqhDGB1hAgzSRZhsoJvZBDZAhKSaoQpCk3BAZAoAogYChYdBioTBOIgUps7gF3a0wRKgUgwNYwoBiqICViyVgMAAhDhAhVUsoyGGG0MJQwBKILUeSASZCKLAGFAQk6hQcZI2GkQAdIBIKBohBiYyRKsjHaJGJSjmTgAb8oYAIEaARQkAJEgCAACFM5AIIYLEQFOlcHyRhMAtyD0SEsmcUUHBGiRzVSIRcFnQG2zkRESpSjyCCq3I4EH3gHxsiIBXDS5YGoOeAuFgFvKEMRgqQlhppVsrSDUF0XkCF3spcVBGAkuwBEEiiSUIsyCBwQIHSqUruWWWAQIAQ6gpViUhGSQOrUBONRKGPQwQLUAAfogAtAanOFAlqBs+LoiS5Sbx0jQ0QCdREqYgCIxtISKlpMIgJkogxDgtJmLGCRhBECQCAkLbSYZEEMjCAoDA4V1PYhC5BHhAnFAdPBAcCLVAlOQE8YLqoEEHAAXpk5EnktAUoVmACA5gSClAKokDRQgAcEGRNCnBAcKDR+jcAQQDoAKQgIDBlASlrlRSwMCDLABCAZkBD6PxACSFDx40SwtiiY+VApeYBIbQSkyVlIQ0UCRBgZBjOuEiBQBCSCmAwKicHXDMoGlBEbCQcaSixRpghMYEcAmMUjQIsFFEqKqIFglQiAlfEwQUCR0gghB0gSYFgIsUwkYQgAEnFMRIwCCGag5WIIlwCOKFhztREhRAKAkd1yYcEljLrRDAgNFDIaejNIsiiiFC5AFFgwCkAcIWXKAgACBARkIBiSIEBADFmAhktRKAq9QxxQygIMFmYAS+uwWjypUKEHTWhgIdKFkBJFgBhiQULawVJDhBkTBYpQELKFACd7EJD0AKFG0qRSCjHATCPcRAJcJAAoUCBRmBIqBaJwnErnUROxhEDcG4uJhQgEEAABALQTEyV6GUgFGGLCwECUFbENIfAFgv4FBg46WGZABLtU8QVQCJbIIkPoYAgkTwJJWVQoogBAGVTjRY1WXxSrgDMGEAIfVSWyyhqFI2YM+DYuIBgS1QAAm9KJIBQMNALCAAocgQgpwBklAhBLoDJgGiSIFwIAHLkBAFCyVWWJheiNAEPpFdkAA7Y1IgJTkg8qgZyVhJ0lORdi+aBgqUMKZjJAJDhEF4AEIwoIqoxUBQBVIwNA3pDj1NaCE4EUZURQaCwWgwxB7EiGARUVyiMSiSgjBAC2XowAFoQxbWY2JQBACgOIEjgRGz04zQlQhwIOsJAAEagEm3LAEQoL2DqYSRCSRQOUAFqUkI1IgIIRVm9aSxuEEwwI4bpAIQKwEg9ZYsa8AT8GYfUt9ETkOMkitMTkCBESG1AQYSJoEMEdIyDLvFYWIBYRyYOAGCoSEIYi8aEMARYCgAA0BNIBDgSKUCQIAiQIl+I4ZII6SQIoEkaxhjY/3gCZZkJKZQLIdoLwI8aCdQwgeQkDKxGswGHACjZCEI2Q4AJRjBCqYBbjCTPdSkhEkyIASkwwQjTPEAgSqJkA9gtca4QkscCkBAgAliBteA6FRi4MA0SEMcVUBlKQIVakqAGUYR3l6wbkyQIkGMJigSFgxQCLMCBALQ7ZhiSUkj5BnGBIqKBUkIQamRqCACCwIETDFi0YgAAiAc0ThcSoLlKQAAMgCGQ20TSzASNqJqD4PAMyQRA0gHTC9sQFcGMCIIVGwAgoAiCF1IsIbIBFGTuMiR8zgGhAPAFI6BM='/*END*/,
    bits = GUARD ? Uint8Array.from(atob(GUARD), (c) => c.charCodeAt(0)) : new Uint8Array(0);
  function* marks(w, size) {
    let a = 2166136261,
      b = 5381;
    for (let i = 0; i < w.length; i++) (a = Math.imul(a ^ w.charCodeAt(i), 16777619) >>> 0), (b = (Math.imul(b, 33) + w.charCodeAt(i)) >>> 0);
    for (let i = 0; i < 5; i++) yield ((a + Math.imul(i, b | 1)) >>> 0) % size;
  }
  const ordinary = (w) => bits.length > 0 && [...marks(w, bits.length * 8)].every((i) => bits[i >> 3] & (1 << (i & 7)));
  // Names of more words, run together: "newyork".
  const joined = new Map([...lex.keys()].filter((w) => w.includes(' ') && w.length > 7).map((w) => [w.replace(/ /g, ''), w]));
  const known = (w) => PLAIN.has(w) || COMMON.has(w) || MANY.has(w) || BIG.has(w) || FEW.has(w) || SMALL.has(w) || NOT.has(w) || Object.hasOwn(NUMBERS, w) || TONGUES.has(w) || !!lookUp(w, 'de');
  // How a word sounds, written one way for all ("nite" and "night", "kastle" and "castle", "snoe" and "snow").
  const sound = (w) =>
    w.replace(/^kn/, 'n').replace(/^wr/, 'r').replace(/ph/g, 'f').replace(/igh|eigh/g, 'I').replace(/([aeiou])gh/g, '$1').replace(/tch/g, 'C').replace(/ch/g, 'C').replace(/sh/g, 'S').replace(/ck|q/g, 'k').replace(/c(?=[eiy])/g, 's').replace(/c/g, 'k').replace(/x/g, 'ks').replace(/z/g, 's')
      .replace(/([^aeiou])\1/g, '$1').replace(/i([^aeiou])e(s?)$/, 'I$1$2').replace(/y$/, 'i').replace(/(?:ou|ow)(?=n)/g, 'W').replace(/(?:oa|oe|ow)(?=s?$|[^aeiou])/g, 'O').replace(/o([^aeiou])e(s?)$/, 'O$1$2').replace(/ea|ee|ie/g, 'E').replace(/oo|ew|ue/g, 'U').replace(/a([^aeiou])e(s?)$/, 'A$1$2').replace(/ai|ay|ei|ey/g, 'A').replace(/([^aeiou])le(s?)$/, '$1l$2').replace(/([^aeiouAEIOUW])e(s?)$/, '$1$2');
  const bySound = new Map();
  for (const w of [...inNames, ...MANY, ...BIG, ...SMALL, 'without', 'please']) {
    if (w.length < 4 || TONGUES.has(w) || (COMMON.has(w) && !lex.has(w))) continue;
    for (const q of w.endsWith('s') ? [w] : [w, w + 's']) if (!(bySound.get(sound(q))?.length <= w.length)) bySound.set(sound(q), w);
  }
  // Of three letters only what is a letter short of ours ("hil", "sno") and no word itself.
  const THREE = new Set(words('but bot bin bat bad bet bit bun can con cot cut den did din don dot fat fin fit fog for fur gat get god got gun had hat her him hop hot hut jet jot kin kit lap led let lid lit log lot mad man mat men met mob mod mop mud nan net new nod not nut old one out pan pat pen pet pin pit pot pun put ran rat red rid rim rob rod rot run rut sat sen set she sin sit six son sow sun tan ten the tie tin tip toe ton top tow tub two van vet war was wax way web wet who why win wit won yes yet you zip coo woo cap cop cup hip kip lip map nap pip rap sip tap zap ban bar bed beg big bog bug bus cab car cow cry day dig dog dry ear eat egg end eye fan far few fig fly fox fun gap gas hay hen ice ink ivy job key kid lab law lay leg low max mix nor now off oil our own owl pay pie pig ray raw say sea see shy sir sky spy try use via war')),
    threeOf = (w) => (w.length == 3 && !THREE.has(w) && !ordinary(w) && bySound.get(sound(w))?.length == 4 ? bySound.get(sound(w)) : null);
  // The word of ours that was meant, or null when that is not clear.
  const once = new Map();
  function nearest(w) {
    const s = w.replace(/z$/, 's');
    if (s != w && lookUp(s, 'en')) return s;
    if (!once.has(w)) once.set(w, ordinary(w) ? null : bySound.get(sound(w)) ?? guess(w.replace(/z$/, 's')));
    return once.get(w);
  }
  function guess(w) {
    let best = null,
      least = w.length < 5 ? 0.95 : w.length > 8 ? 2.3 : w.length > 6 ? 1.95 : 1.05,
      tie = false;
    for (const k of byLetter[w[0]] ?? []) {
      if (Math.abs(k.length - w.length) > 2 || (w.length < 5 && k.length != 4)) continue;
      const d = Math.min(typos(w, k, 2), w.length > 4 && w.endsWith('s') ? typos(w.slice(0, -1), k, 2) : 9);
      if (d < least - 0.01) (least = d), (best = k), (tie = false);
      else if (best && Math.abs(d - least) < 0.01 && (lex.get(k)?.k ?? k) != (lex.get(best)?.k ?? best)) {
        // (Of a thing and a place the thing: "ilands" are islands, not Ireland.)
        const a = lex.get(k)?.t == 'thing',
          b = lex.get(best)?.t == 'thing';
        if (a == b) tie = true;
        else if (a) (best = k), (tie = false);
      }
    }
    return tie ? null : best;
  }

  const uniq = (l) => [...new Set(l)];
  // The names of holidays of several words, or one that is often written wrong: "new yeer" is no other word of ours, but beside "new"
  // it is clear. A word that means something itself is left alone.
  const NAMES = ['lunar new year', 'chinese new year', 'new years eve', 'new year', 'new years', 'christmas eve', 'santa claus', 'christmas', 'halloween', 'thanksgiving', 'hanukkah', 'valentines day', 'valentines', 'birthday party', 'birthday', 'easter bunny', 'easter eggs', 'easter', 'independence day', 'st patricks day', 'patricks day', 'saint patricks day', 'diwali', 'ramadan', 'day of the dead', 'mardi gras', 'newyear'].map((t) => t.split(' '));
  const GREETS = /\b(?:feliz|felices|frohe[sr]?|froh?liche[sr]?|joyeux|joyeuses?|buon[ea]?|boas|bonne|gelukkig|prettige|gledelig|glad) (?=(?:navidad(?:es)?|natal|natale|noel|weihnacht(?:en)?|neues|an[iy]?o|annee|nouvel|jul|pascua|paques|ostern|festas|fiestas)\b)/g;
  function slips(s, fixed) {
    s = s.replace(GREETS, '').replace(/\b(?:ano nuevo|annee|nouvel an|neues jahr|capodanno|ano novo)\b/g, 'new year').replace(/\bnew ?(?:yrs?|yeras?|yaers?)\b/g, 'new year');
    const w = s.split(/([^a-z]+)/), // words at the even places
      n = w.length;
    const near = (a, b) => {
      if (a == b) return 0;
      if (a.length < 2 || a[0] != b[0] && a.length < 4 || known(a) || inNames.has(a) || ordinary(a)) return 9;
      const d = typos(a, b, 2);
      return d <= (b.length < 5 ? 1 : b.length < 7 ? 1.05 : b.length < 9 ? 2 : 2.7) ? d : 9;
    };
    for (const name of NAMES) for (let i = 0; i < n; i += 2) {
      if (!w[i] || i + 2 * name.length - 2 >= n || name.some((q, j) => j && !/^ +$/.test(w[i + 2 * j - 1]))) continue;
      const d = name.map((q, j) => near(w[i + 2 * j], q));
      if (d.some((v) => v > 8) || d.every((v) => !v) || (name.length == 1 && w[i][0] != name[0][0])) continue;
      name.forEach((q, j) => {
        if (d[j]) fixed.push([w[i + 2 * j], q]), (w[i + 2 * j] = q);
      });
    }
    return w.join('');
  }
  // ==== from the text to tokens =======================================================================================
  const TRACK = '(?: of (?:the |my )?(?:track|map|route|road|course|race|lap|drive|run|level))?';
  // Turns of phrase -> one sign: @start @middle @end @back (where the words round it belong), @>start (what follows does), @then.
  const ROAD = '(?:the |my |this )?(?:road|track|route|street|lane|path|driving line|car|racing line|asphalt|edge)s?',
    BY = '(?:(?:too|so|right|directly|very|really) )*(?:close to|close by|near to|near|next to|beside|by|along|around|on|at the side of)';
  const re = (s) => new RegExp(s, 'g');
  const SPARE = '\\b((?:everything|all|the whole (?:map|land|world)|the map)(?: (?:is|in|should be|must be|has to be))? (?:pink|red|blue|green|yellow|orange|purple|white|black|brown|teal|grey|gray)(?: and [a-z]+)?),? (?:except|but not|apart from|besides|other than)(?: for)? (?:the |my )?(trees?|plants?|leaves|forests?|houses?|buildings?|ground|grass|floor|land)\\b';
  const TURNS = [
    ...DAYS,
    [/\b((?:a ?lot|lots|tons|plenty) (?:of )?|many |some |more |few |no )tres\b/g, '$1trees'],
    // as few of it as there can be
    [/\b(?:keep|hold|limit|reduce|cut|bring)(?: down)? (?:the |all |any |your )?([a-z]+)(?: down)? (?:to|at) (?:a |an |the )?(?:absolute |bare |very )?(?:minimum|min)\b/g, ' few $1 '], [/\bas (?:few|little) ([a-z]+) as (?:you can|possible|it gets)\b/g, ' few $1 '],
    [/\b(?:a |the )?(?:bare |absolute )?(?:minimum|minimal)(?: (?:amount|number))? of\b|\bminim(?:um|al) (?=(?:trees|houses|buildings|water|rocks|plants|bushes|pines|palms|cacti|lamps)\b)/g, ' few '],
    [/\bno more (?!than\b)/g, 'no '], [/\bhot springs?\b/g, ' pond '], [/\b(?:full of |lots of |many |parked )*cars? (?:(?:parked|standing) )?(?:in|on|at) (?:a |the |an )?(?:big |huge |empty )?(?:car ?parks?|parking (?:lots?|garages?|spaces?))\b|\bcar ?parks?\b|\bparking (?:lots?|garages?|spaces?)\b(?: (?:full of|with|and) (?:(?:lots of|many|parked) )*cars)?/g, ' cars '],
    // "The lone mountain" is one.
    [/\b(?:(?:a|the|one) )?(?:lone|lonely|solitary|isolated) (?:(big|huge|giant|tall|high|great|dark) )?(?=(?:mountain|peak|volcano|hill|balloon|airship)\b)/g, (a, b) => 'one ' + (b ? b + ' ' : '')],
    // in the sky: these hang there anyway, it is no land of clouds
    [/\b((?:(?:hot ?)?air )?balloons?|clouds?|airships?|zeppelins?|blimps?) (?:(?:up|high|floating|flying|hanging|drifting) )*(?:in the (?:sky|air)|overhead|above)\b/g, (a, w) => (/^balloon/.test(w) ? 'hot air ' : '') + w + ' '], [/(?<!\bair )\bballoons?(?= (?:flying|floating|drifting|over (?:the |some |green |big )*(?:hills?|valleys?|mountains?|desert|fields?|land|trees|village|canyon|lake|sea)|rides?|festival|fiesta))/g, 'hot air balloons'],
    [/\b(?:dark|light|bright|deep|pale|hot|baby|sky) (?=(?:red|orange|yellow|green|blue|purple|violet|pink|brown|gr[ea]y|teal|turquoise|gold)\b)/g, ' '],
    [/\b(?:more|enough|lots of|a lot of|much) (?:free |empty |open )?(?:space|room)\b(?= *(?:$|[,.]|and |but |to |for |around |beside |on |next |between |please|pls))/g, ' @clear '],
    [/\b(?:the )?(?:last|final) (?:part|bit|section|third|half) (?:in|with|through|inside|goes)\b/g, ' @>end '], [/\b(?:the )?first (?:part|bit|section|third|half) (?:in|with|through|inside|goes)\b/g, ' @>start '], [/\b(no|without) ((?:(?!(?:but|with|then) )[a-z]+ ){1,5})(?:except|besides|other than|apart from|aside from)(?: for| from)?\b/g, '$1 $2 but '],
    [/\b(?:(?:a|one|the (?:first|second|last|other|next)) )?(?:third|quarter)(?: (?:of it|is|part|should be))? (?=[a-z])/g, ' @then '],
    [/\bmore(?= (?:at|near|in|by|towards?) the (?:end|start|finish|middle|beginning))/g, 'busy'], [/\b(?:dont|do not|without|never) forget(?:ting)?(?: about)?\b/g, ' '], [/\binstead of (?:the )?\w+ ones?\b/g, ' '], [/\bbase of\b/g, ' '],
    [/\bstone (?=(?:keep|tower|castle|church|village|town)s?\b)/g, ''],
    // words with two meanings
    [/\b(?:(?:a|an|the|roast(?:ed)?|fried|grilled|wild|big|fat|giant|huge|cute|pet|my|one|some) )+turkeys?\b(?! (?:style|themed?|like|map|track|type|vibes?|village|city|town|flag|inspired))|\bturkeys\b|\bturkey(?= (?:birds?|dinner|legs?|sandwich|runs?|running|walking|farm|meat|eating|standing|chasing|sitting))/g, ' turkey bird '],
    [/\b(?:fine |bone )?china (?:plates?|cups?|shop|cabinet|dolls?|set|vases?|teapots?|bowls?|dish(?:es)?)\b|\b(?:air |michael )jordans?\b|\bjordans\b|\bjordan (?:shoes?|sneakers?|brand)\b/g, ' '],
    [/\bchil[eiy]s? (?:peppers?|sauce|powder|con carne|farm|plants?|fields?)\b/g, ' crops '],
    [/\b(?:french|swiss|belgian|turkish|danish|greek|italian|brussels?|new york|american|japanese|chinese|mexican|spanish|cuban|german|black forest) (?:fries|toast|cheese|cheesecake|pastry|pastries|dressing|sprouts?|delight|yogh?urt|pizza|sandwich(?:es)?|soup|noodles|sushi|steak|coffee|pancakes?|waffles?|sausages?|cake|gateau|food|dinner|car|cars|guy|friend|teacher|class|homework)\b/g, ' '],
    // distance from the road
    [re('\\b(?:(?:very|really|way|quite|pretty|a bit|kept|set|stay|stays|staying) )*(?:far(?: away| back)?|further(?: away| back)?|(?:a )?(?:long|good|big|safe|bit of) (?:way|distance)(?: away)?|away|set back|back|off to the side|clear) (?:from|of) ' + ROAD + '\\b'), ' @clear '],
    [re('\\bkeep(?:s|ing)? ' + ROAD + ' (?:clear|free|open|empty|clean)\\b'), ' @clear '],
    [re('\\b(?:nothing|(?:no|without|dont (?:put|place|have|want|add|build)|do not (?:put|place|have|want|add|build)|not)(?: any)? ?(?:stuff|things?|objects?|deco(?:ration)?s?|anything|obstacles?)?) ' + BY.replace('|on|', '|on (?=the (?:road|track))|') + ' ' + ROAD + '\\b'), ' @clear '],
    [re('\\b(?:no|dont want|do not want|(?:dont|do not) (?:put|place|have|want|add|build|make)|without)(?: any)? ((?:(?!(?:but|with|then|just|only|no|in|at|a|the|cars?|traffic|people) )[a-z]+ ){1,4})' + BY.replace('|on|', '|') + ' ' + ROAD + '\\b(?! (?:of|in) )'), ' @offs $1 @offe '],
    [/\bnot (?:(?:too|so|very|that|right) )*(?:close|near)(?: by| up)?\b(?! to (?!the (?:road|track)))/g, ' @clear '],
    [/\b(?:so )?(?:i |you |we |that )?(?:always |keep |kept |often |just )*(?:crash(?:ing|ed)?|hit(?:ting)?|bump(?:ing)?|slam(?:ming)?|smash(?:ing)?) (?:into|in|against|on)? ?(?:the |all |my )*(?:\w+)?(?= *(?:$|[,.!?]|and |so |but |when |all |every|while |too |because ))|\bi (?:always |keep |kept |often |just )*crash(?:ing)?\b/g, ' @clear '],
    [/\b(?:clear|free|unobstructed|unblocked|open|full) (?:view|sight|visibility|line of sight)s?(?: (?:of|on|to|over|ahead)(?: the| my)?(?: road| track| turns?| corners?| way)?)?\b|\b(?:clear|empty|open|free) (?:road ?sides?|track ?sides?|edges|sides|shoulders|verges?)\b/g, ' @clear '],
    [/\b(?:dont|do not|doesnt|does not|not|nothing|nothing that|never|without|cant|wont|no \w+)(?: \w+)? (?:block(?:s|ing|ed)?|hid(?:e|es|ing)|cover(?:s|ing)?|obstruct(?:s|ing)?) (?:the |my |any )?(?:view|sight|vision|road|track|way|turns?|corners?|line)\b/g, ' @clear '],
    [/\bsee (?:the |my )?(?:road|track|turns?|corners?|curves?|way)(?: (?:clearly|well|better|early|coming|ahead))?\b|\b(?:so |so that )?(?:i|you|u|we) can (?:actually |always |still |easily |clearly )*see (?:where|the (?:road|track|turns?|corners?|way)|what|everything|whats|ahead|far)\b[^,.;]*|\b(?:cant|cannot|can not|hard to|couldnt|never) (?:really )?see (?:the (?:road|track|turns?|corners?)|where|anything|ahead|shit)\b[^,.;]*/g, ' @clear '],
    [/\b(?:(?:lots|plenty|loads) of |(?:a lot of|more|some|enough|much|big|wide|good) )*(?:free |empty |open )?(?:space|room|gap|distance|margin|run ?off)s? (?:around|beside|next to|on (?:the|both|each) sides?|along|at the sides?|between|to (?:drive|the)|by the|near the|for the)\b[^,.;]*?(?= and | but | with |[,.;]| *$)/g, ' @clear '],
    [re('\\b(?:right|very|really|super|directly) (?:close to|near|next to|beside|by|up to|up against) ' + ROAD + '\\b|\\bhugging ' + ROAD + '\\b|\\b(?:close|tight) (?:to|against) ' + ROAD + '\\b'), ' @tight '],
    // keep, fall, rock, well, park: verbs
    [/(?<!\b(?:castle|stone|old|the|a|ruined|medieval|big|tall|small|dark|giant|huge|norman|red|black|white|broken|\d+) )\bkeeps?\b|\bkeeps?\b(?= (?:the|it|a|my|everything|all|some|\w+ing|away|clear|calm|simple|out|off|them|this|that|to)\b)/g, ' '],
    [/\b(?:i|you|u|we|they|he|car|dont|cant|always|often|will|would|might|could) (?:\w+ )?falls?\b|\bfall(?:s|ing)?(?= (?:off|down|out|over|into|through|from|onto|asleep|apart)\b)|\bfalling\b(?! (?:leaves|snow|water))/g, ' '],
    [/\b(?:this|that|it|you|which|polytrack|game)(?: map| track| game| one)? (?:really |totally )?rocks?\b(?! (?:and|with|on|in|near))|\bpark(?= (?:my|the|a|your) car)/g, ' '],
    [/\b(?:as|very|really|pretty|works?|fits?|goes|looks?) well\b(?! with)|\bwell (?=(?:made|done|built|designed|decorated|hidden|known|placed|lit|kept|thought|i|you|we|this|make|maybe|just|its)\b)|^ well\b/g, ' '],
    // comparisons
    [/\b(?:(?:way|much|a lot|even|far|lots) )*(?:bigger|larger|taller|higher|huger|wider|greater|longer) (?:than|then) (?:(?:the|a|an|my|your|any|our|in|all|other) )*(?:real (?:life|ones?)|[a-z]+)\b|\b(?:as )?(?:big|large|tall|high|huge) (?:as|like) (?:(?:the|a|an|my|your) )*[a-z]+\b|\b(?:(?:the|twice|double|\w+ times) )*(?:the )?size of (?:(?:the|a|an|my|your) )*[a-z]+\b|\b(?!(?:medium|normal|small|tiny|mid|life|full|half|well|good|decent) )[a-z]+ sized?\b/g, ' @huge '],
    [/\b(?:(?:way|much|a lot|even|far) )*(?:smaller|shorter|lower|tinier) (?:than|then) (?:(?:the|a|an|my|your|any|our) )*[a-z]+\b|\bas (?:small|tiny|low) as (?:(?:the|a|an|my|your) )*[a-z]+\b/g, ' @less '],
    // the colours of something, not many colours
    [/(?<=\b(?:winter|summer|autumn|fall|spring|desert|snow|warm|cold|cool|dark|earth|earthy|natural|same|normal|matching|city|forest|beach|sunset|night|halloween|christmas|pastel|soft|light|muted|neutral)(?:y|s)?) colou?rs?\b/g, ' '],
    // "Everything blue except the trees": they are not refused, they keep their own colour (see SPARE)
    [new RegExp(SPARE, 'g'), '$1'],
    // "Rows of tulips", "a field full of sunflowers"
    [/\b(?:fields?|rows|acres) (?:(?:full|filled) )?(?:of|with) (?:(red|yellow|pink|purple|white|orange|blue|pretty|bright|big) )?(tulip|rose|sunflower|poppie|poppy|daisie|daisy|daffodil|flower|lavender)s?\b/g, (a, c, f) => (c ? c + ' ' : '') + f.replace(/ie$/, 'y') + ' fields'],
    // so many trees that the sky is hidden, houses likewise: that is not about the sky
    [/\b(?:(?:where|so|that|until|till|and|you|i|we|to|it|they|the trees|the leaves|which) )*(?:(?:(?:can|could|would) )?(?:barely|hardly|scarcely|cant|cannot|can not|couldnt|never|not|dont|do not|wont)(?: even| really| ever| actually)* (?:see|spot)(?: any| much)?(?: of)? (?:the )?(?:sky|sun|sunlight|daylight)|(?:block(?:s|ing|ed)?(?: out)?|hid(?:e|es|ing)|cover(?:s|ing)?(?: up)?|shut(?:s|ting)? out) (?:out )?(?:the )?(?:sky|sun|sunlight|daylight)|no (?:sky|sun|sunlight|daylight) (?:visible|to be seen|gets? through|comes? through|can be seen))\b/g, (a, i, s) => (/forest|jungle|wood|tree|palm|pine|bamboo|rainforest|canopy/.test(s) ? ' , @canopy , ' : / cit(?:y|ies)|skyscraper|building|tower/.test(s) ? ' , tall buildings , ' : a)],
    [/\b(lakes?|ponds?|rivers?|streams?|seas?|oceans?|canals?|water) (?:(?:that|which|and|completely|totally|all|is|are|has|have|been|its|all) )*(?:frozen|iced|icy)(?: over| solid| up)?\b/g, 'frozen $1'],
    // much weather
    [/\b(?:snow ?storms?|bliz+ards?|white ?outs?|snow ?drifts?|avalanches?|(?:heavy|deep|thick|so much|much|big) snow(?:fall)?|snowed (?:in|under)(?: \w+)?|(?:buried|covered|drowning|drowned|sunk) (?:completely )?(?:in|under|with) (?:the |thick |deep |lots of |a lot of |heavy )*(?:snow|ice)|(?:tons|lots|loads|full|a lot) of (?:\w+ )?snow|frozen (?:over|solid|everything)|(?:blanket|layer|layers|mountains|piles|heaps) of (?:\w+ )?snow|snow(?:ing|s|ed)? (?:everywhere|heavily|hard|a lot|like crazy|like mad)(?:[ ,]+everything (?:is )?(?:buried|covered|white))?|schneesturm|schneesturme|lawine|tiefschnee|tormenta de nieve|ventisca|tempete de neige|nevasca|tempestade de neve)\b/g, (a, i, s) => (/\b(?:not|too|no) (?:too |so |that )?$/.test(s.slice(Math.max(0, i - 12), i)) && !/storm|bliz|aval/.test(a) ? a : ' snow deepsnow ')],
    [/\bsand ?storms?\b|\bdust ?storms?\b|\btormenta de arena\b|\bsandsturm\b/g, ' desert sandstorm '],
    // of everything a little, and not too much
    [/\b(?:a )?(?:wide |big |large |huge |nice |good |great )?(?:variety|mix(?:ture)?|combination|combo|blend) (?:of|between) (?!everything|(?:different )?(?:biomes?|themes?|things|areas?|stuff|places|landscapes?|environments?|styles))/g, ' '],
    [/\b(?:(?:a )?(?:little |tiny |small )?(?:bit|little|touch) of everything|some of everything|(?:a )?mix(?:ture)? of (?:everything|(?:different )?(?:biomes?|themes?|things|areas?|stuff|places|landscapes?|environments?|styles))|everything (?:mixed|at once|in it)|(?:(?:lots|plenty) of |(?:a lot of|some|much|more|big|good|great|nice|with) )*(?:variety|variation|diversity)|varied|diverse|(?:(?:lots|plenty) of |(?:a lot of|many|all|with|some|the) )*(?:different|differing|various|varying|multiple|all|every|mixed|changing|several) (?:the )?(?:kinds? of |types? of |sorts? of )?(?:biomes?|themes?|areas?|zones?|landscapes?|environments?|regions?|scener(?:y|ies)|settings?|climates?|seasons?)|all (?:the )?(?:4|four)? ?seasons|chang(?:es?|ing) (?:a lot|all the time|often|constantly|along the way|as (?:i|you) (?:drive|go))|(?:4|four) seasons|always (?:something|sth) (?:new|different)[^,.;]*|(?:something|sth) (?:new|different) (?:every|all|each|around|at|after)[^,.;]*|not (?:the )?(?:same|boring|repetitive)(?: thing| stuff)?(?: (?:over and over|all the (?:way|time)|everywhere))?|de todo un poco|un poco de todo|un peu de tout|von allem (?:etwas|ein bisschen)|um pouco de tudo|abwechslungsreich|abwechslung|variado|variada|varie)\b/g, ' , varied , '],
    [/\b(?:(?:but|and|just) )?(?:dont|do not|without|not|never|wont)(?: to)? (?:over ?do(?:ing)?|overload(?:ing)?|go(?:ing)? (?:too )?(?:crazy|overboard|mad|wild|nuts|far))(?: it| on it)?(?: with (?:it|the \w+|\w+))?\b|\b(?:but )?not (?:too |so )?over the top\b|\b(?:but )?not (?:(?:too|so|very|that|overly|super|all) )*(?:cluttered|crowded|busy|packed|dense|crammed|full|overloaded|messy|chaotic|overdone|much going on|much stuff|many things|much|a lot)(?: (?:stuff|things|deco(?:ration)?s?|of (?:it|stuff|things)))?(?= *(?:$|[,.!?]|and |but |please|pls|plz|with |on |city|map|track|place|though|tho|everywhere))|\bless is more\b|\b(?:nothing|not|never|isnt|shouldnt be|wont be|dont make it|do not make it) (?:(?:too|so|very|that|overly|super|all|really|be) )+(?:crazy|fancy|over the top|extreme|wild|big|busy|crowded|packed|dense|cluttered|crammed|full|much|loud|complicated|complex|flashy|detailed)\b(?! \w+(?: \w+)? (?:on|in|at) )|\bnothing (?:crazy|fancy|over the top|extreme|wild|busy|crowded|cluttered|flashy)\b|\blow key\b|\bsubtl[ey]\b|\btasteful(?:ly)?\b|\brestrained\b|\bunderstated\b|\bin moderation\b|\bmodest\b|\bsparingly\b|\b(?:without|no) (?:clutter|overkill|chaos|mess)\b|\bnicht (?:zu viel|ubertreiben)\b|\bsin (?:pasarse|exagerar)\b|\bsem exagero\b|\bsans exagerer\b|\bpas trop\b(?= *(?:$|[,.!?]))/g, ' @modest '],
    [/\bnot (?:(?:too|so|very|that) )*(?:dense|crowded|thick|busy)(?= \w)/g, ' few '],
    [/\b(?:on|to|at|along|from|a la|a|an der|auf der) (?:the |my |your |der )?(left|right|izquierda|derecha|gauche|droite|esquerda|direita|linken|rechten)(?: hand)?(?: side| seite)?\b(?: of (?:the |my )?(?:road|track|map))?|\b(links|rechts)\b|\b(?:on |from |at )?(?:the )?(one|other) side(?! of the (?:river|lake|bridge|mountains?|water))(?: of (?:the |my )?(?:road|track|map))?\b/g, (a, b, c, d) => ' @side' + (d ?? (/^(l|izq|g|esq)/.test(b ?? c) ? 'left' : 'right')) + ' '],
    [/\bsci fi\b/g, 'scifi'], [/\b(?!dino)(\w+)osaurs?\b/g, '$1osaurus'],
    [/\b(?:from|all the way from) (?:the )?(?:start|beginning) (?:to|till|until) (?:the )?(?:finish|end)\b|\bthe whole (?:way|time|track|map|route)\b|\ball (?:the way|along|around|over)(?: the)?(?: place| track| road| map)?\b(?! from| to)/g, ' '],
    [/\bnothing (?:but|except)\b|\bpurely\b|\bsolely\b|\bexclusively\b|\bjust (?=(?:nature|trees|forest|desert|sand|snow|water|grass|rocks|mountains|hills|flowers|a |an ))/g, ' only '],
    [/\b(?:and )?(?:thats|that is|thats about) (?:it|all)\b|\bnothing else\b|\bnada mas\b|\brien dautre\b|\bsonst nichts\b|\be so\b$/g, ' only '],
    [/\bbecause .*?\b(?:laptop|pc|computer|phone)[^,.;]*|\bmy (?:old |bad )?(?:laptop|pc|computer|phone) (?:is|cant|lags|sucks)[^,.;]*/g, ' laptop '],
    [/\b(?:i |we )?(?:really )?(?:dont|do not|doesnt|does not|didnt) (?:care|mind|know|matter)[^,.;]*/g, ' '],
    [/\bnot (?:only|just)\b/g, ' '], [/\b(?:no|not) more than\b|\bat most\b|\bmaximum\b|\bmax\b(?= \w)|\bup to (?=\d|two|three|four|five)|\bhochstens\b|\bcomo maximo\b/g, ' @max '],
    [/\b(?:not|dont want|no|pas|nicht|nao) (?:too|so|that|zu|trop|tao|demasiad[oa]s?) (?:many|much|viele?|de|muit[oa]s?)?|\bnot (?:a lot|lots) of\b|\bno much[oa]s\b|\bhardly any\b|\bbarely any\b/g, ' few '],
    [/\b(?:i |we |pls |please )?(?:dont|do not|doesnt|dosent|didnt|cant|never) (?:want|need|like|put|add|have|make it|use|include|give me|place|build)(?: to have| to see)?(?: any)?\b/g, ' no '],
    [/\b(?:get rid|instead|in place|en vez|en lugar|au lieu|anstatt|statt|em vez) (?:of|de|von)?\b|\banstatt\b|\bstatt\b|\bother than\b|\bapart from\b|\bexcept for\b|\bfree of\b/g, ' instead of '],
    [/\b(\w+)[ -]free\b(?= |$)/g, 'no $1'],
    [/\bas (?:many|much) (\w+) as (?:you can|possible)\b/g, 'many $1'],
    [/\bmore like (.+?) than (?:like )?([a-z ]+)/g, '$1 no $2'], [/\bmore (\w+) than (\w+)/g, 'many $1 few $2'], [/\brather than\b/g, ' instead of '],
    [/\b(?:just )?(?:a (?:little |tiny |small )?bit|a (?:touch|hint|little|dash|splash)|un poco|un peu|ein (?:bisschen|wenig)|um pouco)(?: of| de| d)?\b/g, ' @bit '],
    [/\b(?:mostly|mainly|primarily|largely|predominantly|sobre todo|principalmente|surtout|hauptsachlich|vor allem|majority)\b/g, ' @most '],
    [/\bdeep(?=(?: \w+)? (?:forests?|woods?|jungle|woodland)\b)/g, 'dense'], [/\b(?:(?:early|late) )*(morning|evening|sunrise|sunset|moon|night|day|golden|soft|warm|natural) lights?\b/g, ' $1 '],
    [/\bmiddle of nowhere\b/g, 'nowhere'], [/\bsnow(?:y)?[ -](?:capped|topped|tipped|covered)(?= (?:mountain|peak|summit|hill))/g, 'snowcaps'],
    [/\b(?:no|without) snow (?:only )?on (?:them|it|top|the (?:mountains?|peaks?|tops?))\b/g, 'no snow'],
    [/\b(?:only |just )?snow (?:only |just )?(?:on|at) (?:the )?(?:mountain |hill )?(?:peaks?|tops?|mountain tops|mountaintops|summits?|mountains)(?: of (?:the )?mountains)?\b|\bsnow only (?:on|at) (?:the )?(?:top|peaks?)\b/g, 'snowcaps'],
    [/\bwide open\b|\bopen (?:world|space|spaces|air|land|landscape|area|areas|feel|feeling|map|track|views?)\b|\bopen(?= *(?:$|[,.]|and |but |with ))/g, ' openland '], [/\b(?:build|built|carved|cut|dug|turned) into\b/g, ' '],
    // where
    [/\b(?:somewhere |right |close |just )?(?:at|near|by|around|for|in|on|from|next to|towards?)(?: to)? (?:the |my )?(?:very )?(?:start|beginning|begin|first (?:part|half|third|section|bit|few turns)|starting (?:line|area|point))(?: line| area| part)?\b/g, '@start'],
    [/\b(?:somewhere |right |close |just )?(?:at|near|by|around|for|in|on|before|towards?|to|next to)(?: to)? (?:the |my )?(?:very )?(?:finish|end|ending|goal|last (?:part|half|third|section|bit)|finishing line)(?: line| area| part)?\b(?! of (?:a|the) (?:road|street|tunnel|bridge))/g, '@end'],
    [/\b(?:somewhere |right )?(?:in|at|around|near|by|through|towards?) (?:the )?(?:middle|center|centre|halfway(?: point)?|mid(?:dle)? (?:part|section))\b(?! of (?:a|an|the (?!track|map|route|road|course|race)|some|nowhere))|\b(?:halfway|midway)(?: through| along| point)?\b|\bmiddle (?:part|section|third)\b/g, '@middle'],
    [/\b(?:al|en el) (?:principio|comienzo|inicio)\b|\bau debut\b|\bam (?:anfang|start)\b|\bno (?:inicio|comeco)\b/g, '@start'],
    [/\b(?:al|en el) final\b|\ba la fin\b|\bam (?:ende|ziel|schluss)\b|\bno (?:final|fim)\b/g, '@end'],
    [/\b(?:en (?:el )?medio|a mitad|a la mitad)\b|\bau milieu\b|\bin der mitte\b|\bno meio\b/g, '@middle'],
    [/\b(?:far )?(?:in|on|at) (?:the )?(?:far )?(?:background|distance|horizon|backdrop)\b|\bfar (?:away|off|behind)\b|\bal fondo\b|\ben el fondo\b|\bau fond\b|\ben arriere plan\b|\bim hintergrund\b|\bao fundo\b|\bno fundo\b|\bderriere\b|\batras\b|\bdetras\b|\bdahinter\b|\bbehind(?: (?:it|them|everything|that|the (?:city|town|village|track)))?(?= *(?:$|[,.;!?]| and | w | with ))|\b(?:as )?(?:a |the )?(?:background|backdrop)\b/g, '@back'],
    [/\b(?:first(?:ly)?|starts? out|starts? off)(?= (?:a |an |the |with |in |through |it |you )?)/g, '@>start'],
    [/(?<![@>])\b(?:the |my )?(?:start|beginning|first part)(?: line)? (?=(?:should|must|is|has|looks?|being|in|near|like)\b)/g, ' @>start '],
    [/(?<![@>])\b(?:the |my )?(?:finish|ending|end|last part)(?: line)? (?=(?:should|must|is|has|looks?|being)\b)/g, ' @>end '],
    [/(?<![@>])\b(?:starts?|starting|begins?|beginning|empieza|commence|beginnt|comeca) (?:off |out )?(?:at|in|on|with|as|near|by|from|like|en|con|dans|avec|in|mit|na|no|em|com)\b/g, '@>start'],
    [/(?<![@>])\b(?:finishe?s?|finishing|ends?|ending|termina|finit|endet)(?: up| off)? (?:at|in|on|with|as|near|by|inside|like|to|en|con|dans|avec|mit|na|no|em|com)\b|\b(?:finally|lastly|at last)\b|(?<=[,.] ?(?:and |then )?|and |then )last(?: comes?)?(?= (?:a|an|some|the) )/g, '@>end'],
    [/\bfrom (?:a |an |the )?(.{3,40}?) (?:to|into) (?=\w)/g, ' $1 @then '],
    [/\b(?:(?:and|then|it|the (?:road|track)|that|which) )*(?:goes|going|go|runs|running|leads|leading|drives|driving|passes|passing|continues|continuing|moves|moving|crosses|crossing|heads|heading|winds|winding|climbs|climbing) (?:(?:on|up|down|along|right|straight) )*(?:through|into|across|past|over|towards?|to|in)\b(?! it\b)/g, (a, i, s) => (/@>?start/.test(s.slice(0, i)) ? ' @then ' : a)],
    [/\bhalf (?:of it )?(.{3,30}?)(?: and| ,|,)? (?:and )?(?:the )?(?:other )?half (?:is )?/g, ' $1 @then '],
    [/\b(?:and |but )?(?:then|after that|afterwards?|after which|later(?: on)?|followed by|(?:slowly |gradually |suddenly )?(?:turn(?:s|ing)?|becom(?:es?|ing)|chang(?:es?|ing)|fad(?:es?|ing)|transition(?:s|ing)?|morph(?:s|ing)?|switch(?:es|ing)?|go(?:es|ing)? over)(?: slowly| gradually)? (?:in)?to|becomes|into|before (?:reaching|entering|you reach))\b/g, ' @then '],
    [/ (?:->|=>|>) /g, ' @then '],
    [/\b(?:leading|going|on the way|lined|that leads?|leads) (?:up )?to (?:it|there|the \w+)\b/g, '@same'],
  ];
  // Pictures to words; web addresses, markup and code out, so that no scrap of them is taken for a name; a long text keeps its start and its end.
  const PICTURE = new Map(PICTURES.map((l) => [l.slice(0, l.indexOf(' ')).replace('\u{200D}', ''), l.slice(l.indexOf(' ') + 1)])),
    FLAG = new Map(FLAGS.map((l) => [l.slice(0, 2), l.slice(3)]));
  function plainText(text, wish) {
    let s = String(text ?? '');
    if (s.length > 2000) (s = s.slice(0, 1400).replace(/\S*$/, '') + ' . ' + s.slice(-600).replace(/^\S*/, '')), (wish.cut = true);
    s = s.replace(/\b(start|beginning|middle|end|finish|ending)\s*(?:[:=]|-(?!>))\s*(?=\S)/gi, ' at the $1 ');
    const HEAD = /(^|[,.;\n]|\band|\bthen)(\s*(?:the\s+)?)(start|beginning|middle|end|finish)\s+(?!of\b|at\b|in\b|on\b|with\b|by\b|near\b|up\b|line\b|is\b|should\b|part\b|to\b)(?=[a-z])/gi;
    if ((s.match(HEAD) ?? []).length > 1 || (HEAD.test(s) && /\bstart/i.test(s) && !/^\s*start\s+\S+\s*$/i.test(s))) s = s.replace(HEAD, '$1 at the $3 ');
    s = s.replace(/\b(?:tour|torre) (?:d.)?eiffel\b/gi, 'eiffel tower').replace(/\bforr+est/gi, 'forest').replace(/\bm[ei]d[ei]*v[aei]*l\b/gi, 'medieval').replace(/\bwinter wonderland\b|\bwonderland of (?:ice|snow)\b/gi, 'winter snow');
    s = s.replace(/[\uFE0E\uFE0F\u20E3\u200D]|\uD83C[\uDFFB-\uDFFF]/g, '');
    s = s.replace(/(?:[\u{1F1E6}-\u{1F1FF}\u2192]|\p{Extended_Pictographic})(?:\s*(?:[\u{1F1E6}-\u{1F1FF}\u2192]|\p{Extended_Pictographic}))*/gu, (run) => {
      const c = [...run.replace(/\s/g, '')],
        out = [],
        times = new Map();
      for (let i = 0; i < c.length; i++) {
        const f = (q) => String.fromCharCode(q.codePointAt(0) - 0x1f1e6 + 97),
          flag = /[\u{1F1E6}-\u{1F1FF}]/u;
        let w = PICTURE.get(c[i] + (c[i + 1] ?? '')) ?? null;
        if (w) i++;
        else if (flag.test(c[i]) && c[i + 1] && flag.test(c[i + 1])) (w = FLAG.get(f(c[i]) + f(c[i + 1]))), i++;
        else w = PICTURE.get(c[i]);
        if (!w) continue;
        times.set(w, (times.get(w) ?? 0) + 1);
        if (times.get(w) == 1) out.push(w);
      }
      let t = '';
      for (const w of out) t += (t && !/ (?:no|then) $/.test(t) && w != 'then' ? ' , ' : ' ') + (times.get(w) > 2 && !/^(no|then)$/.test(w) ? 'lots of ' : '') + w + ' ';
      return t;
    });
    return s
      .replace(/https?:\/\/\S+|\bwww\.\S+/gi, ' ')
      .replace(/<\/?[a-z!][^<>]*>/gi, ' . ')
      .replace(/\s*(?:=+>|-+>)\s*/g, ' then ')
      .replace(/\S*(?:__|[{}\\]|\w\(\d*\)|==)\S*/g, ' ')
      .replace(/_/g, ' ');
  }
  function clean(text) {
    let s = text.toLowerCase().replace(/ß/g, 'ss').replace(/ø/g, 'o').replace(/ł/g, 'l').replace(/\b(d|l|qu|j|c|n|s|m)['\u2019](?=[aeiouyhàâéèêîôû])/g, ' ').replace(/æ/g, 'ae').normalize('NFKD').replace(/[\u0300-\u036f'\u2019`\u00b4]/g, '');
    s = s.replace(/(\d)[,.' ](?=\d{3}(?!\d))/g, '$1'); // "1,000 trees"
    s = s.replace(/([a-z])\1{2,}/g, (a, c) => ('eo'.includes(c) ? c + c : c)); // "treeees", "hugeeee"
    return s.replace(/\bw\/o\b/g, ' without ').replace(/\bw\/|(?<= )w(?= )/g, ' with ').replace(/[&+]|(?<= )n(?= )/g, ' and ').replace(/[\n;]/g, ' . ').replace(/[^a-z0-9,.!?>= -]/g, ' , ').replace(/(\d)\s*x\b/g, '$1 ').replace(/([a-z])-(?=[a-z])/g, '$1 ').replace(/\s+/g, ' ').trim();
  }
  function language(list) {
    const n = {};
    for (const l in SPEAKS) n[l] = 0;
    for (const w of new Set(list)) for (const l in SPEAKS) if (SPEAKS[l].includes(w)) n[l]++;
    const [a] = Object.entries(n).sort((x, y) => y[1] - x[1] || (x[0] == 'en' ? -1 : 1));
    return a[1] > n.en || (a[0] != 'en' && a[1]) ? a[0] : 'en';
  }

  // Wishes about the car, the course of the road, speed, sound and the like: taken out before anything else is read, so that
  // "make my car red" colours no tree, and answered (ASIDE below). s has small letters, signs and spaces only.
  const A = '(?:(?:a|an|the|some|any|one|two|three|four|five|\\d+|more|less|fewer|many|lots of|a lot of|extra|another|big|bigger|huge|small|sharp|tight|cool|crazy|nice|long|longer|short|shorter|double|speed) )*',
    MAKE = '(?:(?:can you |could you |please |i want |i need |we need |id like )?(?:add|put|make|give|build|create|insert|have|want|need|include|with|do|remove|delete|no|without|get|place|and|me|to|us) )*',
    SHAPES = '(?:loopings?|loop(?: ?the ?loops?|s)?|corkscrews?|jumps?|jumping|ramps?|kickers?|boost(?:er|ers|s)?(?: ?(?:pads?|strips?|arrows?))?|speed ?(?:pads?|boosts?|strips?|ups?)|half ?pipes?|quarter ?pipes?|wall ?rides?|(?:sharp |tight |more |fewer |less |extra |banked |hairpin |s |u |easy |hard |wide |smooth |long )+(?:turns?|curves?|corners?|bends?|straights?|chicanes?)|hairpins?|chicanes?|shortcuts?|check ?points?|speed ?bumps?|speed ?traps?)',
    MORE_SO = '(?:longer|shorter|wider|narrower|faster|slower|harder|easier|quicker|straighter|twistier|curvier|bumpier|trickier|bigger|smoother|steeper|flatter|difficult|hard|easy|fast)',
    COURSE = '(?:road|track|route|course|circuit|lap|race|drive)',
    PLACEWORD = /\b(?:near|at|around|by|before|after|in|on|onto|beside|inside|outside|under|over|behind|between|along|through|of|to|from|every|each|all|see|block|blocks|blocking|hide|hides|cover) (?:the |my |every |each |all |any |a |some )*$/;
  function asides(s, wish) {
    const say = (key, word) => {
      const o = wish.aside.find((q) => q.key == key);
      if (!o) wish.aside.push({ key, words: word ? [word] : [] });
      else if (word && !o.words.includes(word)) o.words.push(word);
      return ' , ';
    };
    // Speed of the computer, not of the car.
    s = s.replace(/\b(?:run|runs|running|load|loads|loading|work|works|play|plays)(?: (?:more|very|really|super|the|game|map|it|much|way))* (?:smooth(?:ly|er)?|fast(?:er)?|better|quick(?:er|ly)?|well)\b|\b(?:smooth(?:er)?|higher|better|more|good|high|low|less|no) (?:frame ?rates?|frames|fps)(?: (?:drops?|loss|issues?|problems?))?\b|\b(?:less|no|without|reduce|fewer|stop|dont) (?:the )?(?:lags?|lagg(?:y|ing)|stutters?|stuttering|frame drops|fps drops)\b|\b(?:bad|old|slow|weak|cheap|potato|crappy|shitty|low end) (?:laptop|pc|computer|phone|chromebook|school laptop|tablet|gpu|machine)s?\b(?: (?:is|cant|lags|friendly))?|\b(?:laptop|pc|computer|phone|chromebook|tablet) (?:is |friendly|cant )[^,.]*|\boptimi[sz]ed?\b|\blow (?:poly|end|part|object|block)(?: ?counts?)?\b|\bpoly ?counts?\b/g, ' laptop ');
    // "Then it gets dark" is the hour, not the ground.
    s = s.replace(/(?:\b(?:it |sky |and |then )*(?:gets?|getting|goes|going|turns?|turning|becomes?|is|its|falls|when) (?:\w+ )?dark(?:er)?\b(?! (?:forest|wood|woods|ground|rocks?|red|blue|green|grey|gray|castle))|\bin the dark\b)(?: (?:at|near|towards) the (?:end|finish|start|beginning))?/g, ' night ');
    // The car: "my car" that is to be something, "a faster car". A car standing somewhere is a thing on the map.
    const car = '(?:cars?|vehicle|truck)(?! ?parks?)';
    s = s.replace(re('[^,.!?]+'), (part) => {
      const at = part.search(re('\\b(?:my|the|our|your|this|players?) (?:\\w+ )?' + car + '\\b')),
        change = re('\\b(?:make|making|paint|give|change|turn|upgrade|tune|let|swap|replace|customi[sz]e|colou?r)\\b(?: \\w+){0,3}? ' + car + '\\b').exec(part),
        better = re('\\b(?:faster|quicker|better|new|cooler|different|stronger|my own|flying) (?:\\w+ )?' + car + '\\b').exec(part),
        becomes = re('\\b(?:my|the|our|your) (?:\\w+ )?' + car + ' (?:should|must|to|is|be|has|have|goes?|drives?|faster|slower|jumps?|flies|can|needs?|colou?r|skin|paint|engine|wheels?|handling|speed)\\b').exec(part);
      if (!change && !better && !becomes) return part;
      if (/\b(?:parked|traffic|taxis?|wrecked|scrap|toy)\b/.test(part)) return part;
      const from = Math.min(...[change, better, becomes].filter(Boolean).map((m) => m.index));
      // ("The car drives through a tunnel" asks for the tunnel.)
      if (PLACEWORD.test(part.slice(0, Math.max(0, at))) || (!change && !better && / (?:drives?|driving|goes|go|passes|pass) (?:\w+ )?(?:through|under|over|past|along|by|into|between|around|on|in|across)\b/.test(part))) return change || better ? part : part.replace(re('\\b(?:my|the|our|your) (?:\\w+ )?' + car + '\\b'), ' ');
      say('car');
      // What follows after an "and" stays when it names something else ("and add palms"); "and red" is still the car.
      const after = part.slice(from).split(/ (?=(?:and|but|then|plus|with|in|through|on) )/).slice(1),
        k = after.findIndex((q) => (q.match(/[a-z]+/g) ?? []).some((w) => ['thing', 'place'].includes(lex.get(w)?.t ?? stem(w, 'en')?.t) && !/^(?:cars?|light|fast)$/.test(w)));
      return part.slice(0, from) + ' , ' + (k < 0 ? '' : after.slice(k).join(' '));
    });
    // The course of the road.
    s = s.replace(re('\\b' + MAKE + A + '(' + SHAPES + ')\\b(?: (?:in it|to it|for the car|and stuff))?'), (a, what, i, all) => {
      if (PLACEWORD.test(all.slice(0, i) + a.slice(0, a.lastIndexOf(what))) || /^ (?:lights?|signs?|over the (?:canyon|river|water|lake))/.test(all.slice(i + a.length))) return a;
      return say('road', what.replace(/^(?:more|less|fewer|extra) /, ''));
    });
    s = s.replace(re('\\b' + MAKE + '(?:the |my |this |a |an )?(?:' + COURSE + '|map) (?:(?:to be|be|is|should be|must be|a bit|a little|a lot|much|way|even|more|less|and|really|very|super|less) )*' + MORE_SO + '\\b(?!(?: \\w+)? (?:mountains?|hills?|trees|houses|buildings|cit(?:y|ies)|castles?|snow|water|lakes?))(?: and ' + MORE_SO + '\\b)*'), () => say('road'));
    s = s.replace(re('\\b' + MAKE + '(?:the |my |this |a |an )?(?:(?:much|way|even|really|more) )?' + MORE_SO + ' ' + COURSE + '\\b'), () => say('road'));
    s = s.replace(re('\\b(?:make|making) (?:it|this|everything)(?: (?:a bit|a little|a lot|much|way|even|more|less|really|very|super|to drive))* (?:longer|shorter|faster|slower|quicker|harder|easier|trickier|difficult|hard|easy|fast)\\b(?: (?:to drive|to beat|to finish))?'), () => say('road'));
    s = s.replace(re('\\b(?:change|extend|redesign|rebuild|move|edit|fix|finish|lengthen|shorten|widen|repair) (?:the |my |this )?(?:' + COURSE + '|layout|shape of the ' + COURSE + ')(?: (?:layout|shape))?\\b'), () => say('road'));
    s = s.replace(/\b(?:more|higher|top|max|extra|less) speed\b|\b(?:go|goes|going|drive|driving) (?:\w+ )?(?:faster|quicker|slower)\b/g, () => say('road'));
    // Its colour, unless it is "a road through red rocks".
    s = s.replace(re('\\b' + MAKE + '(?:the |my |this )(?:' + COURSE + ')(?: (?:to be|be|is|in|should be|must be|surface|colou?r|painted))* ([a-z]+)\\b(?! (?:rocks?|cliffs?|sand|leaves|trees|houses|mountains?|canyons?|city|town))'), (a, w) => (COLOUR[w] ? say('road') : a));
    // Names and words to be written.
    s = s.replace(/\b(?:(?:and|also|please|pls|you|can|could|i|want|need) )*(?:(?:put|write|add|paint|spell|spells|spelling|draw|place|have|with|show|build|make|carve|engrave) )+(?:out )?(?:(?:big|huge|giant|the|a|in|on|it) )*(?:(?:my|our|your|his|her|their) (?:own )?\w*? ?)(?:name|names|initials|nickname|username|signature|logo|tag|gamertag)\b(?: (?:is )?(?:written )?(?:on|in|with|at|along|beside|across) (?:it|that|top|(?:the |a |some |big |giant )*(?:road|track|map|side|sign|signs|letters|start|finish|ground|wall|walls|hill|grass|rocks|mountain)))?|\b(?:write|spell|spells|spelling|saying|that says?|says|the words?|(?:the )?(?:letters|text)) (?!(?:goodbye|bye) )[^,.!?]*?(?= (?:and|with|in|on|at|but|then) |[,.!?]| *$)(?: (?:in|with|out of|made of|from) (?:big |giant |huge |the )*(?:letters|text|writing|trees|blocks|rocks)(?: (?:on|in|at) the \w+)?)?|\b(?:my|our) (?:own )?(?:name|initials|nickname|username|logo)\b(?: (?:on|in) (?:it|the \w+))?/g, () => say('writing'));
    // Sound, scores and other things of the game.
    s = s.replace(re('\\b' + MAKE + A + '(?:\\w+ )?(music|songs?|sounds?|sound ?effects?|soundtrack|radio|leaderboards?|multiplayer|medals?|author times?|high ?scores?|world records?|thumbnail|title|password|timer|lap times?|respawns?|opponents?|enemies|bots?|ghost cars?)\\b(?: (?:in it|to it|playing|in the background))?'), (a, what) => say('game', what));
    return s;
  }
  // The answer to each, for the panel.
  const ASIDE = {
    car: ['the car', 'I only decorate, the car stays as it is'],
    road: ['the road', 'I only decorate, the road stays as it is'],
    game: ['that', 'I only decorate'],
    writing: ['names and writing', 'I have no letters, nothing is written on the map'],
  };

  const ONLY_DECO = 'I only decorate. Auto deco picks a scene that suits the track',
    answer = (wish) => wish.cannot.unshift(...wish.aside.map((q) => ({ key: 'aside', asked: q.words.join(', ') || ASIDE[q.key][0], nearest: ASIDE[q.key][1], own: true })));

  // ==== how much of a kind along the drive ============================================================================
  // "Fewer trees near the end", "trees only at the start": taken out of the words here, with the kind left in them, and kept as
  // wish.amounts [{key, keys, label, curve: [[at, share], ...], said}]. Never read as "trees at the end".
  const PART = '(?:(?:right |just |only )?(?:at|near|in|by|on|towards?|around|during|for|when it gets to|closer to|close to|as we near|as you near) (?:the |its )?(?:very )?)',
    SPOT = '(start|beginning|begin|end|ending|finish|goal|middle|center|centre|first half|second half|last half|halfway|half|(?:first|last|final) (?:part|bit|third|section|quarter|few turns))(?: of (?:the |my )?(?:map|track|road|drive|race|lap|course|route))?(?: line)?',
    STOPS = '(?!(?:and|but|or|with|then|the|a|only|just|no|get|gets|more|less|fewer|to|in|at|by|on|of|is|are|than|that|which|should|must|will|slowly|gradually)(?: |[,.!?]|$))',
    WORDY = '((?:' + STOPS + '[a-z]+ ){0,2}' + STOPS + '[a-z]+)';
  const MASS = new Set(['trees', 'bushes', 'flowers', 'grass', 'rocks', 'plants', 'lamp', 'fence', 'barrier', ...GROWS]);
  const spanOf = (p) => (/^(?:start|begin|beginning|first (?:part|bit|third|section|quarter|few turns))$/.test(p) ? [0, 0.33] : p == 'first half' ? [0, 0.5] : /^(?:middle|center|centre)$/.test(p) ? [0.33, 0.67] : /^(?:half|halfway)$/.test(p) ? [0.5, 0.5] : /half$/.test(p) ? [0.5, 1] : [0.67, 1]);
  function amounts(s, wish) {
    const list = (wish.amounts = []);
    s = s.replace(/ (?:a bit |a little |much |way |a lot )?(?:less|not (?:so|too|that|as)) (green|red|orange|yellow|blue|purple|brown|white|black|gr[ea]y|pink)(?= *(?:$|[,.!?]|and |but |please |pls ))/g, (all, c) => (wish.cannot.push({ key: 'colours', asked: 'less ' + c, nearest: 'name the colour or the land you want instead', own: true }), ' '));
    let lastNoun = null;
    // The last of the words that is a kind of thing: "big red trees" is trees.
    const kind = (w) => {
      const all = w.trim().split(' ');
      for (let i = 0; i < all.length; i++) {
        const m = lex.get(all.slice(i).join(' ')) ?? (i == all.length - 1 ? stem(all[i], 'en') : null);
        if (m?.t == 'thing' && !NO_LAND.has(m.k)) return (lastNoun = { key: m.k, word: all.slice(i).join(' ') });
      }
      return null;
    };
    const NO_LAND = new Set(['ground', 'sky', 'roofs', 'walls', 'mountains', 'hills', 'cliffs', 'water']);
    const put = (n, curve, said) => {
      const same = list.find((a) => a.key == n.key);
      if (same) (same.curve = same.curve.map(([at, v]) => [at, Math.min(v, shareAt(curve, at))]).concat(curve.map(([at, v]) => [at, Math.min(v, shareAt(same.curve, at))])).sort((a, b) => a[0] - b[0])), (same.said += ', ' + said);
      else list.push({ key: n.key, keys: kin(n.key), label: INFO[n.key].label, curve, said });
    };
    const flat = (from, to, inside, outside) => [...(from > 0 ? [[0, outside], [from, outside], [from + 0.02, inside]] : [[0, inside]]), ...(to < 1 ? [[to, inside], [to + 0.02, outside], [1, outside]] : [[1, inside]])];
    const name = { start: 'start', begin: 'start', beginning: 'start', ending: 'end', finish: 'finish', goal: 'finish', center: 'middle', centre: 'middle' },
      at = (p) => (/^half/.test(p) ? 'halfway' : (/half|third|part|bit|section|quarter|turns/.test(p) ? 'in the ' : p == 'middle' || p == 'center' || p == 'centre' ? 'in the ' : 'at the ') + (name[p] ?? p));
    const TIMES = '(?:way |much |a lot |a bit |only |then |just )*(?:fewer|less|few|not (?:so|as|that) many)(?: of (?:them|it|those))? ';
    const rules = [
      // "lots of trees at the start and fewer at the end"
      [WORDY + ' ' + PART + SPOT + ',? (?:and |but |with |then )*' + TIMES + PART + SPOT, (n, p, q) => few(n, q)],
      [WORDY + ' ' + PART + SPOT + ',? (?:and |but |with |then )*(?:none|no more|nothing)(?: of (?:them|it|those))? ' + PART + SPOT, (n, p, q) => put(n, flat(...spanOf(q), 0, 1), 'no ' + n.word + ' ' + at(q))],
      // "no more trees after the middle", "no trees past the first half", "the trees stop halfway"
      ['(?:(?:and |but )?(?:there (?:are|is|should be) )?(?:no|not any|dont want|without)(?: any)?(?: more)?) ' + WORDY + ' (?:after|past|beyond|from|once past)(?: the)?(?: (?:on|very))? ' + SPOT + '(?: on(?:wards?)?)?', (n, p) => cut(n, p)],
      ['(?:the )?' + WORDY + ' (?:should |must |will )?(?:stops?|ends?|disappears?|vanish(?:es)?|are gone|is gone) (?:(?:after|past|at|in|by|around|from)(?: the)? )?' + SPOT, (n, p) => cut(n, p)],
      ['(?:the )?' + WORDY + ' (?:until|till|up to)(?: the)? ' + SPOT, (n, p) => put(n, flat(0, Math.max(0.33, spanOf(p)[0]), 1, 0), 'no ' + n.word + ' from ' + (/^half/.test(p) ? 'halfway' : 'the ' + (name[p] ?? p)) + ' on')],
      ['(?:and |but )?no more ' + WORDY + ' ' + PART + SPOT, (n, p) => put(n, flat(...spanOf(p), 0, 1), 'no ' + n.word + ' ' + at(p))],
      // "trees get fewer near the end", "fewer and fewer trees"
      ['(?:the )?' + WORDY + ' (?:(?:should |must |will |to |that |slowly |gradually )*(?:gets?|getting|becomes?|becoming|grows?|growing|goes?) (?:(?:much|a lot|way|slowly|gradually|even) )?(?:less dense|less thick|less crowded|fewer|less|sparser|sparse|thinner|rarer|scarcer|rare)(?: (?:and|&) (?:fewer|less|sparser|thinner))?|(?:slowly |gradually )*(?:thin(?:s|ning)?|fad(?:e|es|ing)|d(?:ie|ies|ying)) out)(?: ' + PART + SPOT + ')?', (n, p) => fall(n, p)],
      ['(?:fewer and fewer|less and less|gradually (?:fewer|less)) ' + WORDY + '(?: ' + PART + SPOT + ')?', (n, p) => fall(n, p)],
      ['(?:the )?' + WORDY + ' (?:(?:should |must |will |to |that |slowly |gradually )*(?:gets?|getting|becomes?|becoming|grows?|growing) (?:(?:much|a lot|way|slowly|gradually|even) )?(?:more|denser|thicker)(?: (?:and|&) (?:more|denser|thicker))?)(?: ' + PART + SPOT + ')?', (n, p) => put(n, [[0, 0.15], [1, 1]], n.word + ' get more along the way')],
      ['more and more ' + WORDY + '(?: ' + PART + SPOT + ')?', (n, p) => put(n, [[0, 0.15], [1, 1]], 'more and more ' + n.word)],
      // "trees only at the start", "only at the start trees"
      [WORDY + ' (?:only|just|exclusively) ' + PART + SPOT, (n, p) => only(n, p)],
      [WORDY + ' ' + PART + SPOT + ' (?:only|and nowhere else)(?= *(?:$|[,.!?]|and |but ))', (n, p) => only(n, p)],
      ['(?:only|just) (?:put |have |place )?' + WORDY + ' ' + PART + SPOT, (n, p) => only(n, p)],
      ['(?:only|just) ' + PART + SPOT + ' (?:some |a few |the )?' + WORDY, (p, n) => only(n, p), true],
      // "fewer trees near the end", "at the end fewer trees", "trees, but fewer at the end"
      ['(?:way |much |a lot |a bit |slightly |only |just )*(?:fewer|less|not (?:so|as|that|too) (?:many|much)) (?:of the )?' + WORDY + ' ' + PART + SPOT, (n, p) => few(n, p)],
      [PART + SPOT + ' (?:there (?:are|should be) )?(?:way |much |a lot |a bit |slightly |only )*(?:fewer|less|not (?:so|as|that|too) many) ' + WORDY, (p, n) => few(n, p), true],
      ['(?:way |much |a lot |even )*more ' + WORDY + ' ' + PART + SPOT, (n, p) => put(n, flat(...spanOf(p), 1, 0.35), 'more ' + n.word + ' ' + at(p))],
      [', ?(?:and |but |with )?(?:way |much |a lot |a bit |only |then )*(?:fewer|less|not (?:so|as|that) many)(?: of (?:them|it|those))? ' + PART + SPOT, (p) => lastNoun && few(lastNoun, p), 'rest'],
      [' (?:and|but|with) (?:then |way |much |a lot |a bit |only )*(?:fewer|less|not (?:so|as|that) many)(?: of (?:them|it|those))? ' + PART + SPOT, (p) => lastNoun && few(lastNoun, p), 'rest'],
      [',? ?(?:and |but |with |then )*(?:none|no more)(?: of (?:them|it|those))? ' + PART + SPOT, (p) => lastNoun && put(lastNoun, flat(...spanOf(p), 0, 1), 'no ' + lastNoun.word + ' ' + at(p)), 'rest'],
      [',? ?(?:and |but |with |then )*(?:lots |a lot |way |much |even )*more(?: of (?:them|it|those))? ' + PART + SPOT, (p) => lastNoun && put(lastNoun, flat(...spanOf(p), 1, 0.35), 'more ' + lastNoun.word + ' ' + at(p)), 'rest'],
    ];
    const cut = (n, p) => {
        const [a, b] = spanOf(p),
          from = b < 1 && !/half/.test(p) && a == 0 ? b : /^(?:middle|center|centre)$/.test(p) ? 0.5 : p == 'first half' ? 0.5 : a;
        put(n, flat(from, 1, 0, 1), 'no ' + n.word + ' ' + (from == 0.5 ? 'after the middle' : from < 0.5 ? 'after the start' : at(p)));
      },
      fall = (n, p) => {
        const a = p ? spanOf(p)[0] : 0;
        put(n, a > 0.3 ? [[0, 1], [a - 0.25, 1], [Math.min(1, a + 0.12), 0.25], [1, 0.1]] : [[0, 1], [0.1, 1], [1, 0.05]], n.word + ' get fewer ' + (p && a > 0.3 ? (/^half/.test(p) ? 'from halfway on' : 'towards the ' + (name[p] ?? p)) : 'along the way'));
      },
      few = (n, p) => put(n, flat(...spanOf(p), 0.2, 1), 'fewer ' + n.word + ' ' + at(p)),
      only = (n, p) => {
        put(n, flat(...spanOf(p), 1, 0), n.word + ' only ' + at(p));
        // (What is built is looked for there from the start on: its words stay.)
        return !MASS.has(n.key) || null;
      };
    for (const [from, does, turned] of rules)
      s = s.replace(new RegExp('(?<= )' + from.replace(/^, \?/, ',? ?') + '(?= |[,.!?]|$)', 'g'), (all, ...g) => {
        const [a, b] = g,
          offset = g.find((v) => typeof v == 'number');
        if (turned == 'rest') {
          // Of what was named last before these words.
          const before = s.slice(0, offset).replace(/[,.!?]/g, ' ').trim().split(/ +/);
          lastNoun = null;
          for (let i = before.length; i-- && !lastNoun; ) kind(before[i]);
          return does(a) === undefined && lastNoun ? ' ' : all;
        }
        const n = kind(turned ? b : a);
        if (!n) return all;
        if ((turned ? does(a, n) : does(n, b, g[2])) === true) return all.replace(/\b(?:only|just) /, ' ');
        return ' ' + (turned ? b : a) + ' ';
      });
    return s;
  }
  const shareAt = (curve, at) => {
    for (let i = 1; i < curve.length; i++) {
      const [a, v] = curve[i - 1],
        [b, w] = curve[i];
      if (at <= b) return b > a ? v + (w - v) * clamp01((at - a) / (b - a)) : w;
    }
    return curve[curve.length - 1][1];
  };
  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  // The kinds a word stands for.
  const kin = (k) => uniq([k, ...(k == 'house' ? HOMES : k == 'village' ? HOMES : k == 'trees' ? GROWS.filter((g) => g != 'cacti') : k == 'plants' ? ['trees', 'bushes', 'flowers', ...GROWS] : k == 'lights' ? ['lamp', 'neon'] : k == 'animals' ? BEASTS : [])]);

  function tokens(text, wish) {
    let s = ' ' + slips(clean(plainText(text, wish)), wish.fixed) + ' ';
    // Slips of the pen first, so that names of several words and turns of phrase are found too.
    const all = uniq(s.match(/[a-z]+/g) ?? []).filter((w) => w.length > 3),
      lost = all.filter((w) => !inNames.has(w) && !known(w)),
      meant = lost.filter((w) => nearest(w)),
      junk = lost.length > 2 && meant.length * 2 < lost.length && !all.some((w) => lookUp(w, 'de'));
    s = s.replace(/[a-z]+\d*/g, (w) => {
      if (junk && lost.includes(w) && lex.get(nearest(w))?.t != 'thing') return w;
      if (w.length < 3 || inNames.has(w) || known(w)) return w;
      if (joined.has(w)) return joined.get(w);
      const f = w.length > 3 ? nearest(w) : threeOf(w);
      if (!f) return w;
      // ("piramids" are several.)
      const all = /[^s]s$/.test(w) && !f.endsWith('s') && lex.get(f)?.t == 'thing' && typos(w.slice(0, -1), f, 2) <= typos(w, f, 2) && stem(f + 's', 'en')?.k == lex.get(f).k ? f + 's' : f;
      wish.fixed.push([w, all]);
      return all;
    });
    const lang = (wish.language = language(s.match(/[a-z]+/g) ?? []));
    if (lang != 'en') s = s.replace(/[a-z]+/g, (w) => (Object.hasOwn(ONLY[lang], w) ? ONLY[lang][w] : w));
    if (lang == 'es') s = s.replace(/\bal fondo\b/g, 'in the background');
    if (lang == 'de') s = s.replace(/\bim hintergrund\b/g, 'in the background').replace(/\bin mitte\b/g, 'in the middle').replace(/ (ende|ziel)\b/g, ' at the end').replace(/ anfang\b/g, ' at the start');
    if (lang == 'pt') s = s.replace(/ (?:final|fim)\b/g, ' at the end').replace(/ (?:inicio|comeco)\b/g, ' at the start').replace(/ meio\b/g, ' in the middle').replace(/ fundo\b/g, ' in the background');
    // Known in another language only ("volcanoe" has a German ending): a slip after all.
    s = s.replace(/[a-z]{5,}/g, (w) => {
      if (inNames.has(w) || PLAIN.has(w) || COMMON.has(w) || MANY.has(w) || BIG.has(w) || FEW.has(w) || SMALL.has(w) || NOT.has(w) || Object.hasOwn(NUMBERS, w) || lookUp(w, lang) || !lookUp(w, 'de')) return w;
      const f = nearest(w);
      if (!f) return w;
      wish.fixed.push([w, f]);
      return f;
    });
    s = asides(amounts(s, wish), wish);
    // A name of ours is never taken apart by a turn of phrase.
    for (const [from, to] of TURNS) s = s.replace(from, to);
    const list = (s.match(/@>?[a-z]+|\d+|[a-z]+\d*|[,.!?]/g) ?? []).flatMap((w) => (/^[a-z]+\d+$/.test(w) && !inNames.has(w) ? w.match(/[a-z]+|\d+/g) : w)),
      out = [];
    const read1 = (w, raw) => {
      if (w[0] == '@') return out.push({ t: /^@(then|same|bit|most|max|canopy|clear|tight|huge|less|offs|offe|modest|gentle)$/.test(w) ? w.slice(1) : w.startsWith('@side') ? 'side' : w[1] == '>' ? 'from' : 'at', where: w.replace(/^@>?/, '') });
      if (w == ',') return out.push({ t: 'comma' });
      if (/[.!?]/.test(w)) return out.push({ t: 'stop' });
      return false;
    };
    for (let i = 0; i < list.length; i++) {
      const w = list[i];
      if (/^[@,.!?]/.test(w)) {
        read1(w);
        continue;
      }
      let hit = null;
      for (let n = Math.min(longest, list.length - i); n > 1 && !hit; n--) {
        const p = list.slice(i, i + n).join(' '),
          m = lex.get(p) ?? (p.endsWith('s') ? lex.get(p.slice(0, -1)) ?? (p.endsWith('es') ? lex.get(p.slice(0, -2)) : null) : null);
        if (m) (hit = { ...m, raw: p }), (i += n - 1);
      }
      if (hit) {
        out.push(hit);
        continue;
      }
      if (w == 'and' || w == 'or' || w == 'but' || w == 'with' || w == 'only' || w == 'just') out.push({ t: w });
      else if (w == 'instead') list[i + 1] == 'of' ? (out.push({ t: 'not' }), i++) : 0;
      else if (/^\d+$/.test(w)) out.push(+w ? { t: 'n', n: +w, raw: w } : { t: 'not' });
      else if (Object.hasOwn(NUMBERS, w) && !lex.has(w)) out.push(NUMBERS[w] >= 1 ? { t: 'n', n: NUMBERS[w], raw: w } : { t: 'plain', raw: w });
      else if (NOT.has(w)) out.push({ t: 'not' });
      else if (w == 'everywhere') out.push({ t: 'everywhere' });
      else if (MANY.has(w)) out.push({ t: 'size', size: 1, n: 0, raw: w });
      else if (w == 'little' && !littleOf(list, i)) out.push({ t: 'size', size: -1, small: true, raw: 'small' });
      else if (FEW.has(w)) out.push({ t: 'size', size: -1, raw: w, few: true });
      else if (BIG.has(w)) out.push({ t: 'size', size: 1, big: true, raw: w });
      else if (SMALL.has(w)) out.push({ t: 'size', size: -1, small: true, raw: w });
      else {
        const f = PLAIN.has(w) && !lex.has(w) ? null : lookUp(w, lang);
        if (!f) out.push({ t: PLAIN.has(w) ? 'plain' : 'unknown', raw: w });
        else {
          if (f.also) out.push({ ...f.also, raw: w });
          out.push({ ...f.m, raw: w });
        }
      }
    }
    return out;
  }

  // "little water" is not much of it, "a cozy little village" and "little huts" are small ones.
  const littleOf = (list, i) => /^(water|snow|ice|sand|grass|traffic|deco|decoration|stuff|vegetation|greenery|forest|rain|wood|light|scenery|detail|neon|flowers|trees|plants|nature|space|shade|colou?r)$/.test(list.slice(i + 1).find((w) => !COLOUR[w] && !PLAIN.has(w)) ?? '') && !/^(a|the|my|this|cute|cozy|cosy|nice)$/.test(list[i - 1] ?? '');

  // ==== from tokens to the wish =======================================================================================
  const ANYBUILT = /building|edificio|batiment|predio|edificac/,
    PAINTS = new Set(['roofs', 'walls', 'house', 'village', 'trees', 'castle', 'tower', 'church', 'manor', 'inn', 'barn', 'ground', 'pines', 'palms', 'rocks', 'cliffs', 'suspension', 'bridge', 'row', 'skyscraper', 'lighthouse', 'windmill', 'flowers', 'temple', 'pagoda', 'water', 'mountains', 'hills', 'lights', 'neon', 'flags', 'woodhouses', 'stonehouses', 'crystals', 'mushrooms', 'balloons', 'clocktower', 'lattice']);
  // Of these one stands on a map, two or more when he says so.
  const SINGLES = new Set(words('windmill lighthouse castle pyramid temple pagoda tower church barn obelisk torii aqueduct clocktower watertower turbine'));
  // What a second climate brings into the land of the first: things, and a colour.
  // Of small things and of what grows there may be many when a number was typed.
  const MANYMAY = new Set([...GROWS, ...words('trees rocks bushes xmastree flowers lamp graves pumpkins crystals tyres container snowman')]);
  const WHOLE = new Set(['modest', 'varied', 'detailed']); // said of the map, never of a part of it
  const MIX = { desert: ['dunes cacti rocks', 3], winter: ['snowcaps iceberg', 2], autumn: ['maples', 34], meadow: ['trees flowers', 36], spring: ['blossom flowers', 39], barewinter: ['deadtrees', 1] };
  // What makes a land of a country, and what a city of it.
  const RURAL = words('countryside farm forest jungle nature western desert savanna canyonland mountainroad swamp beach garden'),
    OF_LAND = words('mountains hills cliffs mesa rockarch cacti dunes trees pines palms species deadtrees crops barn windmill flat waterfall village volcano rocks snowcaps camp').concat(BEASTS),
    URBAN = words('skyscraper midrise shops neon signs street narrow vehicles casino hotel');
  // Words for the ground itself.
  const GROUND = /^(grass|grassy|cesped|hierba|gras|herbe|snow|snowy|nieve|neige|schnee|neve|sand|sandy|arena|sable|areia)$/;
  // Places one thinks of with a dark sky.
  const DARK = words('rainbowroad space upsidedown');
  const NOTHING = /^(?:(?:please|pls|just|absolutely|literally|really|simply|i|we|want|need|would|like|to|see|make|it|leave|have|put|place|build|add|give|me|there|should|be|with) )*(?:nothing|(?:no|zero|without|(?:i |we )?(?:dont|do not) (?:want|need|add|put|build|place|make)|remove|delete|clear|take away)(?: any| all| the| all the)* (?:scenery|scenary|decorations?|decos?|decorating|stuff|things?|objects?|anything|everything))(?: (?:at all|please|pls|here|there|on it|on the map|on the track|on my track|around|around it|around the track|around the road|beside the road|whatsoever|zero|nada|just the road|just the track))*[ .!,]*$/;
  const GREAT = words('castle church tower pagoda temple lighthouse windmill manor');
  const whereIs = (at) => (at < 0.2 ? 'start' : at < 0.8 ? 'middle' : 'end');
  const single = (w) => ({ cacti: 'cactus', 'bare trees': 'bare tree' })[w] ?? w.replace(/ies$/, 'y').replace(/(^| )(\w+[^s])s$/, '$1$2');
  const several = (w) => (/(s|x|cacti|deer|snowmen|water|snow|ground|sheep|bamboo|bison|land|lava|sea|vegetation|blossom|wood)$/.test(w) ? w : /[^aeiou]y$/.test(w) ? w.slice(0, -1) + 'ies' : /(ch|sh)$/.test(w) ? w + 'es' : w + 's'),
    PEEL = /^(giant|big|small|tall|huge) /;
  const WATER = { lake: 'lake loch lago lac teich lagoa', pond: 'pond puddle', river: 'river stream creek arroyo riviere fleuve fluss flusse rio river', sea: 'sea wave ocean bay lagoon laguna' },
    waterOf = (raw) => Object.keys(WATER).find((k) => WATER[k].split(' ').includes(String(raw).replace(/s$/, ''))) ?? null,
    HINT = { flowers: 'meadow', blossom: 'meadow', bamboo: 'meadow', vines: 'meadow', iceberg: 'winter', igloo: 'winter', snowman: 'winter', maples: 'autumn', pumpkins: 'autumn', crops: 'meadow', dunes: 'desert', cacti: 'desert', mesa: 'desert' }; // a season nobody named, from what only grows or stands there

  function read(text) {
    const wish = {
      // as it always was
      want: new Map(), no: new Set(), theme: null, look: null, ruin: null, kind: null, only: false, heard: [], missed: [],
      // new
      place: null, title: null, style: null, city: null, isCity: false, must: [], avoid: [], sections: [], moods: [], colours: { all: [], ground: null, trees: null, roofs: null, walls: [], accents: [] }, plants: [], water: null, land: null, trees: null, amount: null, light: false, free: false,
      fixed: [], aside: [], cannot: [], unknown: null, language: 'en', reading: '',
    };
    // "Nothing", "no scenery": then nothing is built.
    if (NOTHING.test(clean(plainText(text, {})))) {
      wish.empty = true;
      wish.heard.push('nothing');
      wish.reading = 'Nothing: no scenery is built';
      return wish;
    }
    const T = tokens(text, wish);
    if (!T.length) {
      if (String(text ?? '').trim()) wish.reading = wish.aside.length ? ONLY_DECO : 'Your choice left open: a scene that suits the track';
      answer(wish);
      return wish;
    }

    // ---- 1. what each word belongs to ----
    const items = []; // {t, k, no, n, size, colours, few, big, group, part, where, joined, share, raw}
    let not = false,
      group = 0,
      part = 0, // counts the "then"
      where = null, // of what follows
      chain = false, // "at the start with a, b and c"
      last = null, // where the last group that was told a place is
      n = null,
      size = 0,
      big = null,
      bigWord = null,
      share = null,
      colours = [],
      all = false,
      off = false, // inside "no trees near the road"
      side = null, // what follows stands on that side of the road
      max = false,
      since = 0, // things named since the last "no"
      glue = null, // how this group hangs on the one before
      begun = false;
    const noColours = [];
    const inGroup = () => items.filter((q) => q.group == group);
    const drop = () => ((n = null), (size = 0), (big = null), (bigWord = null), (share = null), (max = false));
    const paint = () => {
      // Colours nobody took: "trees red", "the ground black", or the whole map.
      if (!colours.length) return;
      const here = inGroup().filter((q) => q.t == 'thing'),
        to = here[here.length - 1];
      if (to && !to.colours.length && !all) to.colours = colours;
      else if (not) noColours.push(...colours);
      else wish.colours.all.push(...colours), (wish.colours.whole ||= all || !T.some((q) => ['thing', 'place', 'at', 'from'].includes(q.t))), wish.heard.push(colours.map((c) => c.k).join(' and '));
      colours = [];
    };
    const next = (how, keep) => {
      if (!keep) paint();
      drop();
      all = false;
      group++;
      glue = how;
    };
    // Whether "no a, b or c" goes on after this comma.
    const listOfNo = (i) => {
      for (let j = i + 1, nouns = 0; j < T.length; j++) {
        const t = T[j].t;
        if (t == 'or') return nouns > 0;
        if (t == 'thing' || t == 'place') nouns++;
        else if (t == 'comma') {
          if (!nouns) return false;
          nouns = 0;
        } else if (t != 'plain' && t != 'colour') return false;
      }
      return false;
    };
    const take = (x) => {
      const it = { ...x, no: not, off, side, max: max && n > 0, n, size, big, bigWord, share, colours: [], group, part, glue, where, joined: items.length && items[items.length - 1].group == group ? items[items.length - 1] : null };
      if (colours.length) {
        if (x.t == 'thing') (it.colours = colours), (colours = []);
        else if (x.t == 'place' && (PLACES[x.k].group == 'season' || (PLACES[x.k].kind && PLACES[x.k].group != 'mood'))) (it.colours = colours), (colours = []);
      }
      items.push(it);
      since++;
      const thing = T[x.i + 1]?.t == 'colour' ? T[x.i + 2] : T[x.i + 1];
      if (x.t == 'place' && x.i != null && (size || n > 0) && thing?.t == 'thing') (it.n = it.big = it.bigWord = null), (it.size = 0);
      else drop();
      begun = true;
    };
    const real = (i) => {
      while (T[i]?.t == 'plain') i++;
      return i;
    };
    // The things named last, for a place in the drive told after them ("a castle, but only at the end").
    const lastThings = () => {
      const g = items.filter((q) => q.group < group && !q.no).pop();
      return g ? items.filter((q) => q.group == g.group && !q.no) : [];
    };
    for (let i = 0; i < T.length; i++) {
      const x = T[i];
      switch (x.t) {
        case 'clear':
        case 'tight': {
          const here = inGroup().filter((q) => q.t == 'thing' && !q.no);
          for (const q of here) q.clear = x.t == 'clear';
          if (x.t == 'clear') (wish.clear = 6), (wish.clearOf ??= []).push(...here.map((q) => q.k));
          else wish.clear ??= 0;
          not = false;
          break;
        }
        case 'gentle':
          (wish.gentle = true), (not = false);
          break;
        case 'canopy':
          (wish.canopy = true), (not = false);
          break;
        case 'offs':
          if (inGroup().length) next('comma');
          (off = true), (not = false);
          break;
        case 'offe':
          (off = false), (wish.clear = 6);
          next('comma');
          break;
        case 'huge':
        case 'less': {
          const q = inGroup().filter((o) => o.t == 'thing').pop(),
            s = x.t == 'huge' ? 1 : -1;
          if (q) (q.size = s), (q.big = s > 0 ? 'big' : 'small');
          else (size = s), (big = s > 0 ? 'big' : 'small');
          break;
        }
        case 'modest':
          items.push({ t: 'place', k: 'modest', raw: 'modest', no: false, n: null, size: 0, colours: [], group: ++group, part, glue: 'comma', where: null, joined: null });
          group++;
          not = false;
          break;
        case 'side': {
          const v = { one: 'one', other: 'other' }[x.where.slice(4)] ?? x.where.slice(4),
            here = inGroup().filter((q) => q.t == 'thing' || PLACES[q.k].group != 'mood');
          if (here.length) for (const q of here) q.side = v;
          else side = v;
          break;
        }
        case 'max':
          max = true;
          break;
        case 'comma':
          if (not && listOfNo(i)) {
            next('or');
            break;
          }
          if (colours.length && !inGroup().length && T[i + 1]?.t == 'colour') break;
          next('comma');
          not = false;
          if (chain) where = null;
          chain = false;
          if (inGroup().length || items[items.length - 1]?.side == side) side = null;
          break;
        case 'stop':
          next('stop');
          side = null;
          (not = false), (where = null), (chain = false);
          break;
        case 'but':
          next('but');
          side = null;
          (not = false), (where = null), (chain = false);
          break;
        case 'and':
        case 'or':
          // "red and white houses", "forest orange and red leaves"
          if (colours.length && (!inGroup().length || (T[i + 1]?.t == 'colour' && T.slice(i + 2, i + 5).some((q) => q.t == 'thing')))) {
            if (inGroup().length) next(x.t, true);
            break;
          }
          if (!inGroup().length && !colours.length) break;
          next(x.t, false);
          // "no trees and a lake": an article after "and" starts something that is wanted again.
          if (not && x.t == 'and' && (T[i + 1]?.t == 'size' || T[i + 1]?.t == 'n' || T[i + 1]?.t == 'with' || T[i + 1]?.t == 'only' || (T[i + 1]?.t == 'plain' && /^(a|an|the|some|put|make|add|have|un|una|une|ein|eine|um|uma)$/.test(T[i + 1].raw)))) not = false;
          if (T[i + 1]?.t == 'at' || T[i + 1]?.t == 'from') where = null;
          if (T[i + 1]?.t == 'side') side = null;
          break;
        case 'with':
          next('with');
          not = false;
          if (last?.group == group - 1) (where = last.where), (chain = true);
          break;
        case 'then':
          if (begun) next('then'), part++;
          (not = false), (where = null), (chain = false);
          break;
        case 'from':
          if (inGroup().length) next('then');
          if (begun) part++;
          (where = x.where), (last = { group, where }), (chain = false), (not = false);
          break;
        case 'same':
          if (last) for (const q of items) if (q.group > last.group) q.where ??= last.where;
          break;
        case 'at': {
          const here = inGroup();
          if (here.length || colours.length) {
            for (const q of here) q.where = x.where;
            last = { group, where: x.where };
            // "sand and water at the start": two things that hang together only when nothing else is told of the first.
            const prev = items.filter((q) => q.group == group - 1);
            if (glue == 'and' && prev.length && !prev[0].where && prev.every((q) => q.t == 'thing') && here.every((q) => q.t == 'thing') && prev[0].glue != 'with' && x.where != 'back' && !items.some((q) => q.group < group - 1)) for (const q of prev) q.where = x.where;
          } else {
            // "castle, but only at the end": nothing follows it, so it is said of what came before.
            const after = T[real(i + 1)]?.t,
              prev = after == 'only' && ['thing', 'place'].includes(T[real(real(i + 1) + 1)]?.t) ? [] : lastThings();
            if (prev.length && prev.some((q) => !q.where) && (after == null || ['comma', 'stop', 'but', 'and', 'only'].includes(after))) {
              for (const q of prev) q.where = x.where;
              last = { group: prev[0].group, where: x.where };
              where = null;
            } else (where = x.where), (last = { group, where });
          }
          break;
        }
        case 'not': {
          // "not at the start": that part of the drive is refused, not the thing.
          const j = real(i + 1);
          if (T[j]?.t == 'at' && T[j].where != 'back' && ['comma', 'stop', 'but', 'and', 'only', undefined].includes(T[real(j + 1)]?.t)) {
            const to = inGroup().filter((q) => !q.no);
            for (const q of to.length ? to : lastThings()) (q.notAt ??= []).push(T[j].where);
            i = j;
            break;
          }
          if (inGroup().length) next('not');
          since = 0;
          drop();
          colours = [];
          not = true;
          break;
        }
        case 'just': // "no dinosaurs, just mammoths"
          if (not) (not = false), (wish.only = true);
          break;
        case 'only':
          if (not && since) {
            next('but');
            (not = false), (wish.only = true);
            break;
          }
          if (T[i + 1]?.t == 'at' || T[i - 1]?.t == 'at' || (T[i + 1]?.raw == 'a' && T[i + 2]?.size < 0)) break; // only at the end
          if (T[i + 1]?.t == 'n' || (T[i + 1]?.t == 'size' && T[i + 1].size < 0) || (T[i + 1]?.t == 'plain' && /^(a|an)$/.test(T[i + 1].raw) && items.length)) break; // only one, only a few
          not = false;
          wish.only = true;
          break;
        case 'most':
          share = 'most';
          break;
        case 'bit':
          (share = 'bit'), (size = -1);
          break;
        case 'n':
          n = x.n;
          break;
        case 'size':
          if (not && (x.n === 0 || x.few)) not = false; // "no trees lots of rocks"
          (size = x.size), (big = x.big ? 'big' : x.small ? 'small' : big);
          if (x.big || x.small) bigWord = x.raw;
          if (x.n === 0 && n == null) n = 0; // as many as there is room for
          break;
        case 'everywhere': {
          const q = inGroup().filter((o) => o.t == 'thing').pop();
          if (q && !q.no) (q.size = 1), (q.n = 0);
          break;
        }
        case 'colour': {
          // "green hills" is a summer land, "green trees" a colour. A colour before a thing that takes one, or after it.
          const ahead = T.slice(i + 1, i + 5).find((q) => q.t != 'plain' && q.t != 'colour' && q.t != 'and' && q.t != 'size');
          if (x.k == 'green' && !(['and', 'comma'].includes(T[i + 1]?.t) && T[i + 2]?.t == 'colour' && T.some((q) => q.t == 'place' && FEASTS[q.k])) && !(ahead?.t == 'thing' && PAINTS.has(ahead.k) && !['hills', 'mountains', 'ground'].includes(ahead.k)) && !inGroup().length && !colours.length && !not) take({ t: 'place', k: 'meadow', raw: 'green' });
          else if (T[i + 1]?.t == 'plain' && /^(road|track|asphalt|strasse|carretera|route)s?$/.test(T[i + 1].raw) && !not) (wish.colours.road = x.c), i++;
          else colours.push(x);
          break;
        }
        case 'plain':
          // "no trees, add rocks", "instead of trees use rocks"
          if (not && since && /^(use|using|put|add|give|make|have|want|get|build|place|show|usa|pon|mach|mets)$/.test(x.raw)) next('but'), (not = false);
          // "no neon in tokyo", "no snow on the mountains": the place is wanted.
          if (not && since && /^(in|at|on|near|by|around|for|inside|within|beside|en|im|dans|em|auf|bei|sur|na|over)$/.test(x.raw)) {
            const q = T[real(i + 1)],
              far = T.slice(i + 1, i + 4).find((o) => o.t != 'plain' && o.t != 'colour' && o.t != 'size');
            if ((q?.t == 'place' || (far ?? q)?.t == 'place' || ['mountains', 'hills', 'water', 'canal', 'beach', 'cliffs', 'island', 'street', 'village', 'trees'].includes((far ?? q)?.k)) && far) next('in'), (not = false);
          }
          if (/^(everything|all|whole|map|world|theme|themed|vibe|colors|entire|aesthetic|scene)$/.test(x.raw)) all = true;
          if (x.raw == 'surprise' || x.raw == 'anything' || x.raw == 'whatever') wish.free = true;
          break;
        case 'unknown':
          if (x.raw.length > 1) wish.missed.push(x.raw);
          x.i = i;
          break;
        default:
          x.i = i;
          // "No presents christmas": the name of a holiday ends what is refused before it. ("No halloween and christmas" refuses both.)
          if (not && since && x.t == 'place' && FEASTS[x.k]) {
            const was = items[items.length - 1];
            if (!['and', 'or', 'comma'].includes(T[i - 1]?.t) || !(FEASTS[was.k] || items.some((q) => !q.no && FEASTS[q.k]))) next('but'), (not = false), (where = null);
          }
          take(x);
      }
    }
    paint();

    // ---- 2. words that change each other ----
    const said = (k, no = false) => items.find((q) => q.k == k && q.no == no);
    const near = (a, b) => a && b && Math.abs(items.indexOf(a) - items.indexOf(b)) == 1 && a.group == b.group;
    const wanted = (f) => items.filter((q) => !q.no && !q.off && !q.gone && f(q)),
      isPlace = (q, ...g) => q.t == 'place' && (!g.length || g.includes(PLACES[q.k].group));
    // (A dragon of a feast is one of paper, no monster.)
    if (items.some((q) => !q.no && FEASTS[q.k] && FEASTS[q.k][0] != 'halloween')) for (const q of items) if (q.k == 'dragon') q.k = 'paperdragon';
    // "A giant tree" of a Christmas is the Christmas tree.
    if (items.some((q) => !q.no && FEASTS[q.k]?.[0] == 'christmas')) for (const q of items) if (q.k == 'trees' && !q.no && q.big == 'big' && !/s$/.test(q.raw ?? '')) (q.k = 'xmastree'), (q.said = 'big tree');
    // A holiday that is not to frighten anybody: nothing spooky is wanted.
    if (wish.gentle) for (const q of items) if (q.k == 'spooky' || q.k == 'abandoned') q.gone = true;
    // Landmarks: the thing alone where it is refused or another place is told of, else the city and the thing.
    for (const q of items.slice()) {
      if (!q.land) continue;
      const { k, label } = q.land,
        kin = (o) => PLACES[q.k].family.has(o.k) || PLACES[o.k].family.has(q.k);
      const other = wanted((o) => o != q && (isPlace(o, 'named', 'kind') || o.k == 'desert') && !(o.land && o.k == q.k)); // (Mount Fuji in spring is Mount Fuji still)
      if (q.no) Object.assign(q, { t: 'thing', k: k || 'landmark', said: label, big: null, colours: [] });
      else if (k && other.some((o) => !kin(o))) Object.assign(q, { t: 'thing', k, said: label, raw: null });
      else if (k && q.where && !other.length) items.push({ ...q, where: null }), Object.assign(q, { t: 'thing', k, said: label, raw: null });
      else if (k && PLACES[q.k].must.some((m) => m.key == k)) items.push({ ...q, t: 'thing', k, said: k == 'mountains' ? null : label, raw: null, land: null, colours: [] });
    }
    // The same place asked for and refused: it was one thing of it that is not wanted.
    for (const q of items) if (q.no && isPlace(q, 'named') && wanted((o) => o.k == q.k).length) q.gone = true;
    // Snow refused, winter wanted: the cold without the snow.
    const SNOWY = /snow|^ic|frozen|frost|niev|neig|schnee|neve|^eis|gel|hielo|glace|nevad/;
    if (items.some((q) => q.no && q.k == 'winter' && SNOWY.test(q.raw)) && wanted((q) => q.k == 'winter').length) {
      const cold = wanted((q) => q.k == 'winter' && !SNOWY.test(q.raw));
      if (cold.length) for (const q of cold) q.k = 'barewinter';
      else for (const q of items) if (q.no && q.k == 'winter' && /^ic|gel|eis|hielo|glace/.test(q.raw)) (q.t = 'thing'), (q.k = 'iceberg'), (q.said = 'ice');
    }
    // What the player describes beats what a place brings by itself: America with canyons is no New York, the countryside of
    // Tokyo no city.
    for (const q of wanted((q) => isPlace(q, 'named') && PLACES[q.k].kind == 'city' && !q.land)) {
      const here = wanted((o) => o != q && o.part == q.part && o.where != 'back'),
        rural = here.filter((o) => isPlace(o, 'kind', 'season') && RURAL.includes(o.k));
      if (here.some((o) => (o.t == 'thing' && URBAN.includes(o.k)) || (isPlace(o, 'kind') && PLACES[o.k].kind == 'city'))) continue;
      if (PLACES[q.k + '*']) {
        if (rural.length || here.some((o) => o.t == 'thing' && OF_LAND.includes(o.k))) q.k += '*';
      } else if (rural.some((o) => o.group == q.group && PLACES[o.k].group == 'kind')) {
        const up = PLACES[q.k].up.find((u) => PLACES[u].kind != 'city');
        up ? (q.k = up) : (q.gone = true);
      }
    }
    // "The shire from lord of the rings": the one place, not the whole book.
    for (const q of wanted((q) => isPlace(q, 'named') && q.i > 1)) {
      const o = wanted((o) => isPlace(o, 'named') && o != q && o.i < q.i).pop();
      if (o && o.k != q.k && T.slice(o.i + 1, q.i).every((t) => t.t == 'plain') && T.slice(o.i + 1, q.i).some((t) => /^(from|of|in)$/.test(t.raw))) q.gone = true;
    }
    // Skyscrapers or neon signs and no place or land named: a city.
    const high = wanted((q) => q.t == 'thing' && ['skyscraper', 'neon'].includes(q.k) && !q.where && !q.part && !(q.n > 0)),
      noCity = items.some((q) => q.no && (isPlace(q, 'kind') || q.k == 'street'));
    if (high.length && !noCity && !wanted((q) => isPlace(q, 'named', 'kind') || (q.t == 'thing' && OF_LAND.includes(q.k))).length) items.push({ ...high[0], t: 'place', k: high.some((q) => q.k == 'neon') ? 'cyberpunk' : 'city', raw: 'city', n: null, size: 0, colours: [], filled: true });
    const cityAsked = wanted((q) => isPlace(q) && PLACES[q.k].kind == 'city');
    if (cityAsked.length) {
      const named = cityAsked.filter((q) => isPlace(q, 'named')),
        low = items.some((q) => q.no && (q.k == 'skyscraper' || (q.k == 'tower' && !q.land))),
        homes = wanted((q) => q.t == 'thing' && HOMES.includes(q.k) && !ANYBUILT.test(q.raw ?? '') && !q.where),
        flat = wanted((q) => q.k == 'house' && ANYBUILT.test(q.raw ?? '') && q.big == 'small'),
        tall = wanted((q) => q.k == 'skyscraper' || (q.k == 'house' && q.big == 'big'));
      // A city of small houses is a town of our own houses, not towers.
      if (!tall.length && !cityAsked.some((q) => q.where || q.part) && ((low && homes.length) || flat.length || homes.some((q) => q.big == 'small' || (wish.only && wanted((o) => o.t == 'thing').every((o) => HOMES.includes(o.k)))))) {
        wish.lowTown = true;
        for (const q of cityAsked) if (q.k == 'city') q.k = 'smallcity';
        for (const q of flat) q.said = 'low buildings';
      } else if (!homes.length || !low)
        for (const q of wanted((q) => q.k == 'house' && ANYBUILT.test(q.raw ?? ''))) {
          // "buildings" of a city are its own, not a wish for cottages.
          const many = q.size > 0 || q.n === 0;
          q.k = low ? 'midrise' : q.big == 'big' || (many && !q.colours.length) ? 'skyscraper' : 'midrise';
          q.said = (many ? 'many ' : '') + q.colours.map((c) => c.k + ' ').join('') + (q.big == 'big' ? 'tall ' : '') + 'buildings';
          if (q.big == 'big') q.big = null;
        }
      // "at most 2 towers" in a city means its high ones.
      for (const q of wanted((q) => q.k == 'tower' && (q.max || (q.n && !named.length)))) (q.k = 'skyscraper'), (q.said = (q.max ? 'at most ' : '') + q.n + (q.n > 1 ? ' towers' : ' tower')), (q.size = -1);
      // "the city of Paris", "a city like Tokyo": one city, and nothing of the plain modern one in it.
      for (const q of cityAsked) if (q.k == 'city' && wanted((o) => isPlace(o, 'named') && o.part == q.part && o.where == q.where && (PLACES[o.k].family.has('city') || PLACES[o.k].family.has('lowcity'))).length) q.gone = true;
      for (const q of wanted((q) => q.k == 'apocalypse')) q.k = 'deadcity';
      if (wanted((q) => q.k == 'deadcity').length) for (const q of cityAsked) if (q.k == 'city') q.gone = true;
    }
    // Everything in turn, when no land is named.
    if (wanted((q) => q.k == 'varied').length && !wanted((q) => isPlace(q, 'named', 'kind', 'season') || (q.where && q.where != 'back')).length) {
      const refused = new Set(items.filter((q) => q.no).map((q) => q.k)),
        parts = [['countryside'], ['canyonland', 'desert'], ['forest', 'autumn'], ['alps', 'winter']].filter((l) => !l.some((k) => refused.has(k))).map((l) => l.filter((k) => !(k == 'forest' && refused.has('trees'))));
      parts.forEach((l, p) => {
        for (const k of l) items.push({ t: 'place', k, raw: k, no: false, n: null, size: 0, colours: [], group: group + 1 + p, part: 100 + p, glue: 'then', where: null, joined: null, slotAt: p / (parts.length - 1), filled: true });
      });
    }
    // A volcano and nothing else: its whole land.
    const fireMountain = wanted((q) => q.k == 'volcano' && !q.where && !q.side && q.t == 'thing');
    if (fireMountain.length && !wanted((q) => isPlace(q, 'named', 'kind', 'season')).length) items.push({ ...fireMountain[0], t: 'place', k: 'volcanoland', colours: [], filled: true });
    // So many trees that the sky is hidden.
    if (wish.canopy && !items.some((q) => q.no && q.k == 'trees')) {
      const wood = wanted((q) => q.t == 'thing' && (q.k == 'trees' || GROWS.includes(q.k)))[0];
      if (wood) (wood.size = 1), (wood.n ??= 0);
      else items.push({ t: 'thing', k: 'trees', raw: 'trees', no: false, n: 0, size: 1, colours: [], group: ++group, part, glue: 'comma', where: null, joined: null });
    } else wish.canopy = false;
    // Sweets and nothing else: their whole land.
    const sweets = wanted((q) => q.k == 'candy' && q.t == 'thing' && !q.where && !q.side && !/cane/.test(q.raw ?? ''));
    if (sweets.length && !wish.only && !wanted((q) => isPlace(q, 'named', 'kind', 'season')).length) items.push({ ...sweets[0], t: 'place', k: 'candyland', n: null, size: 0, colours: [], filled: true });
    // Parked cars stand in the streets of a city only.
    const cars = wanted((q) => q.k == 'vehicles' && q.t == 'thing' && !q.where && !q.part && /s$|traffic/.test(q.raw ?? ''));
    if (cars.length && root.TM.autodecoCity && !wish.only && !noCity && !wanted((q) => isPlace(q, 'named', 'kind', 'season') || (q.t == 'thing' && q.k != 'vehicles')).length) items.push({ ...cars[0], t: 'place', k: 'city', raw: 'city', n: null, size: 0, colours: [], filled: true }), (wish.forCars = true);
    // "old village" and the like: ruins only when nothing says that people live there.
    for (const q of items) {
      if (q.t != 'place') continue;
      const P = PLACES[q.k];
      // "a medieval city", "an egyptian city": no towers of glass, the old kind of town. "modern medieval city": both.
      if (q.k == 'city' && !q.no) {
        const style = items.find((o) => o != q && !o.no && o.t == 'place' && near(o, q) && ['medieval', 'japan', 'china', 'egypt', 'arabia', 'western', 'rome', 'viking', 'romecity', 'greece', 'pirate', 'alps', 'maya', 'steampunk', 'cuba'].includes(o.k));
        if (style && !said('modern') && !said('futuristic')) (q.k = 'lowcity'), (q.asOld = true);
        const ruin = items.find((o) => o != q && !o.no && (o.k == 'abandoned' || o.k == 'apocalypse') && near(o, q));
        if (ruin) (q.k = 'deadcity'), (ruin.gone = true);
        const fut = items.find((o) => o != q && !o.no && o.k == 'futuristic' && near(o, q));
        if (fut) (q.k = 'cyberpunk'), (fut.gone = true);
      }
    }
    for (const q of items) {
      if (q.k == 'trees' && !q.no && q.joined?.k == 'dark' && q.joined.t == 'place') (q.joined.gone = true), (q.colours = [items.some((o) => !o.no && o.k == 'spooky') ? { k: 'black', c: 32 } : { k: 'green', c: 36 }]), (q.size = 1), (q.n ??= 0);
      if (q.k == 'trees' && !q.no && !q.colours.length && q.t == 'thing' && !q.where && items.some((o) => !o.no && o.k == 'spooky')) q.colours = [{ k: 'black', c: 32 }];
      if (q.k == 'house' && q.no && q.big == 'big') (q.k = 'skyscraper'), (q.said = 'big buildings');
      else if (q.k == 'house' && !q.no && q.big == 'big' && /building/.test(q.raw)) (q.k = 'skyscraper'), (q.size = 0);
      else if (q.no && q.t == 'thing' && !q.said && (q.big || q.colours.length)) {
        // "no big rocks", "no green trees": not the thing but that kind of it.
        q.no = false;
        q.said = 'no ' + (q.big ? q.big + ' ' : '') + q.colours.map((c) => c.k + ' ').join('') + INFO[q.k].label;
        if (q.big) q.size = q.big == 'big' ? -1 : 1;
        if (q.colours.length) (q.notColours = q.colours), (q.colours = []);
      }
      if (q.k == 'sky' && q.joined?.t == 'place') q.joined.gone = true;
      // "A frozen lake": the water itself is ice.
      if (q.k == 'water' && !q.no && q.joined?.k == 'winter' && !q.joined.no && /^(frozen|ice|icy|iced|frost|congel|helad|gel|gefror|zugefror|eis)/.test(q.joined.raw ?? '')) (wish.iced = true), (q.said = 'frozen ' + (waterOf(q.raw) ?? 'water')), (q.n = q.n > 1 ? q.n : null);
      if (q.k == 'lights' && /^bright/.test(q.raw)) q.size = 1;
            if (q.k == 'trees' && /^(leaves|leaf)$/.test(q.raw)) {
        const wood = items.find((o) => o.k == 'trees' && o != q && !o.no);
        if (wood) (wood.colours = q.colours.length ? q.colours : wood.colours), (q.gone = true);
      }
    }
    // "red tower" of a city's name, "beach volleyball"... : a mood word said of nothing else counts for the map.
    for (const q of items) if (q.off) (wish.clearOf ??= []).push(q.k), (q.gone = true);
    const live = items.filter((q) => !q.gone);

    // ---- 3. parts of the drive ----
    const marked = live.some((q) => q.where && q.where != 'back' && !q.no),
      thens = uniq(live.filter((q) => !q.no).map((q) => q.part)),
      order = { start: 0, middle: 0.5, end: 1 };
    // Two whole places or two seasons in one breath, neither told where: one half each.
    const DAYSOF = (q) => (q.t == 'place' && FEASTS[q.k] && !['partyland', 'birthday'].includes(q.k) ? FEASTS[q.k][0] : null), // (a birthday at Christmas is Christmas with a cake)
      days = live.filter((q) => DAYSOF(q) && !q.no && !q.where);
    let wholes = live.filter((q) => q.t == 'place' && !q.no && !q.where && (PLACES[q.k].group == 'named' || PLACES[q.k].group == 'season') && !q.filled);
    if (wholes.length < 2 && days.length > 1) wholes = days;
    let halves = false;
    // "Beach, city, desert", "city and forest": a city and lands in one breath, each by itself: one after the other.
    if (!marked && thens.length < 2 && root.TM.autodecoCity?.quarters) {
      const LAND = /^(?:forests?|woods?|jungles?|mountains?|canyons?|lakes?|sea|ocean|beach|hills)$/,
        kindOf = (q) => (q.no || q.filled ? null : isPlace(q, 'named', 'kind') && PLACES[q.k].kind == 'city' && cityFor(PLACES[q.k].style) ? 'city' : isPlace(q, 'kind') && RURAL.includes(q.k) ? 'land' : isPlace(q, 'season') && q.k == 'desert' && /desert/.test(q.raw ?? '') ? 'land' : q.t == 'thing' && LAND.test(q.raw ?? '') && !(q.k == 'water' && q.glue != 'comma') ? 'land' : null),
        groups = uniq(live.map((q) => q.group)).map((g) => live.filter((q) => q.group == g)),
        heads = groups.filter((l) => l.some(kindOf));
      const apart = heads.filter((l, i) => !i || l[0].glue == 'comma' || (l[0].glue == 'and' && l.some((q) => /^(?:forests?|woods?|jungles?|countryside|farms?|farmland|desert)$/.test(q.raw ?? ''))));
      if (apart.length > 1 && apart.length == heads.length && heads.every((l) => new Set(l.map(kindOf).filter(Boolean)).size == 1) && heads.some((l) => l.some((q) => kindOf(q) == 'city')) && heads.some((l) => l.some((q) => kindOf(q) == 'land')) && groups[0] == heads[0]) {
        halves = true;
        let p = -1;
        for (const l of groups) {
          if (heads.includes(l)) p++;
          for (const q of l) q.part = p;
        }
      }
    }
    if (!marked && thens.length < 2 && wholes.length > 1) {
      const kin = (a, b) => PLACES[a.k].family.has(b.k) || PLACES[b.k].family.has(a.k),
        A = wholes[0],
        rest = wholes.slice(1).filter((q) => q.group != A.group && ['and', 'comma', 'or'].includes(q.glue) && PLACES[q.k].group == PLACES[A.k].group && !kin(A, q) && (PLACES[q.k].theme != PLACES[A.k].theme || PLACES[A.k].group == 'named' || (DAYSOF(q) && DAYSOF(q) != DAYSOF(A))));
      if (rest.length) {
        halves = true;
        let p = 0;
        for (const q of live) {
          if (rest.includes(q)) p++;
          q.part = p;
        }
      }
    }
    const parts = uniq(live.filter((q) => !q.no && !WHOLE.has(q.k)).map((q) => q.part)).sort((a, b) => a - b),
      inTurn = parts.length > 1;
    for (const q of live) {
      q.slot = null;
      if (q.where == 'back' || (WHOLE.has(q.k) && !q.where)) continue;
      if (q.slotAt != null) {
        q.slot = q.slotAt;
        continue;
      }
      if (q.no) {
        // Refused for one part of the drive: told so, or hung straight on that part, or another part is made of it.
        const at = parts.indexOf(q.part),
          needed = q.t == 'thing' && BUILT.includes(q.k) && live.some((o) => !o.no && o.t == 'place' && o.part != q.part && PLACES[o.k].kind == 'city');
        if (q.where) q.slot = order[q.where];
        else if (inTurn && at >= 0 && (q.glue == 'not' || needed)) q.slot = at / (parts.length - 1);
        continue;
      }
      if (q.where) q.slot = order[q.where];
      else if (inTurn && !live.some((o) => o.part == q.part && o.where && o.where != 'back' && !o.no)) q.slot = parts.indexOf(q.part) / (parts.length - 1);
      else if (q.share == 'bit' && q.t == 'place' && PLACES[q.k].group != 'mood' && live.some((o) => o != q && o.t == 'place' && !o.no)) q.slot = 1;
    }
    if (wish.lowTown) wish.style = null;
    const slots = uniq(live.filter((q) => q.slot != null).map((q) => q.slot)).sort((a, b) => a - b);

    // ---- 4. put it together ----
    // (Lights "on the houses", or houses "with lights".)
    const HOUSES = '(?:houses?|homes?|buildings?|roofs?|cottages?|cabins?|huts|village|town)',
      LIT = new RegExp('\\blights? (?:\\w+ )?(?:on|around|over|along|across|at) (?:(?:all|the|every|each|my|their|its|of) )*(?:\\w+ )?' + HOUSES + '\\b|\\b' + HOUSES + ' (?:\\w+ )?(?:with|in|full of|covered in|covered with) (?:(?:many|lots of|christmas|fairy|string|coloured|colored|bright|colorful|colourful|some|a lot of) )*lights?\\b|\\blit (?:up )?houses\\b'),
      plain = clean(String(text ?? ''));
    // The holiday of a stretch: {key, mood, year, colours}, or null. The richer word of two for one holiday counts; candy or a market
    // named beside Christmas say which one it is.
    const feastOf = (o) => {
      const all = o.places.filter((p) => FEASTS[p.P.id]),
        first = all.find((p) => FEASTS[p.P.id][1] && !['town', 'party'].includes(FEASTS[p.P.id][1])) ?? all.find((p) => p.P.id == 'birthday') ?? all[0];
      if (!first) return null;
      const [key, mood0 = null] = FEASTS[first.P.id],
        mood = key == 'halloween' && wish.gentle ? 'gentle' : mood0,
        by = (...ids) => o.places.some((p) => ids.some((k) => p.P.id == k)),
        year = /\b20\d\d\b/.exec(String(text))?.[0],
        land = key == 'national' ? all.map((p) => Object.keys(FLAGC).find((k) => String(p.q.raw ?? '').replace(/\W/g, '').endsWith('nationalday' + k))).find(Boolean) ?? o.places.map((p) => Object.keys(FLAGC).find((k) => p.P.family.has(k))).find(Boolean) ?? null : null,
        // "Christmas, red and gold", "new year in gold and black": colours of nothing else are the holiday's, not those of the ground and the trees.
        // So are the ones of its great building.
        said = uniq([...o.must.filter((m) => m.asked && (GREAT.includes(m.key) || ['fireworks', 'flags', 'balloons'].includes(m.key))).flatMap((m) => m.tints ?? []), ...all.flatMap((p) => (p.q.colours ?? []).map((c) => c.c)), ...(wish.feastColours ?? (wish.colours.whole ? [] : wish.colours.all.map((c) => c.c ?? c)))]);
      return {
        key, mood: mood == 'town' ? (by('candyland') ? 'candy' : o.must.some((m) => m.key == 'market' && m.asked) ? 'market' : by('lapland', 'arctic') || o.must.some((m) => m.key == 'sleigh' && m.asked) ? 'santa' : mood) : mood,
        lit: LIT.test(plain) || null, year: year ? +year : null, land, colours: said.length ? said : land ? FLAGC[land] : key == 'national' ? FLAGC.usa : null, label: first.P.label,
      };
    };
    // One stretch of the map (or all of it) from its items.
    const gather = (list) => {
      const places = list.filter((q) => q.t == 'place' && !q.no).map((q) => ({ q, P: PLACES[q.k] })),
        rank = { named: 0, kind: 1, season: 3, mood: 2 },
        by = places.slice().sort((a, b) => rank[a.P.group] - rank[b.P.group]),
        seasons = places.filter((p) => p.P.group == 'season'),
        o = { places, theme: null, style: null, look: null, kind: null, ruin: null, land: null, water: null, trees: null, plants: null, ground: null, roof: null, leaf: null, walls: null, accents: null, amount: null };
      // A season says the weather, whatever the place has; of two in one breath the one after "but", else the last word. Wet cold beats heat.
      const season = seasons.length > 1 && seasons.some((s) => s.q.k == 'winter') && seasons.some((s) => s.q.k == 'desert') ? seasons.find((s) => s.q.k == 'winter') : seasons[seasons.length - 1];
      o.season = season?.P ?? null;
      // Two climates in one breath: one gives the land, the other its things.
      o.mix = season ? uniq(seasons.filter((s) => s.P != season.P && !/green|sunny|sol|sonn/.test(s.q.raw ?? '')).map((s) => s.P.id)) : [];
      o.amount = places.find((p) => p.P.group == 'mood' && p.P.amount)?.P.amount ?? null;
      for (const { P } of by) for (const f of ['style', 'look', 'kind', 'ruin', 'land', 'water', 'trees', 'plants', 'ground', 'roof', 'leaf', 'walls', 'accents', 'amount']) o[f] ??= P[f] ?? null;
      // (A feast has its season wherever it is.)
      o.theme = season?.P.theme ?? places.find((p) => p.P.id == 'skiresort' || (FEASTS[p.P.id] && p.P.theme))?.P.theme ?? by.find((p) => p.P.theme)?.P.theme ?? null;
      // (But a warm land that he names stays one: New Year on a beach has sand. Only the winter he names himself is stronger.)
      if (places.some((p) => FEASTS[p.P.id]) && !season) {
        const land = by.find((p) => !FEASTS[p.P.id] && p.P.theme != 'winter' && (p.P.theme == 'desert' || ['beach', 'jungle', 'savanna', 'tropical', 'island', 'swamp', 'hawaii', 'caribbean'].some((k) => p.P.id == k || p.P.family.has(k)))),
          grows = list.find((q) => q.t == 'thing' && !q.no && ['beach', 'palms', 'cacti', 'dunes'].includes(q.k));
        if (land) (o.theme = land.P.theme ?? 'meadow'), (o.ground = land.P.ground ?? null);
        else if (grows) (o.theme = grows.k == 'palms' ? 'meadow' : 'desert'), (o.ground = null);
      }
      if (o.season && by.some((p) => p.P.group != 'season' && p.P.group != 'mood' && p.P.theme && p.P.theme != o.theme)) o.ground = null;
      o.main = by.find((p) => p.P.group == 'named') ?? by.find((p) => p.P.group == 'kind') ?? null;
      o.must = [];
      const add = (m) => {
        const old = o.must.find((q) => q.key == m.key);
        if (!old) return o.must.push(m);
        if (m.key == 'mountains') old.n ??= m.n; // ("like Mount Fuji": the one mountain)
        if (m.asked) Object.assign(old, { asked: true, raw: m.raw, big: m.big, bigWord: m.bigWord, said: m.said, side: m.side, notAt: m.notAt, clear: m.clear, max: m.max, tints: m.tints, land: m.land, n: m.n ?? old.n, size: m.size || old.size, colour: m.colour ?? old.colour, tint: m.tint ?? old.tint, where: m.where ?? old.where, soft: false });
      };
      for (const q of list) {
        if (q.t != 'thing' || q.no) continue;
        const c = q.colours[0];
        add({ key: q.k, n: q.n, size: q.size, colour: c?.c ?? null, tint: c?.k ?? null, tints: q.colours.map((v) => v.c), where: q.where ?? null, soft: false, asked: true, raw: q.raw, big: q.big, bigWord: q.bigWord, share: q.share, said: q.said, not: q.notColours?.map((v) => v.c), side: q.side, notAt: q.notAt, clear: q.clear, max: q.max, land: !!q.land });
      }
      for (const { q, P } of by) {
        // (Spring in Japan is its blossom, in another place some trees bloom.)
        const spring = P.id == 'spring' && o.main && o.main.P.kind != 'city';
        if (P.group == 'season' && o.main && !spring) continue;
        for (const m0 of P.must) {
          if (P.group == 'mood' && m0.key == 'village' && (o.main?.P.kind == 'city' || o.must.some((m) => HOMES.includes(m.key)))) continue;
          if (spring && m0.key != 'blossom') continue;
          const m = spring && ['japan', 'china', 'zen'].some((k) => o.main.P.family.has(k)) ? { ...m0, soft: false } : m0;
          const more = q.big == 'small' || (q.size < 0 && P.must.indexOf(m) > 2);
          add({ ...m, size: more && m.key == 'skyscraper' ? -1 : m.size, from: P.id });
        }
      }
      if (wish.lowTown) o.must = o.must.filter((m) => m.asked || !['skyscraper', 'midrise'].includes(m.key));
      for (const id of o.mix) for (const w of MIX[id][0].split(' ')) add({ ...must(w), from: 'mix' });
      if (o.amount == 'little' || o.amount == 'least') for (const m of o.must) if (m.key == 'skyscraper' && !m.asked) m.size = -1;
      // Few high ones: then the city is one of middling houses. A town at the sea has its boats.
      const high = o.must.find((m) => m.key == 'skyscraper');
      if (o.main?.P.kind == 'city' && high?.size < 0) for (const m of o.must) if (m.key == 'midrise') m.soft = false;
      if (o.must.some((m) => m.key == 'water' && m.asked && waterOf(m.raw) == 'sea') && (o.main?.P.kind == 'city' || o.must.some((m) => m.key == 'village'))) add({ key: 'boat', n: null, size: 0, colour: null, tint: null, where: null, soft: false, hint: true });
      if (o.season?.id == 'winter') o.must = o.must.filter((m) => m.key != 'snowcaps' || m.asked || m.from == 'mix');
      if (o.season?.id == 'winter') for (const m of o.must) if (!m.asked && m.from != 'mix' && ['palms', 'cacti', 'camel', 'flowers', 'elephant', 'giraffe'].includes(m.key)) m.soft = m.gone = true;
      o.must = o.must.filter((m) => !m.gone);
      return o;
    };

    // What is not wanted, by the last word on it.
    const noItems = live.filter((q) => q.no && q.slot == null);
    const later = (q) => live.some((o) => !o.no && o.t == q.t && o.k == q.k && items.indexOf(o) > items.indexOf(q));
    const noTheme = new Set(),
      noWords = [];
    const wordOf = (q) => q.said ?? (q.k == 'water' ? q.raw : q.t == 'thing' ? (q.k == 'house' ? (ANYBUILT.test(q.raw) ? 'buildings' : 'houses') : INFO[q.k].label) : q.k == 'winter' ? 'snow' : PLACES[q.k].label);
    for (const q of noItems) {
      if (later(q)) continue;
      noWords.push(wordOf(q));
      if (q.k == 'landmark') continue;
      if (q.t == 'place') {
        const P = PLACES[q.k];
        if (P.theme && P.group == 'season') noTheme.add(P.theme), wish.no.add(q.k == 'winter' ? 'snow' : q.k);
        if (P.ruin) wish.ruin = false;
        if (P.group == 'kind') for (const m of P.must) wish.no.add(m.key);
        if (q.k == 'city') for (const k of ['city', 'skyscraper']) wish.no.add(k);
        continue;
      }
      wish.no.add(q.k);
      if (q.k == 'house') for (const k of ANYBUILT.test(q.raw) ? BUILT : HOMES) wish.no.add(k);
      if (q.k == 'village') for (const k of HOMES) wish.no.add(k);
      if (q.k == 'trees' || q.k == 'plants') for (const k of GROWS) wish.no.add(k);
      if (q.k == 'plants') for (const k of ['trees', 'bushes', 'flowers', 'crops', 'reeds', 'lavender', 'mushrooms']) wish.no.add(k);
      if (q.k == 'lights') for (const k of ['lamp', 'neon', 'torch']) wish.no.add(k);
      if (q.k == 'animals') for (const k of BEASTS) wish.no.add(k);
      if (q.k == 'water') for (const k of ['canal', 'island', 'waterfall', 'beach', 'boat', 'ship', 'pier']) wish.no.add(k);
      if (q.k == 'skyscraper') wish.no.add('city');
      if (q.k == 'mountains') wish.no.add('snowcaps');
    }
    if (noTheme.has('winter')) wish.no.add('snowcaps'), wish.no.add('deepsnow'), wish.no.add('snowman'), wish.no.add('igloo');
    wish.noColours = noColours.map((c) => c.c);
    for (const c of noColours) noWords.push(c.k), wish.heard.push('no ' + c.k);
    // What was asked for by its own name comes although its kind was not wanted ("no trees, only palms").
    for (const q of live) if (q.t == 'thing' && !q.no && !noItems.some((o) => o.k == q.k && items.indexOf(o) > items.indexOf(q))) wish.no.delete(q.k);
    if (noItems.some((q) => q.k == 'mountains')) wish.no.add('mountains');

    const base = live.filter((q) => q.slot == null);
    let whole = gather(base);
    const stretches = slots.map((s) => ({ at: s, ...gather(live.filter((q) => q.slot === s)), not: live.filter((q) => q.no && q.slot === s) }));
    for (const s of stretches) {
      s.avoid = uniq(s.not.flatMap((q) => [q.k, ...(q.t != 'thing' ? PLACES[q.k].must.map((m) => m.key) : q.k == 'house' ? (ANYBUILT.test(q.raw) ? BUILT : HOMES) : q.k == 'village' ? HOMES : q.k == 'trees' ? GROWS : q.k == 'plants' ? ['trees', 'bushes', 'flowers', ...GROWS] : q.k == 'lights' ? ['lamp', 'neon'] : q.k == 'animals' ? BEASTS : [])]));
      s.must = s.must.filter((m) => m.asked || !s.avoid.includes(m.key));
    }
    let lead = whole.places.length || !stretches.length ? whole : gather(live.filter((q) => !q.no));

    // Only "unknown + city" left of a name: a plain city of that name.
    const town = live.find((q) => q.t == 'place' && !q.no && (q.k == 'city' || q.k == 'lowcity')) ?? (/\b(called|named)\b/.test(text) ? live.find((q) => q.k == 'village') : null);
    if (town && !live.some((q) => q.t == 'place' && PLACES[q.k].group == 'named')) wish.unknown = T.find((x) => x.t == 'unknown' && Math.abs(x.i - town.i) < 4 && !/(ed|ing|ly)$|^(rest|part|half|section|everything|else|other)$/.test(x.raw))?.raw ?? null;

    // Sizes of a stretch.
    let has = whole.must.some((m) => m.where != 'back') || whole.places.some((p) => p.P.group != 'mood');
    if (stretches.length) {
      const n = stretches.length;
      stretches.forEach((s, i) => {
        if (!has || inTurn) (s.from = i / n), (s.to = (i + 1) / n);
        else {
          const mid = [0.15, 0.5, 0.85][s.at < 0.2 ? 0 : s.at < 0.8 ? 1 : 2],
            half = s.places.length ? 0.17 : 0.1;
          (s.from = Math.max(0, mid - half)), (s.to = Math.min(1, mid + half));
          if (s.at == 0) s.from = 0;
          if (s.at == 1) s.to = 1;
        }
      });
      if (!has && n == 1) {
        // Only one stretch is told of: the rest is quiet land.
        const s = stretches[0];
        (s.from = [0, 0.33, 0.62][s.at < 0.2 ? 0 : s.at < 0.8 ? 1 : 2]), (s.to = [0.38, 0.67, 1][s.at < 0.2 ? 0 : s.at < 0.8 ? 1 : 2]);
      }
    }

    // ---- a city for one part of the drive ----
    // tm_autodeco_city.js lays it along its own stretch of the road. What is left is read as if it had not been named.
    wish.cities = [];
    if (root.TM.autodecoCity?.quarters && stretches.length && !wish.lowTown) {
      const planOf = (o) => (o.kind == 'city' || root.TM.autodecoCity.STYLES[o.style]?.canal ? cityFor(o.style) : null),
        all = planOf(whole),
        landed = (s) => !planOf(s) && (s.places.some((p) => p.P.group != 'mood') || s.must.some((m) => m.asked && !can(m.key, all) && can(m.key) && !(whole.places.some((p) => FEASTS[p.P.id]) && root.TM.autodecoFeast?.gives(true, m.key)))),
        towns = all ? [] : stretches.filter(planOf);
      const enter = (o, from, to, own, not) => {
        const city = planOf(o),
          name = o.main?.P.label ?? 'modern city',
          must = o.must.map((m) => ({ ...m, label: m.said ?? (m.tint && m.asked ? m.tint + ' ' : '') + INFO[m.key].label, can: can(m.key, city) }));
        const theme = o.season ? { barewinter: 'autumn', spring: 'meadow' }[o.season.id] ?? o.season.id : null;
        wish.cities.push({ from: +from.toFixed(3), to: +to.toFixed(3), city, theme, name, no: new Set([...wish.no, ...not]), must });
        for (const m of must) if (m.asked && !m.can && !wish.feast) wish.cannot.push({ key: m.key, asked: m.label, nearest: 'left out, not in a city yet', own: true });
          else if (m.asked && (m.colour || m.n > 0)) wish.cannot.push({ key: 'plan', asked: (m.n > 0 ? m.n + ' ' : '') + m.label, nearest: 'a city keeps its own numbers and colours', own: true });
        if (o.main && o.main.P.id != (HOME[city] ?? city) && STYLED[o.main.P.id] != city) wish.cannot.push({ key: 'style', asked: name, nearest: 'built like ' + root.TM.autodecoCity.STYLES[city].name.replace(/^The /, 'a '), own: true });
        for (const q of own) q.inCity = true;
      };
      if (towns.length && (towns.length < stretches.length || towns.length == 1 || new Set(towns.map(planOf)).size > 1)) {
        if (!has && stretches.length == 1 && /\b(?:half|mitad|moitie|halfte|metade)\b/i.test(text)) towns[0].at < 0.5 ? (towns[0].to = 0.5) : (towns[0].from = 0.5);
        // (Named with a place of its own, with nothing beside it in the order of the drive: that part, not all of it.)
        for (const s of towns) if (s.from < 0.02 && s.to > 0.98) (s.from = s.at < 0.2 ? 0 : s.at < 0.8 ? 0.3 : 0.6), (s.to = s.at < 0.2 ? 0.4 : s.at < 0.8 ? 0.7 : 1);
        for (const s of towns) enter(s, s.from, s.to, live.filter((q) => q.slot === s.at), s.avoid);
      } else if (all && stretches.some(landed)) {
        // A city, and at one part of the drive a land.
        let from = 0;
        const own = base.filter((q) => (q.t == 'place' ? planOf({ kind: PLACES[q.k].kind, style: PLACES[q.k].style }) || PLACES[q.k].kind == 'city' : !q.no && (can(q.k, all) || !can(q.k))));
        for (const s of [...stretches.filter(landed), { from: 1, to: 1 }]) {
          if (s.from - from > 0.05) enter(whole, from, s.from, own, []);
          from = s.to;
        }
      }
      if (wish.cities.length) {
        live.splice(0, 99999, ...live.filter((q) => !q.inCity));
        stretches.splice(0, 99, ...stretches.filter((s) => live.some((q) => q.slot === s.at)));
        whole = gather(live.filter((q) => q.slot == null));
        has = whole.must.some((m) => m.where != 'back') || whole.places.some((p) => p.P.group != 'mood');
        // One land beside the city: it is all the rest.
        if (!has && stretches.length == 1 && !stretches[0].not.length) {
          for (const q of live) (q.slot = null), q.where != 'back' && (q.where = null);
          (whole = gather(live)), (stretches.length = 0), (has = true);
        }
        lead = whole.places.length || !stretches.length ? whole : gather(live.filter((q) => !q.no));
        for (const e of wish.cities) wish.heard.push(e.name);
      }
    }

    // ---- 5. the wish ----
    const nameOf = (o) => (o.main ? o.main.P.label : o.season ? o.season.label : null);
    wish.feast = feastOf(whole.places.length || !stretches.length ? whole : { places: [], must: [] });
    if (wish.feast || stretches.some((s) => feastOf(s))) {
      if (wish.colours.all.length && !wish.colours.whole) (wish.feastColours = uniq(wish.colours.all.map((c) => c.c))), (wish.colours.all = []);
      if (wish.gentle) for (const k of ['graves', 'ghosts', 'ruinhouse', 'deadtrees']) if (!live.some((q) => q.k == k && !q.no)) wish.no.add(k);
    }
    wish.place = lead.main && lead.main.P.group == 'named' ? lead.main.P.id : null;
    wish.title = nameOf(lead);
    wish.theme = whole.theme ?? null;
    // (Snow at the end alone is no reason to have it everywhere, once the land can do parts.)
    if (!wish.theme && stretches.length && (has || stretches.length > 1 || !able.has('sections'))) {
      // The first or longest part decides; when it names no season it is a mild land and not the snow or sand of another part.
      const long = stretches.filter((s) => s.places.length || s.must.length).sort((a, b) => Math.round((b.to - b.from - (a.to - a.from)) * 50)),
        hint = (l) => l.map((m) => m.asked && HINT[m.key]).find(Boolean) ?? null;
      if (has) wish.theme = hint(whole.must) ?? (stretches.some((s) => s.theme) ? 'meadow' : null);
      else wish.theme = long[0]?.theme ?? (long[0] && hint(long[0].must)) ?? (long.some((s) => s.theme) ? 'meadow' : null);
    }
    // Refused at the start, wanted at the end: not everywhere.
    if (!whole.theme && !able.has('sections') && stretches.some((s) => s.not.some((q) => q.t == 'place' && PLACES[q.k].theme == wish.theme))) wish.theme = 'meadow';
    if (noTheme.has(wish.theme) || (!wish.theme && noTheme.has('winter'))) wish.theme = 'meadow';
    for (const [to, from] of [['look', 'look'], ['kind', 'kind'], ['style', 'style'], ['land', 'land'], ['water', 'water'], ['trees', 'trees'], ['amount', 'amount']]) wish[to] = lead[from];
    if (wish.lowTown) wish.style = null;
    if (wish.ruin !== false) wish.ruin = lead.ruin ?? (live.some((q) => q.k == 'abandoned' && !q.no) ? true : null);
    wish.isCity = lead.kind == 'city' && !wish.lowTown;
    // The city file makes a whole map: only when no other land is told of before it.
    // (An old town on canals has a plan of its own too.)
    const canals = (o) => !!root.TM.autodecoCity?.STYLES[o.style]?.canal;
    if (!wish.lowTown && (wish.isCity || canals(lead))) {
      const first = stretches[0];
      if (whole.kind == 'city' || canals(whole)) wish.city = cityFor(whole.style);
      else if (!whole.main && first && (first.kind == 'city' || canals(first))) (wish.city = cityFor(first.style)), (wish.style = first.style);
      if (wish.city) wish.isCity = true;
    }
    wish.kindOf = lead.main?.P.is ?? null;
    if (wish.kind == 'city') wish.kind = 'town';
    if (wish.kind == 'wild' && !lead.main && live.some((q) => q.t == 'thing' && !q.no && HOMES.includes(q.k))) wish.kind = null;
    wish.moods = live.filter((q) => q.t == 'place' && !q.no && PLACES[q.k].group == 'mood').map((q) => q.k);
    wish.light = wish.moods.includes('simple');
    wish.blocky = lead.main?.P.id == 'minecraft' || (able.has('toyblocks') && whole.must.some((m) => m.key == 'toyblocks'));
    // A forest asked for by name needs green land where the track itself lies in sand.
    wish.leafy = live.some((q) => !q.no && ((q.k == 'trees' && !(q.size < 0) && /^(?:forests?|woods?|woodlands?|groves?|bosque|foret|wald|floresta)$/.test(q.raw ?? '')) || (isPlace(q, 'kind') && q.k == 'forest')));
    if (wish.amount == 'least') wish.light = true;
    wish.plants = lead.plants ? [lead.plants] : [];
    const C = wish.colours;
    (C.ground = lead.ground), (C.roofs = lead.roof), (C.trees = lead.leaf), (C.walls = lead.walls ?? []), (C.accents = lead.accents ?? []);
    if (whole.season && lead.main && whole.season.theme != 'meadow') C.trees = whole.season.id == 'winter' ? null : C.trees;

    for (const id of whole.mix) C.accents = uniq([...C.accents, MIX[id][1]]);
    // Everything that is to be seen: first what was asked for by name, then what makes the place.
    const list = [];
    const put = (m, whereAt, slot = null) => {
      const hits = wish.no.has(m.key) && !m.asked;
      if (hits) return;
      if (wish.only && !m.asked && !whole.places.length) return;
      const most = MANYMAY.has(m.key) ? 60 : 12; // more than that of a kind has no room, and is said
      list.push({ key: m.key, label: '', slot, over: m.n > most ? m.n : null, n: m.n > most ? most : m.n ?? null, size: m.share == 'most' ? 1 : m.size ?? 0, colour: m.colour ?? null, tint: m.tint ?? null, land: !!m.land, tints: m.tints ?? (m.colour ? [m.colour] : []), where: m.where ?? whereAt ?? null, asked: !!m.asked, soft: !!m.soft, hint: !!m.hint, big: m.big ?? null, bigWord: m.bigWord ?? null, share: m.share ?? null, said: m.said ?? null, raw: m.raw ?? null, not: m.not ?? null, from: m.from ?? null, side: m.side ?? null, notAt: m.notAt ?? null, clear: m.clear ?? null, max: !!m.max, least: m.asked && SINGLES.has(m.key) && !m.n && !m.max && !(m.size < 0) && (m.n === 0 || (m.raw != 'ruins' && /[^su]s$/.test(m.raw ?? ''))) ? (m.n === 0 ? 3 : 2) : null });
    };
    for (const m of whole.must) if (m.asked || !stretches.some((s) => s.must.some((o) => o.land && o.key == m.key))) put(m, null);
    for (const s of stretches) for (const m of s.must) put(m, whereIs(s.at), s.at);
    const span = list.find((m) => ['suspension', 'truss', 'arch', 'covered', 'stayed'].includes(m.key)),
      plainSpan = list.findIndex((m) => m.key == 'bridge');
    if (span && plainSpan >= 0) (span.asked ||= list[plainSpan].asked), (span.soft = false), list.splice(plainSpan, 1), (span.alsoBridge = true);
    if (wish.theme == 'winter' && wish.no.has('pines') && !wish.no.has('trees') && !list.some((m) => m.key == 'deadtrees')) list.push({ key: 'deadtrees', n: null, size: 0, colour: null, tint: null, tints: [], where: null, asked: false, soft: false, raw: null });
    // (A canyon is one of the desert, unless it is told to be green.)
    if (!wish.theme && list.some((m) => m.asked && /canyon/.test(m.raw)) && !noTheme.has('desert') && !list.some((m) => m.asked && ['trees', 'pines', 'waterfall', 'flowers'].includes(m.key))) wish.theme = 'desert';
    if (!wish.theme) wish.theme = list.map((m) => m.asked && HINT[m.key]).find((t) => t && !noTheme.has(t)) || null;
    if (list.some((m) => m.key == 'snowcaps') && !live.some((q) => q.k == 'winter')) wish.theme = wish.theme == 'winter' ? 'meadow' : wish.theme ?? 'meadow';
    // Without green there are two lands: sand and snow.
    if (noColours.some((c) => c.k == 'green') && (!wish.theme || wish.theme == 'meadow' || wish.theme == 'autumn')) wish.theme = noTheme.has('desert') ? 'winter' : 'desert';
    const wetAs = list.find((m) => m.key == 'water' && m.asked);
    if (wetAs) wish.water = wetAs.share == 'most' || (/^(?:water|sea|ocean|agua|eau|wasser)$/.test(wetAs.raw) && (wetAs.n === 0 || (wish.only && list.every((m) => !m.asked || m == wetAs)))) ? 'most' : waterOf(wetAs.raw) ?? wish.water ?? 'lake';
    list.sort((a, b) => b.asked - a.asked);
    const homes = list.some((m) => !wish.no.has(m.key) && !m.hint && !m.soft && [...HOMES, 'barn', 'windmill', 'church', 'castle', 'market'].includes(stand(m.key) ?? m.key)) || ['town', 'city'].includes(wish.kind);
    for (const m of list) {
      const I = INFO[m.key],
        colour = m.tint && !(wish.city && !m.asked && lead.main?.P.id != (HOME[wish.city] ?? wish.city)) && !I.label.startsWith(m.tint) ? (m.tints.length > 1 ? m.tints.map((c) => colourName[c]).join(' and ') : m.tint) + ' ' : '';
      const wet = m.key == 'water' ? waterOf(m.raw) : null;
      const lab = wet ?? (m.asked && m.raw && !(wish.city && m.key == 'trees') && ['water', 'cliffs', 'tunnel', 'trees', 'species', 'temple', 'castle', 'house', 'vehicles', 'people', 'smallfry', 'predator'].includes(m.key) && stem(m.raw)?.k == m.key && wish.language == 'en' ? m.raw : I.label);
      const eng = m.bigWord && wish.language == 'en' ? m.bigWord : m.big;
      m.label = m.said ?? (m.max ? 'at most ' : '') + (m.share == 'most' ? 'mostly ' : m.max && m.n == 1 ? '1 ' : m.n > 1 ? m.n + ' ' : m.n == 1 ? 'one ' : m.n === 0 && !/^(forest|woods?|woodland|jungle|water|sea|ocean|grove)$/.test(lab) ? (/ land$/.test(lab) ? 'much ' : 'many ') : m.n === 0 ? (m.key == 'trees' ? 'dense ' : 'much ') : m.size > 0 && !m.asked && ['trees', 'palms', 'pines'].includes(m.key) ? 'many ' : m.size > 0 && !m.asked && m.key == 'mountains' ? 'big ' : m.size < 0 && !m.big && m.asked ? (/^(water|snow|ice|sand|grass|sea|ocean|traffic|lava|ivy)$/.test(lab) ? 'a little ' : 'a few ') : '') + (m.big ? eng + ' ' : m.n == 1 && m.size > 0 ? 'big ' : '') + colour + (m.n == 1 ? single(lab) : m.least && !m.big ? several(lab) : m.big && PEEL.test(lab) ? lab.replace(PEEL, '') : m.n > 1 || (m.n === 0 && !/^(forest|wood|woodland|jungle|water|sea|ocean|grove)$/.test(lab)) || (m.size < 0 && !m.big && m.asked && !/^(forest|water|snow|ice|sand|grass|sea|ocean|traffic|lava|ivy)$/.test(lab)) ? several(lab) : lab);
      if (m.side) m.label += { left: ' on the left', right: ' on the right', one: ' on one side', other: ' on the other side' }[m.side];
      if (m.notAt) m.label += ' (not ' + m.notAt.map((w) => (w == 'middle' ? 'in' : 'at') + ' the ' + w).join(' or ') + ')';
      if (m.over && !can(m.key, wish.city, homes)) m.label = m.label.replace(String(m.n), String(m.over));
      m.part = I.part ?? null;
      m.can = can(m.key, wish.city, homes) && !(wish.city && m.key == 'signs' && wish.no.has('neon'));
      // (What is a piece of the holiday's own scene comes, in a city too: see ASK in tm_autodeco_rules.js.)
      if (root.TM.autodecoFeast?.gives((m.slot == null ? null : feastOf(stretches.find((s) => s.at === m.slot) ?? whole)) ?? wish.feast ?? (m.slot == null ? stretches.map(feastOf).find(Boolean) : null), m.key)) (m.can = true), (m.feast = true);
      // A city is built to its own plan: how many, how big and in which colour is not up to the player.
      if (wish.city && m.can && !m.feast && m.asked && !m.land && (m.colour || m.n > 0 || m.side || m.max || m.size < 0 || (m.size > 0 && !['skyscraper', 'midrise', 'city'].includes(m.key)))) {
        wish.cannot.push({ key: 'plan', asked: m.label, nearest: 'a city keeps its own numbers, sizes and colours', own: true });
        m.label = I.label;
      }
      m.nearest = m.can || wish.city ? null : I.near;
      if (m.over && m.can && !wish.city) wish.cannot.push({ key: 'number', asked: m.over + ' ' + several(I.label), nearest: 'at most ' + m.n + ' of a kind', own: true });
      // What is told of it: itself, or what stands in its place, or nothing.
      const instead = m.can || wish.city ? '' : I.near ? I.nearSay : /^(left|the|we|coloured)\b/.test(I.nearSay) ? '' : I.nearSay;
      m.shown = m.can ? m.label : m.asked && instead ? `${instead} (instead of ${m.label})` : null;
    }
    wish.must = list;
    wish.avoid = uniq([...wish.no, ...(lead.main?.P.avoid ?? []), ...lead.places.filter((p) => p.P.group == 'mood').flatMap((p) => p.P.avoid)]).filter((k) => !list.some((m) => m.key == k || (k == 'animals' && BEASTS.includes(m.key)) || (['house', 'village'].includes(k) && m.key == 'ruinhouse' && m.asked)));

    // What the words for the place promise ("white hillside town"): the things in them, to be looked for on the finished map.
    const own = lead.main?.P.is;
    if (own && !wish.city) wish.promise = { text: own, keys: uniq(own.replace('sand sea', 'dunes').split(/[ -]/).map((w) => stem(w, 'en')).filter((m) => m?.t == 'thing').map((m) => m.k)).filter((k) => !wish.no.has(k)) };
    // The old map of things, for compose(): every one under a name it knows.
    const want = (k, m) => {
      if (!k || (wish.no.has(k) && !m.asked)) return;
      const o = wish.want.get(k),
        paints = ['roofs', 'walls', 'house', 'village', 'trees', 'castle', 'tower', 'church', 'manor', 'inn', 'barn'].includes(k);
      const c = m.colour ?? INFO[m.key]?.colour ?? null;
      if (!o) wish.want.set(k, { n: m.n ?? m.least ?? null, size: m.size || 0, colour: paints ? c : null, ...(m.where ? { where: m.where } : {}) });
      else wish.want.set(k, { ...o, n: o.n ?? m.n ?? null, size: o.size || m.size || 0, colour: o.colour ?? (paints ? c : null) });
    };
    for (const m of list) {
      if (m.hint && !m.asked) continue;
      if (m.soft && !['village', 'rhino', 'water', 'mountains', 'pines'].includes(m.key) && !m.asked) continue;
      const k = stand(m.key);
      if (k != m.key && !can(m.key, wish.city) && m.asked) wish.no.delete(k);
      want(k, m);
      if (k != m.key && can(m.key, wish.city)) wish.want.set(m.key, { n: m.n, size: m.size, colour: m.colour, ...(m.where ? { where: m.where } : {}) });
    }
    if (span?.alsoBridge) want('bridge', { key: 'bridge' });
    const extra = (k, size = 0) => wish.want.has(k) || wish.no.has(k) || want(k, { key: k, size });
    if (wish.isCity) {
      if (wish.city) extra('city', live.some((q) => q.big == 'big') ? 1 : 0);
      else extra('village', 1);
    }
    const oldPlace = lead.main && lead.main.P.group != 'season';
    if (oldPlace) {
      if (lead.land == 'mountains') extra('mountains');
      else if (lead.land == 'hills' || lead.land == 'steep') extra('hills', lead.land == 'steep' ? 1 : 0);
      else if (lead.land == 'cliffs') extra('cliffs');
      if (lead.water && lead.water != 'none') extra('water', { most: 1, sea: 1, pond: -1 }[lead.water] ?? 0);
      if (lead.trees && !wish.want.has('trees') && !wish.want.has('pines') && lead.trees != 'some') {
        if (lead.trees == 'none') wish.avoid.push('trees');
        else extra('trees', { few: -1, many: 1, dense: 1 }[lead.trees]);
      }
    }
    if (C.trees && wish.want.has('trees')) wish.want.get('trees').colour ??= C.trees;
    for (const q of live) {
      if (q.t != 'place' || q.no || !q.colours.length || PLACES[q.k].group != 'season') continue;
      C.accents = uniq([...q.colours.map((c) => c.c), ...C.accents]);
      if (q.k == 'desert' || GROUND.test(q.raw ?? '')) C.ground = q.colours[0].c;
    }
    // Colours said of the whole map.
    if (C.all.length) {
      C.all = uniq(C.all.map((c) => c.c));
      if (C.whole) {
        // ("Green" alone is read as summer; beside another colour it is one.)
        const t = String(text).toLowerCase(),
          g = t.search(/\bgreen\b/);
        if (g >= 0 && !C.all.includes(36) && !wish.noColours.includes(36) && !live.some((q) => q.t == 'thing')) C.all = g < Math.min(...C.all.map((c) => t.indexOf(colourName[c])).filter((i) => i >= 0), 1e9) ? [36, ...C.all] : [...C.all, 36];
        const left = new RegExp(SPARE).exec(t)?.[2];
        C.spare = !left ? null : /tree|plant|lea|forest/.test(left) ? 'plants' : /house|build/.test(left) ? 'houses' : 'ground';
      }
      C.accents = uniq([...C.all, ...C.accents]);
      const dark = C.all.find((c) => c == 32),
        leaf = C.all.find((c) => c != 32) ?? C.all[0];
      if (dark) C.ground = 32;
      C.trees = leaf;
      // "Everything pink": the ground, what grows and what is built, not the leaves alone. Of two colours the ground has the first.
      if (C.whole) {
        C.ground = dark ?? C.all[0];
        C.trees = C.all.find((c) => c != C.ground) ?? C.ground;
        if (!C.walls.length) C.walls = [C.trees];
        C.roofs ??= C.ground;
        if (C.spare == 'houses') (C.walls = []), (C.roofs = null);
        if (C.spare == 'plants') C.trees = null;
        if (C.spare == 'ground') C.ground = null;
        if (C.spare != 'houses') for (const [k, c] of [['walls', C.walls[0]], ['roofs', C.roofs]]) if (!wish.no.has(k)) wish.want.set(k, { n: null, size: 0, colour: c });
      }
      const t = wish.want.get('trees');
      if (C.spare == 'plants');
      else if (t) t.colour ??= leaf;
      else if (!wish.no.has('trees') && !['wild', 'old'].includes(wish.kind)) want('trees', { key: 'trees', colour: leaf });
    }
    for (const m of list) {
      if (m.key == 'ground' && m.colour) C.ground = m.colour;
      if (m.key == 'roofs' && m.colour) C.roofs = m.colour;
      if (m.key == 'walls' && m.colour) C.walls = [m.colour];
      if ((m.key == 'trees' || m.key == 'pines') && m.colour) C.trees = m.colour;
      if (m.key == 'blossom' && !m.soft) C.trees ??= 39;
      if (m.key == 'maples') C.trees ??= 33;
      // (What burns: black land with glowing streaks and trees like flames.)
      if (m.key == 'fire' && m.asked && m.slot == null) (C.ground ??= 32), (C.trees ??= 34);
      // (Ripe corn is yellow.)
      if (m.key == 'crops' && m.asked && /wheat|corn|maize|barley|crop/.test(m.raw ?? '') && wish.theme == 'meadow' && !stretches.length) C.ground ??= 35;
    }
    // Colours of single things, asked for by name: every one of them has it (tm_autodeco.js, when all stands).
    wish.paints = {};
    if (!wish.city && !stretches.length) {
      for (const m of list) if (m.asked && m.colour && m.tints.length < 2 && !m.n && ['trees', 'rocks', 'bushes'].includes(m.key)) wish.paints[m.key] = m.colour;
      const lawn = live.find((q) => q.t == 'place' && !q.no && ['meadow', 'spring'].includes(q.k) && q.colours.length == 1 && GROUND.test(q.raw ?? ''));
      if (lawn) wish.paints.grass = lawn.colours[0].c;
    }
    if (C.roofs && !wish.want.get('roofs')?.colour && lead.main) wish.want.set('roofs', { n: null, size: 0, colour: C.roofs });
    if (C.walls.length && !wish.want.get('walls')?.colour && lead.main && !wish.no.has('walls')) wish.want.set('walls', { n: null, size: 0, colour: C.walls[0] });

    // ---- 6. the parts of the drive ----
    const describe = (o, slot) => {
      const own = list.filter((m) => m.slot === slot || wish.city),
        name = nameOf(o),
        w = o.main?.P;
      const mood = o.places.filter((p) => p.P.group == 'mood' && p.P.label && !(wish.city && !['simple', 'modern', 'futuristic'].includes(p.P.id))).map((p) => p.P.label);
      const turn = (m) => (m.asked ? 0 : 1 + own.filter((q) => !q.asked && !q.soft && q.from == m.from).indexOf(m) + (m.from == o.main?.P.id || !m.from ? 0 : 1.5));
      own.sort((a, b) => turn(a) - turn(b));
      const things = uniq(own.filter((m) => m.shown && !m.soft && !(m.key == 'ground' && !m.tint)).map((m) => (m.where == 'back' && !wish.city ? m.shown + ' far away' : m.shown)));
      const head = [];
      if (name) head.push(name);
      if (o.mix?.length && !o.main) head.push(...o.mix.map((id) => PLACES[id].label));
      else if (o.mix?.length) for (const id of o.mix) own.length, head.push(PLACES[id].label);
      const bits = [];
      // (A city built to another one's plan has not what makes this one, only what the plan has.)
      const borrowed = wish.city && w && w.is != 'modern city' && w.id != (HOME[wish.city] ?? wish.city) && !(STYLED[w.id] == wish.city);
      if (w?.is && !borrowed && !(w.kind == 'city' && !wish.city) && !(/signs/.test(w.is) && ['neon', 'signs'].some((k) => wish.no.has(k))) && !noWords.some((q) => w.is.toLowerCase().includes(single(q).toLowerCase())) && w.is.toLowerCase() != (name ?? '').toLowerCase()) bits.push(w.is);
      if (o.season && o.main) bits.push({ winter: 'in snow', desert: 'on sand', autumn: 'in autumn', meadow: 'in summer green', spring: 'in spring', barewinter: 'in winter without snow' }[o.season.id]);
      for (const p of o.places) if (p != o.main && p.P.group == 'kind' && !bits.includes(p.P.label)) bits.push(p.P.label);
      for (const p of o.places) if (p != o.main && p.P.group == 'named') head.push(p.P.label);
      bits.push(...mood);
      for (const p of o.places) if (p.P.group == 'season' && p.q.colours.length) bits.push(p.q.colours.map((c) => c.k).join(' and ') + (GROUND.test(p.q.raw ?? '') && wish.language == 'en' ? ' ' + p.q.raw.replace(/y$/, '') : p.P.id == 'desert' ? ' ground' : ' touches'));
      // What was asked for always, of the place's own things the first few.
      const asked = uniq(own.filter((m) => m.shown && m.asked && !m.soft && !(m.key == 'ground' && !m.tint)).map((m) => (m.where == 'back' && !wish.city ? m.shown + ' far away' : m.shown)));
      bits.push(...asked, ...things.filter((t) => !asked.includes(t)).slice(0, Math.max(2, 5 - asked.length)));
      const h = uniq(head).join(' and '),
        // Nothing twice: not "old town, low old colourful town" nor "bamboo" after "dense bamboo".
        b = uniq(bits).filter((q, i, l) => !h.toLowerCase().includes(q.toLowerCase()) && !l.slice(0, i).some((p) => p.includes(q)) && !(i && ['old town', 'modern city', 'colourful'].includes(q) && w?.is));
      return h ? h + (b.length ? ': ' + b.join(', ') : '') : b.join(', ');
    };
    if (stretches.length) {
      for (const s of stretches) {
        const at = whereIs(s.at);
        wish.sections.push({ from: +s.from.toFixed(2), to: +s.to.toFixed(2), where: at, name: nameOf(s) ?? list.filter((m) => m.slot === s.at && m.shown).map((m) => m.shown)[0] ?? s.places[0]?.P.label ?? '', place: s.main?.P.id ?? s.season?.id ?? null, feast: feastOf(s), theme: s.theme ?? whole.theme ?? (stretches.some((o) => o != s && o.theme) ? s.must.map((m) => HINT[m.key]).find(Boolean) ?? (s.must.some((m) => ['trees', 'pines', 'species', 'hills', 'crops'].includes(m.key)) ? 'meadow' : null) : null), style: s.style, look: s.look, land: s.land, water: s.water, trees: s.trees, amount: s.amount, colours: { ground: s.ground, trees: s.leaf, walls: s.walls ?? [], roofs: s.roof }, must: s.must.filter((m) => m.asked || !wish.no.has(m.key)).map((m) => m.key), empty: s.places.some((p) => p.P.id == 'nothing'), blend: 0.08, avoid: s.avoid });
      }
    }

    // ---- 7. what is told ----
    const sentence = [];
    // A city lines the whole road: no parts of the drive in it, and nothing said of what else was wished for there.
    const mainCity = wish.city && (whole.main ? whole.main : lead.places.find((p) => p.P.kind == 'city' || canals(p.P)) ?? lead.main);
    const lines = describe(wish.city ? { ...whole, main: mainCity, season: whole.season ?? lead.season, mix: [], places: whole.main ? whole.places : [mainCity] } : whole, null);
    if (lines) sentence.push(lines);
    if (C.whole && !wish.city) sentence.push('everything ' + uniq(C.all.map((c) => (c == 39 && /pink|rosa/.test(String(text).toLowerCase()) ? 'pink (shown as purple)' : colourName[c]))).join(' and ') + ': ' + ['ground', 'plants', 'houses'].filter((k) => k != C.spare).join(C.spare ? ' and ' : ', ').replace(/, (?=houses$)/, ' and '));
    else if (wish.feastColours) sentence.push('in ' + (wish.feast?.colours ?? wish.feastColours).map((c) => (c == 39 && /pink|rosa/.test(plain) ? 'pink (shown as purple)' : colourName[c])).join(' and '));
    else if (C.all.length && !wish.city && !sentence.join().includes(colourName[C.all[0]])) sentence.push('colours: ' + uniq(C.all.map((c) => (c == 39 && /pink|rosa/.test(String(text).toLowerCase()) ? 'pink (shown as purple)' : colourName[c]))).join(' and '));
    if (!wish.city) stretches.forEach((s, i) => {
      const at = whereIs(s.at);
      const d = [describe(s, s.at), ...uniq(s.not.map(wordOf)).map((q) => 'no ' + q.replace(/^no /, ''))].filter(Boolean).join(', ');
      if (d) sentence.push(i && !wish.cities.length && whereIs(stretches[i - 1].at) == at ? 'Then: ' + d.replace(': ', ', ') : { start: 'Start', middle: 'Middle', end: 'End' }[at] + ': ' + d.replace(': ', ', '));
    });
    // "Just grass", "only snow": the bare ground and nothing on it.
    const bare = wish.only && !wish.city && !list.some((m) => m.asked) && live.filter((q) => !q.no);
    if (bare?.length && bare.every((q) => isPlace(q, 'season') && GROUND.test(q.raw ?? ''))) (wish.bareLand = true), sentence.splice(0, 9, { meadow: 'grass', winter: 'snow', desert: 'sand' }[wish.theme] ?? 'grass');
    if (wish.cities.length) {
      const lines = wish.cities.map((e) => {
          const at = { 'first half': 'First half', 'second half': 'Second half', start: 'Start', middle: 'Middle', end: 'End', 'all along': 'All along' }[root.TM.autodecoPrompt?.partOf(e) ?? whereIs((e.from + e.to) / 2)],
            things = uniq(e.must.filter((m) => m.can && !e.no.has(m.key) && !m.soft).sort((a, b) => !!b.asked - !!a.asked).map((m) => INFO[m.key].label)).slice(0, 4);
          return at + ': ' + e.name + ({ winter: ', in snow', desert: ', on sand', autumn: ', in autumn' }[e.theme] ?? '') + (things.length ? ', ' + things.join(', ') : '');
        }),
        first = wish.cities[0].from < 0.02,
        half = wish.cities.length == 1 && { 'first half': 'Second half: ', 'second half': 'First half: ' }[root.TM.autodecoPrompt?.partOf(wish.cities[0])],
        rest = half || 'The rest: ';
      if (!stretches.length && sentence.length) sentence[0] = rest + sentence[0].replace(': ', ', ');
      else if (!sentence.length) sentence.push(rest + 'a scene that suits the track');
      // In the order of the drive, where each part is told of.
      lines.forEach((l, i) => {
        const at = stretches.length ? sentence.findIndex((q) => (/^Start: /.test(q) ? 0 : /^Middle: /.test(q) ? 0.5 : /^End: /.test(q) ? 0.99 : -1) >= wish.cities[i].from) : first ? i : -1;
        at < 0 ? sentence.push(l) : sentence.splice(at, 0, l);
      });
    }
    wish.amounts = (wish.amounts ?? []).filter((a) => a.keys.some((k) => can(k, null)) || !wish.cannot.push({ key: 'plan', asked: a.said, nearest: 'left out', own: true }));
    for (const a of wish.amounts) sentence.push(a.said);
    if (wish.city && wish.amounts?.length) for (const a of wish.amounts.splice(0)) wish.cannot.push({ key: 'plan', asked: a.said, nearest: 'a city is the same from its start to its end', own: true }), sentence.pop();
    // Refused at one part of the drive ("no houses at the end"): none of it stays there.
    for (const s of stretches) for (const q of s.not) if (q.t == 'thing' && !wish.city) (wish.amounts ??= []).push({ key: q.k, keys: s.avoid, label: INFO[q.k].label, curve: [[0, 1], [s.from, 1], [s.from + 0.001, 0], [s.to, 0], [s.to + 0.001, 1], [1.01, 1]], said: null });
    for (const m of list) for (const w of m.notAt ?? []) if (!wish.city) (wish.amounts ??= []).push({ key: m.key, keys: kin(m.key), label: INFO[m.key].label, curve: [[0, 1], [{ start: 0, middle: 0.33, end: 0.67 }[w], 1], [{ start: 0.001, middle: 0.331, end: 0.671 }[w], 0], [{ start: 0.33, middle: 0.67, end: 1 }[w], 0], [{ start: 0.331, middle: 0.671, end: 1.01 }[w], 1], [1.02, 1]], said: null });
    if (wish.gentle) for (const i in sentence) sentence[i] = String(sentence[i]).replace('bare trees and a haunted house', 'pumpkins and hay in the autumn');
    if (wish.gentle) sentence.push('not scary');
    if (noWords.length) sentence.push('no ' + uniq(noWords.map((q) => q.replace(/^no /, ''))).join(', no '));
    if (wish.only && live.some((q) => !q.no)) sentence.push('nothing else');
    const away = uniq((wish.clearOf ?? []).map((k) => INFO[k]?.label).filter(Boolean));
    if (wish.colours.road && able.has('roadColour')) sentence.push(colourName[wish.colours.road] + ' road');
    if (wish.clear && able.has('clear')) sentence.push(away.length ? away.join(' and ') + ' well away from the road' : 'free space beside the road');
    else if (wish.clear === 0) sentence.push('close to the road');
    wish.reading = sentence.map((q) => q.replace(/^./, (c) => c.toUpperCase())).join('. ');
    if (!wish.reading && wish.aside.length) wish.reading = ONLY_DECO;
    if (!wish.reading && list.some((m) => m.asked)) wish.reading = 'Nothing in it I can build. Auto deco picks a scene that suits the track';
    if (!wish.reading) wish.reading = wish.free || !wish.missed.length ? 'Your choice left open: a scene that suits the track' : 'Nothing in it I know. Auto deco picks a scene that suits the track';
    if (wish.unknown && wish.reading) wish.reading = wish.unknown.replace(/^./, (c) => c.toUpperCase()) + ' (not a name I know): ' + wish.reading;

    // A joke is no place: something silly is built, and he is told that the word itself says nothing to me.
    for (const q of live) if (q.t == 'place' && q.k == 'silly' && !q.no && /^(skibidi|toilet|brainrot|sigma|ohio)s?$/.test(q.raw ?? '')) wish.missed.push(q.raw);
    // Not possible, with the nearest thing we do.
    for (const m of list) {
      if (m.can || m.soft) continue;
      const I = INFO[m.key],
        near = wish.city ? 'left out, not in a city yet' : BY_HOMES.includes(m.key) ? 'left out, they stand by houses only' : I.nearSay || (I.near && INFO[I.near].label);
      if (m.key == 'signs' && !m.asked && wish.no.has('neon')) continue;
      // Of what the player did not name only the first things that make the place.
      if (!m.asked && !lead.main?.P.must.slice(0, 2).some((q) => q.key == m.key)) continue;
      wish.cannot.push({ key: m.key, asked: m.label, nearest: near || 'left out', own: m.asked });
    }
    if (wish.city && lead.main && !FEASTS[lead.main.P.id] && lead.main.P.id != (HOME[wish.city] ?? wish.city) && lead.main.P.id != 'cyberpunk') wish.cannot.unshift({ key: 'style', asked: wish.title, nearest: 'built like ' + root.TM.autodecoCity.STYLES[wish.city].name.replace(/^The /, 'a ') + ', it has no plan of its own yet', own: true });
    const moods = uniq(live.filter((q) => wish.city && q.t == 'place' && !q.no && PLACES[q.k].group == 'mood' && PLACES[q.k].label && !['simple', 'modern', 'futuristic', 'modest', 'detailed', 'rich', 'night', 'sunset', 'daytime', 'rainy'].includes(q.k)).map((q) => q.raw ?? q.k));
    if (wish.forCars && wish.city) wish.cannot.push({ key: 'plan', asked: 'a place for cars alone', nearest: 'they are parked along the streets of a city', own: true });
    if (wish.city && lead.main?.P.style == 'cyber' && wish.no.has('neon')) wish.cannot.push({ key: 'style', asked: lead.main.P.label + ' without neon', nearest: 'a dense city of plain towers, nothing else about it looks like the future', own: true });
    if (moods.length && !wish.feast) wish.cannot.push({ key: 'mood', asked: moods.join(', '), nearest: 'a city keeps its own look', own: true });
    // A city at one part of the drive only, or on land that is told of.
    const cityPart = !wish.city && live.find((q) => isPlace(q) && !q.no && PLACES[q.k].kind == 'city');
    if (cityPart && !wish.must.some((m) => m.key == 'factory' || m.key == 'crane')) wish.cannot.push({ key: 'plan', asked: PLACES[cityPart.k].label, nearest: 'a city can only line the whole road, here it is land with houses', own: true });
    // A city of one colour or a small one, and land named beside it.
    if (wish.city) {
      const small = live.find((q) => isPlace(q) && !q.no && PLACES[q.k].kind == 'city' && q.size < 0),
        land = uniq(live.filter((q) => isPlace(q, 'kind') && !q.no && RURAL.includes(q.k)).map((q) => q.raw ?? q.k).concat(list.filter((m) => m.asked && m.key == 'trees' && /^(forest|woods?|woodland|jungle)$/.test(m.raw)).map((m) => m.raw)));
      if (small) wish.cannot.push({ key: 'plan', asked: 'small', nearest: 'a city lines the whole road', own: true });
      if (land.length) wish.cannot.push({ key: 'plan', asked: land.join(', '), nearest: 'the whole map is the city', own: true });
    }
    const dye = uniq(live.filter((q) => isPlace(q) && !q.no && PLACES[q.k].group != 'season').flatMap((q) => (q.colours ?? []).map((c) => c.k)).concat(C.all.map((c) => colourName[c])));
    if (wish.city && dye.length) wish.cannot.push({ key: 'plan', asked: dye.join(' and '), nearest: 'a city keeps its own colours', own: true });
    const hour = uniq(live.filter((q) => !q.no && ['night', 'sunset', 'daytime'].includes(q.k)).map((q) => q.raw));
    if (hour.length || live.some((q) => !q.no && DARK.includes(q.k))) wish.cannot.push({ key: 'time', asked: hour.join(', ') || 'a dark sky', nearest: 'the time of day stays as it is, set it in the track settings', own: true });
    const feasts = [wish.feast, ...wish.sections.map((s) => s.feast)].filter(Boolean);
    if (!hour.length && feasts.some((f) => ['newyear', 'halloween', 'diwali', 'hanukkah'].includes(f.key)) && !live.some((q) => !q.no && DARK.includes(q.k))) wish.cannot.push({ key: 'time', asked: 'a night sky', nearest: 'the time of day stays as it is; set it to night in the track settings and the lamps glow', own: true });
    // What of a holiday is not to be had as it was said.
    if (feasts.length) {
      const by = (k) => live.some((q) => q.k == k && !q.no);
      if (/\bfestival of lights?\b/.test(plain) && feasts.some((f) => f.key == 'hanukkah') && !/\bc?hann?u|menorah|jewish/.test(plain)) wish.cannot.push({ key: 'plan', asked: 'festival of lights', nearest: 'read as Hanukkah, type "Diwali" for that one', own: true });
      const on = new RegExp('\\b(cact(?:us|i)|palms?|palm trees|trees|bushes|rocks|bridges?|mountains?) (?:\\w+ )?(?:with|in|full of|covered in|covered with) (?:(?:many|lots of|christmas|fairy|string|coloured|colorful|colourful) )*lights?\\b|\\blights? (?:on|in|around|over) (?:(?:all|the|every|each) )*(cact(?:us|i)|palms?|palm trees|trees|bushes|rocks|bridges?|mountains?)\\b').exec(plain);
      if (on && !(/^trees$/.test(on[1] ?? on[2]) && feasts.some((f) => f.key == 'christmas'))) wish.cannot.push({ key: 'plan', asked: 'lights on the ' + (on[1] ?? on[2]).replace(/^cactus$/, 'cacti'), nearest: 'they stand beside the road', own: true });
      if (by('rabbit') === false && /\bbunn(?:y|ies)\b|\brabbits?\b/.test(plain) && !wish.cannot.some((c) => /rabbit|bunn/.test(c.asked)) && !wish.missed.some((w) => /rabbit|bunn/.test(w))) wish.cannot.push({ key: 'plan', asked: 'rabbits', nearest: 'left out', own: true });
    }
    if (/\b(?:falling snow|snow ?fall(?:s|ing)?|snow (?:is )?falling|snowing)\b/i.test(text)) wish.cannot.push({ key: 'weather', asked: 'falling snow', nearest: 'it lies on the ground, nothing falls in the game', own: true });
    if (live.some((q) => !q.no && q.k == 'underwater')) wish.cannot.push({ key: 'under', asked: 'being under water', nearest: 'a map cannot be under water, it gets much water instead', own: true });
    if (said('rainy')) wish.cannot.push({ key: 'weather', asked: said('rainy').raw, nearest: 'there is no weather in the game', own: true });
    const pink = live.some((q) => q.colours?.some((c) => c.k == 'pink')) || ((C.all.includes(39) || wish.feastColours?.includes(39)) && T.some((x) => x.t == 'colour' && x.k == 'pink'));
    if (pink) wish.cannot.push({ key: 'pink', asked: 'pink', nearest: 'purple, the game has no pink', own: true });
    const themes = uniq([whole.theme, ...stretches.map((s) => s.theme)].filter(Boolean)),
      differ = themes.length > 1 || (stretches.length > 1 && themes.length && stretches.some((s) => s.theme != stretches[0].theme)) || (!has && themes.length == 1 && stretches.length == 1);
    if (wish.colours.road && !able.has('roadColour')) wish.cannot.push({ key: 'roadColour', asked: colourName[wish.colours.road] + ' road', nearest: 'the colour of the road is chosen with the land', own: true });
    if (wish.clear && !able.has('clear')) wish.cannot.push({ key: 'clear', asked: 'more free space beside the road', nearest: 'the road itself is always kept clear', own: true });
    if (list.some((m) => m.side) && !able.has('sides')) wish.cannot.push({ key: 'sides', asked: 'things on one side of the road', nearest: 'they stand where there is room', own: true });
    if (wish.cut) wish.cannot.push({ key: 'cut', asked: 'the middle of a text this long', nearest: 'only its start and end were read', own: true });
    const told = stretches.filter((s) => s.places.length || s.must.length);
    if (stretches.some((s) => s.not.length) && (!able.has('sections') || wish.city)) wish.cannot.push({ key: 'part', asked: stretches.flatMap((s) => uniq(s.not.map(wordOf)).map((q) => 'no ' + q.replace(/^no /, '') + ' only at the ' + whereIs(s.at))).join(', '), nearest: 'not kept to one part yet', own: true });
    if (told.length && (!able.has('sections') || wish.city)) wish.cannot.push({ key: 'sections', asked: differ ? 'different land along the drive' : 'things at one part of the drive', nearest: wish.city ? 'the whole map is the city' : differ && wish.theme ? 'the whole map in ' + PLACES[wish.theme].label + (stretches.length > 1 && !has && wish.theme == stretches[0].theme ? ', as at the start' : '') : 'they stand where there is room', own: true });
    if (C.ground && !able.has('groundColour') && (list.some((m) => m.key == 'ground' && m.asked) || C.all.includes(32) || live.some((q) => q.k == 'desert' && q.colours?.length))) wish.cannot.push({ key: 'groundColour', asked: colourName[C.ground] + ' ground', nearest: "the season's own ground", own: true });

    answer(wish);
    // Every word that was read, with what it was taken for.
    for (const q of live) {
      const I = q.t == 'thing' ? INFO[q.k] : null,
        name = q.land && q.no ? 'no ' + q.said : I ? (q.no ? 'no ' + (q.k == 'house' && ANYBUILT.test(q.raw) ? 'buildings' : INFO[q.k].label) : list.find((m) => m.key == q.k && m.asked)?.label ?? I.label) : (q.no ? 'no ' : '') + (q.k == 'winter' && q.no ? 'snow' : PLACES[q.k].label);
      wish.heard.push(name + (I && !q.no && !can(q.k, wish.city) && !list.some((m) => m.key == q.k && m.can) ? ` (closest: ${wish.city ? 'left out' : I.nearSay || (I.near ? INFO[I.near].label : 'left out')})` : ''));
    }
    wish.heard = uniq(wish.heard);
    wish.missed = uniq(wish.missed);
    return wish;
  }

  // The lines under the box: {reading, not: 'neon signs (closest: lamps)', unknown: 'zorp', fixed: 'mountian = mountain'}.
  function tell(wish) {
    const own = wish.cannot.filter((c) => c.own),
      more = wish.cannot.filter((c) => !c.own);
    return {
      reading: wish.reading,
      not: [...own, ...more].slice(0, 6).map((c) => (['aside', 'under', 'mood', 'plan', 'style', 'time', 'weather', 'pink', 'sections', 'groundColour', 'roadColour', 'clear', 'sides', 'cut', 'part', 'number'].includes(c.key) ? `${c.asked} (${c.nearest})` : `${c.asked} (closest: ${c.nearest})`.replace('(closest: left out', '(left out'))).join('; '),
      unknown: wish.missed.join(', '),
      fixed: wish.fixed.map(([a, b]) => `${a} = ${b}`).join(', '),
    };
  }
  // Examples for the box: two holidays of the season first, then other kinds of wishes. (The panel asks once; no map depends on it.)
  const HOLIDAYS = [
    ['New Year with fireworks', 'Lunar New Year'], ['Lunar New Year', "Valentine's Day"], ["St Patrick's Day", 'Easter'], ['Easter', 'birthday party'], ['birthday party', 'Easter without houses'], ['4th of July', 'birthday party'],
    ['4th of July', 'birthday party'], ['birthday party', 'harvest festival'], ['harvest festival', 'Halloween'], ['Halloween', 'Diwali'], ['Thanksgiving', "Santa's village"], ["Santa's village", 'New Year in New York'],
  ];
  const chips = (month = new Date().getMonth()) => [...HOLIDAYS[month], 'Tokyo', 'New York but snowy', 'beach, then jungle', 'autumn forest, no houses'];

  let before = null; // the panel asks at every key, the engine once more: the same text is read once
  const memo = (text) => (before?.text === text && before.n == able.size && before.city == root.TM.autodecoCity ? before.make() : ((before = { text, n: able.size, city: root.TM.autodecoCity, make: () => read(text) }), before.make()));
  root.TM.autodecoPlaces = { read: memo, tell, able, can, PLACES, THINGS: INFO, FEASTS, chips, get CHIPS() { return chips(); }, words: { known, nearest, threeOf, lookUp, marks, inNames } };
})();
