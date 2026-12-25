// Auto deco's text box: turns what the player typed ("snowy village with a big lake and 2 dragons, no bridges") into
// wishes for the map. Runs in the page, nothing is sent anywhere. Loaded before tm_autodeco_land.js.
// read(text) -> wishes: a word list with other names for everything we can build, small typos forgiven, "no" and
//   "without", numbers, "lots of" and "few", big and small, and colours for roofs, walls and trees.
// compose(wish, stories, theme, scene, r) -> the map's scene: the one of ours that fits the wishes best, with what was
//   asked for put in and what was not wanted taken out. What the player did not mention stays up to the seed, and where
//   everything goes is still worked out from the track (tm_autodeco_land.js).
(function () {
  'use strict';
  const root = typeof self != 'undefined' ? self : globalThis;
  root.TM = root.TM || {};

  // What there is, by what it is called. A star ends a word that may go on (dino* is dinosaurs too).
  const THINGS = {
    // creatures
    dinosaurs: 'dino* jurassic prehistoric cretaceous raptor*',
    animals: 'animal* wildlife creature* beast* zoo',
    hunter: 't-rex|t rex|trex|tyrannosaur*|rex|carnivore*|allosaur*',
    sail: 'spinosaur*|dimetrodon*|spino',
    longneck: 'long neck*|longneck*|brachiosaur*|brontosaur*|diplodocus|sauropod*|brachio',
    plated: 'stegosaur*|stego',
    horned: 'triceratops|trike*|styracosaur*',
    rhino: 'rhino*',
    cow: 'cow cows cattle',
    sheep: 'sheep lamb lambs',
    // buildings
    village: 'village* town* city cities hamlet settlement* neighbourhood neighborhood street* lane lanes alley* avenue*',
    house: 'house* home* cottage* hut* cabin* building*',
    manor: 'manor* mansion* villa* estate',
    inn: 'inn* tavern* pub hotel*',
    church: 'church* chapel* cathedral*',
    tower: 'tower* watchtower* keep turret*',
    barn: 'barn* stable* shed*',
    windmill: 'windmill* mill*',
    lighthouse: 'lighthouse*|light house*',
    castle: 'castle* fortress* fort palace* citadel* stronghold*',
    temple: 'temple* shrine* parthenon',
    pagoda: 'pagoda*',
    torii: 'torii*',
    pyramid: 'pyramid* ziggurat*',
    aqueduct: 'aqueduct*',
    obelisk: 'obelisk* monolith*',
    well: 'well wells',
    market: 'market*',
    row: 'row|rows|townhouse*|town house*|terraced house*',
    camp: 'camp camps campsite* tent* campfire*',
    ship: 'ship* galleon* longship*',
    boat: 'boat* sailboat* fishing',
    // the land
    water: 'lake* pond* water sea ocean* river* stream* lagoon* bay',
    waterfall: 'waterfall*|water fall*',
    tunnel: 'tunnel* cave caves cavern*',
    bridge: 'bridge*',
    arch: 'arch bridge*|arched bridge*|stone bridge*',
    viaduct: 'viaduct*',
    trestle: 'trestle*|wooden bridge*|wood bridge*',
    suspension: 'suspension*|golden gate',
    stayed: 'cable stayed|cable bridge*',
    truss: 'truss*|steel bridge*|iron bridge*',
    covered: 'covered bridge*',
    trees: 'tree* forest* wood woods woodland* grove* jungle* bush* plant*',
    pines: 'pine* fir firs spruce* conifer* evergreen*',
    palms: 'palm*',
    cacti: 'cactus* cacti',
    mountains: 'mountain* peak* summit*',
    hills: 'hill* hilly slope* terrain valley*',
    cliffs: 'cliff* canyon* gorge* ravine* mesa* badland* rock rocks rocky crag*',
    flat: 'flat plain plains flatland* steppe* field*',
    roofs: 'roof*',
    walls: 'wall*',
  };
  // Words that stand for a whole picture: a season, a kind of place, and what belongs in it.
  const PICTURES = {
    winter: { words: 'winter* snow* ice icy frozen arctic cold frost* polar', theme: 'winter' },
    desert: { words: 'desert* sand sandy dune* sahara dry arid', theme: 'desert' },
    autumn: { words: 'autumn* fall october maple* foliage', theme: 'autumn' },
    meadow: { words: 'summer* spring meadow* green grassy grass lush countryside', theme: 'meadow' },
    egypt: { words: 'egypt* pharaoh* nile', theme: 'desert', want: ['pyramid', 'obelisk'] },
    oasis: { words: 'oasis', theme: 'desert', want: ['water', 'palms', 'village'] },
    western: { words: 'western* cowboy*', theme: 'desert', want: ['village', 'cliffs', 'cacti'] },
    arabia: { words: 'arab* moroc* persian bazaar', theme: 'desert', want: ['village'], look: 'adobe' },
    savanna: { words: 'savanna* safari* africa*', theme: 'desert', want: ['rhino'] },
    japan: { words: 'japan* asia* chinese china zen samurai ninja kyoto', theme: 'autumn', want: ['pagoda', 'torii', 'village'], look: 'east' },
    sandstone: { words: 'sandstone', theme: 'desert', look: 'sandstone' },
    rome: { words: 'roman* rome greek* greece classical', want: ['temple', 'aqueduct'], look: 'marble' },
    alps: { words: 'alps alpine swiss chalet* tyrol* austria*', theme: 'winter', want: ['village', 'mountains', 'pines'], look: 'alpine' },
    viking: { words: 'viking* nordic norse scandinavia* norway', theme: 'winter', want: ['ship', 'village', 'pines', 'water'], look: 'alpine' },
    medieval: { words: 'medieval middle ages knight* kingdom* fairytale* fairy fantasy king queen', want: ['castle', 'village'] },
    farm: { words: 'farm* rural harvest* barnyard', want: ['barn', 'windmill', 'house'] },
    harbour: { words: 'harbour* harbor* port coast* seaside dock* pirate* beach*', want: ['water', 'boat', 'lighthouse'] },
    christmas: { words: 'christmas* xmas santa', theme: 'winter', want: ['village', 'pines'] },
    ruins: { words: 'ruin* ancient abandoned lost overgrown old', ruin: true },
    nature: { words: 'nature natural wild wilderness peaceful', kind: 'wild' },
  };
  // Asked for often, not something we have: the nearest thing we do.
  const NEAREST = {
    ...Object.fromEntries('horse horses pony ponies deer stag stags moose elk reindeer bear bears camel camels zebra zebras donkey donkeys bison buffalo'.split(' ').map((k) => [k, 'cow'])),
    ...Object.fromEntries('elephant elephants giraffe giraffes mammoth mammoths hippo hippos crocodile crocodiles alligator alligators'.split(' ').map((k) => [k, 'rhino'])),
    ...Object.fromEntries('dragon dragons monster monsters godzilla'.split(' ').map((k) => [k, 'hunter'])),
    goat: 'sheep', goats: 'sheep', llama: 'sheep', llamas: 'sheep', ankylosaurus: 'plated', statue: 'obelisk', skyscraper: 'tower', skyscrapers: 'tower', school: 'manor', shop: 'inn', shops: 'inn', monastery: 'church' };
  const COLOURS = { red: 33, orange: 34, yellow: 35, gold: 35, golden: 35, green: 36, teal: 37, turquoise: 37, cyan: 37, blue: 38, navy: 38, purple: 39, pink: 39, violet: 39, brown: 40, black: 32, dark: 32, grey: 1, gray: 1, white: 2, beige: 3, cherry: 39, sakura: 39 };
  const NUMBERS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, couple: 2, pair: 2, few: -1, several: 4, single: 1 };
  const MORE = new Set('lots many much more tons full loads plenty dense thick huge big large giant massive tall high enormous'.split(' ')),
    LESS = new Set('few fewer less little sparse small tiny low light mini'.split(' ')),
    SIZES = new Set('huge big large giant massive tall high enormous small tiny low little mini'.split(' ')),
    NOT = new Set('no not without none never dont remove except minus zero hate avoid instead'.split(' ')),
    // Words that say nothing about the deco, so that no typo rule turns them into something.
    PLAIN = new Set('a an the of and or with in on at to by for from some my me i it is are be as like make made want need please would should can could that this these those there them its have has near next beside around along over under between behind up down very really just only kind sort style themed theme deco decoration decorate decorated map track road place places world scene looking look looks feel vibe nice cool beautiful pretty good best lots lot bunch where which who what when but also plus then into through across every each all any other something things thing stuff add put give get chasing standing walking swimming hiding watching living full real realistic get build built building create big'.split(' '));

  // ---- the word list, ready to look things up in ----
  const exact = new Map(), // word or phrase -> what it means
    starts = []; // [start of a word, what it means]
  const learn = (list, means) => {
    for (const w of list.includes('|') ? list.split('|') : list.split(' ')) (w.endsWith('*') ? starts.push([w.slice(0, -1), means]) : exact.set(w, means));
  };
  for (const k in THINGS) learn(THINGS[k], { thing: k });
  for (const k in PICTURES) learn(PICTURES[k].words, { picture: k });
  for (const k in NEAREST) exact.set(k, { thing: NEAREST[k], nearest: k });
  starts.sort((a, b) => b[0].length - a[0].length);

  // How many letters have to be changed, added, dropped or swapped to get from a to b (over most: not worth knowing).
  function typos(a, b, most) {
    if (Math.abs(a.length - b.length) > most) return 9;
    let p2 = null,
      p = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const c = [i];
      for (let j = 1; j <= b.length; j++) {
        c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] == b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] == b[j - 2] && a[i - 2] == b[j - 1]) c[j] = Math.min(c[j], p2[j - 2] + 1);
      }
      p2 = p;
      p = c;
    }
    return p[b.length];
  }
  function lookUp(w) {
    if (exact.has(w)) return exact.get(w);
    // The rest of the word may only be an ending: "bears", not "beard".
    const s = starts.find(([k]) => w.startsWith(k) && (k.length > 4 || /^(s|es|y|ed|ing|ish|like|saurs?|osaurs?|al|\w{0,2}land)?$/.test(w.slice(k.length))));
    if (s) return s[1];
    if (w.length < 4 || PLAIN.has(w) || w in COLOURS || w in NUMBERS || MORE.has(w) || LESS.has(w)) return null;
    let best = null,
      least = w.length > 6 ? 3 : 2;
    const single = w.replace(/s$/, '');
    for (const [k, m] of [...exact, ...starts]) {
      if (k.length < 4 || k.includes(' ') || k[0] != w[0]) continue;
      const d = Math.min(typos(w, k, 2), typos(single, k, 2));
      if (d < least) (least = d), (best = m);
    }
    return best;
  }

  // {want: Map(thing -> {n, size, colour}), no: Set, theme, look, ruin, kind, heard: [words], missed: [words]}
  function read(text) {
    if (root.TM.autodecoPlaces) return root.TM.autodecoPlaces.read(text); // the word lists here are for when that file is not there
    const wish = { want: new Map(), no: new Set(), theme: null, look: null, ruin: null, kind: null, only: false, heard: [], missed: [] };
    const words = String(text ?? '')
      .slice(0, 400)
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f'\u2019]/g, '')
      .match(/[a-z]+|\d+|[,.;!?]/g);
    if (!words) return wish;
    let not = false,
      n = null,
      size = 0,
      colour = null,
      said = null; // the colour's word
    const clear = () => {
      if (said) wish.missed.push(said);
      (n = colour = said = null), (size = 0);
    };
    const want = (k, m, more = {}) => {
      if (not) {
        wish.no.add(k);
        wish.want.delete(k);
        return;
      }
      wish.no.delete(k);
      const w = wish.want.get(k) ?? { n: null, size: 0, colour: null };
      wish.want.set(k, { n: more.n ?? w.n, size: more.size || w.size, colour: more.colour ?? w.colour });
    };
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      if (/[,.;!?]/.test(w) || w == 'but') {
        clear();
        not = false;
        continue;
      }
      if (w == 'only') {
        wish.only = true;
        continue;
      }
      if (NOT.has(w)) {
        clear();
        not = true;
        continue;
      }
      // "no trees and a lake": an article after "and" starts something that is wanted again.
      if (not && (w == 'and' || w == 'with') && /^(a|an|the|some|lots|many|big|with|\d+)$/.test(words[i + 1] ?? '')) {
        not = false;
        continue;
      }
      // Two words that mean one thing.
      const two = i + 1 < words.length ? w + ' ' + words[i + 1] : '';
      let m = two && (exact.get(two) ?? starts.find(([k]) => k.includes(' ') && two.startsWith(k))?.[1]),
        text1 = w;
      if (m) (text1 = two), i++;
      else {
        if (/^\d+$/.test(w)) {
          n = Math.min(12, +w);
          if (!n) not = true;
          continue;
        }
        if (w in NUMBERS && !exact.has(w)) {
          if (NUMBERS[w] > 0) n = NUMBERS[w];
          else size = -1;
          continue;
        }
        if (MORE.has(w) || LESS.has(w)) {
          size = MORE.has(w) ? 1 : -1;
          if (!SIZES.has(w) && n == null) n = size > 0 ? 0 : null; // 0: as many as there is room for
          continue;
        }
        m = lookUp(w);
        // A colour's word can be a season's too: "green trees" is a colour, "green hills" a meadow.
        if (w in COLOURS) {
          const next = lookUp(words[i + 1] ?? '')?.thing;
          if (!m || ['roofs', 'walls', 'house', 'village', 'trees', 'castle', 'tower', 'church', 'manor', 'inn', 'barn'].includes(next)) {
            colour = COLOURS[w];
            said = w;
            continue;
          }
        }
        if (!m) {
          if (!PLAIN.has(w) && w.length > 2) wish.missed.push(w);
          continue;
        }
      }
      wish.heard.push((not ? 'no ' : '') + (m.nearest ? `${m.nearest} (closest: ${NAMES[m.thing] ?? m.thing})` : NAMES[m.thing] ?? m.thing ?? text1));
      if (m.thing) {
        const paints = ['roofs', 'walls', 'house', 'village', 'trees', 'castle', 'tower', 'church', 'manor', 'inn', 'barn'].includes(m.thing);
        want(m.thing, m, { n, size, colour: paints ? colour : null });
        if (paints) said = null;
      } else {
        const p = PICTURES[m.picture];
        if (!not) {
          if (p.theme) wish.theme = wish.theme && !p.want ? p.theme : wish.theme ?? p.theme;
          (wish.look = p.look ?? wish.look), (wish.ruin = p.ruin ?? wish.ruin), (wish.kind = p.kind ?? wish.kind);
        } else if (p.ruin) wish.ruin = false;
        for (const k of p.want ?? []) if (!wish.want.has(k)) want(k, m);
      }
      clear();
    }
    clear();
    wish.heard = [...new Set(wish.heard)];
    wish.missed = [...new Set(wish.missed)];
    return wish;
  }
  const NAMES = { hunter: 'T. rex', sail: 'spinosaurus', longneck: 'longneck', plated: 'stegosaurus', horned: 'triceratops', cow: 'cows', water: 'water', arch: 'arch bridge', trestle: 'trestle bridge', suspension: 'suspension bridge', stayed: 'cable-stayed bridge', truss: 'truss bridge', covered: 'covered bridge', row: 'row of houses' };

  const BEASTS = ['longneck', 'horned', 'plated', 'rhino', 'cow', 'sheep', 'hunter', 'sail'],
    LONERS = new Set(['hunter', 'sail']),
    MAIN = ['castle', 'pyramid', 'pagoda', 'church', 'lighthouse', 'windmill', 'temple', 'tower', 'aqueduct', 'obelisk', 'torii', 'barn'],
    IN_TOWN = ['manor', 'inn', 'house', 'well', 'market', 'row', 'camp'],
    OF_LAND = ['waterfall', 'tunnel'],
    SPANS = ['arch', 'viaduct', 'trestle', 'suspension', 'stayed', 'truss', 'covered'];
  const slots = (s) => ['main', 'town', 'far', 'afloat', 'herd', 'others'].flatMap((k) => s[k] ?? []).concat(s.alone ?? []);

  function compose(wish, stories, themeName, scene, r) {
    const W = wish.want,
      has = (k) => W.has(k),
      things = [...W.keys()],
      wanted = [...BEASTS, ...MAIN, ...IN_TOWN, 'ship', 'boat'].filter(has);
    // Whether the player described something, more than a season or a mood: then nothing big comes that was not asked for.
    const told = wish.reading != null && (!!wish.must?.some((m) => m.asked && !m.soft) || !!(wish.place ?? wish.kindOf)),
      small = wish.want.get('village')?.size < 0,
      FITS = new Set(small ? ['church', 'windmill', 'barn', 'well'] : ['church', 'windmill', 'barn', 'well', 'manor', 'inn', 'market']); // go with any village
    // The scene of ours with the most of what was asked for in it; the seed settles a draw.
    const town = has('village') || IN_TOWN.some(has),
      dinos = has('dinosaurs'),
      beasts = dinos || has('animals') || BEASTS.some(has);
    const rate = (s) => {
      const all = slots(s);
      let v = r() * 0.9;
      for (const k of wanted) if (all.includes(k)) v += 2;
      for (const k of MAIN) if (has(k) && s.main?.includes(k)) v += 2;
      for (const k of wish.no) if (all.includes(k)) v -= 1;
      if (wish.no.has('village') && s.town) v -= 3;
      if (wish.no.has('animals') && s.kind == 'wild') v -= 4;
      if (town && s.town) v += 2;
      if (beasts && s.kind == 'wild') v += town || MAIN.some(has) ? 1 : 3;
      if (dinos) v += all.some((k) => ['longneck', 'horned', 'plated', 'hunter', 'sail'].includes(k)) ? 3 : 0;
      // A place that is told of is no castle and no harbour by itself.
      if (told) for (const k of s.main ?? []) if (!has(k) && !(town && FITS.has(k))) v -= 3;
      if (told && !town && s.town?.length) v -= 1.5;
      if (wish.kind == s.kind) v += 2;
      if (wish.ruin) v += (s.ruin ? 2 : 0) + (s.kind == 'old' ? 2 : 0);
      if (wish.look && s.look == wish.look) v += 2;
      if (scene && scene != 'any' && s.kind == scene) v += things.length ? 1.5 : 9;
      return v;
    };
    const base = stories.map((s) => [rate(s), s]).sort((a, b) => b[0] - a[0])[0][1];
    const s = { ...base, count: {} };
    for (const k of ['main', 'town', 'far', 'afloat', 'herd', 'others']) s[k] = [...(base[k] ?? [])];
    if (wish.look) s.look = wish.look;
    if (wish.ruin != null) s.ruin = wish.ruin;

    // ---- put in what was asked for ----
    if (told) {
      for (const k of ['main', 'far']) s[k] = s[k].filter((q) => has(q) || (town && FITS.has(q)));
      if (!town) s.town = [];
      s.afloat = s.afloat.filter(has);
      if (!beasts) (s.herd = []), (s.others = []), (s.alone = null);
    }
    if (dinos && !['longneck', 'horned', 'plated'].some((k) => s.herd.includes(k) || has(k))) {
      s.herd = [r.pick(['longneck', 'horned', 'plated'])];
      s.others = ['plated', 'longneck'].filter((k) => !s.herd.includes(k));
      if (!wish.no.has('hunter')) s.alone = 'hunter';
    }
    if (has('animals') && !s.herd.length) s.herd = [themeName == 'desert' ? 'rhino' : 'cow'];
    const asked = BEASTS.filter(has);
    if (asked.length) {
      const lone = asked.filter((k) => LONERS.has(k) && (W.get(k).n ?? 1) == 1);
      const herds = asked.filter((k) => k != lone[0]);
      if (lone[0]) s.alone = lone[0];
      if (herds.length) (s.herd = herds.slice(0, 3)), (s.others = dinos ? s.others.filter((k) => !herds.includes(k)) : []);
      else if (!dinos && !s.herd.some((k) => slots(base).includes(k) && base.kind == 'wild')) s.herd = [];
      if (herds.includes(s.alone)) s.alone = null;
      for (const k of herds) s.count[k] = W.get(k).n === 0 ? 8 : W.get(k).n ?? (LONERS.has(k) ? 2 : null);
    }
    const mains = MAIN.filter(has);
    if (mains.length) {
      s.main = [mains[0]];
      s.far = [...mains.slice(1), ...s.far.filter((k) => !mains.includes(k))];
      for (const k of mains) for (let i = 1; i < (W.get(k).n === 0 ? 4 : W.get(k).n ?? 1); i++) s.far.unshift(k);
    }
    if (town && !s.town.length) (s.town = ['house', 'inn', 'house', 'well', 'house']), (s.townLook ??= wish.look ? undefined : { winter: 'alpine', desert: 'adobe', autumn: 'timber' }[themeName] ?? 'timber');
    for (const k of IN_TOWN) {
      if (!has(k) || (k == 'house' && W.get(k).n == null)) continue;
      const n = W.get(k).n === 0 ? 8 : W.get(k).n ?? 1;
      s.town = [...Array(Math.min(10, n)).fill(k), ...s.town.filter((q) => q != k)];
    }
    if (has('house') && W.get('house').size < 0 && !has('village')) s.town = ['house', 'house', 'house', ...IN_TOWN.filter((k) => k != 'house' && has(k))];
    if (has('village')) {
      const { n, size } = W.get('village');
      if (size > 0 || n === 0) s.town = [...s.town, ...s.town.filter((k) => k != 'well'), 'manor', 'inn'].slice(0, 14);
      else if (size < 0) s.town = ['house', 'house', 'house', ...s.town.filter((k) => k != 'house' && has(k)), 'well', 'house'].slice(0, 6);
    }
    for (const k of ['ship', 'boat']) if (has(k)) s.afloat = [...Array(Math.min(4, W.get(k).n || 1)).fill(k), ...s.afloat.filter((q) => q != k)];

    // "Only": nothing but what was named.
    if (wish.only && (things.length || told)) {
      if (!['trees', 'pines', 'palms', 'cacti'].some(has)) wish.no.add('trees');
      if (!has('bridge') && !SPANS.some(has)) wish.no.add('bridge');
      for (const k of ['main', 'far', 'afloat']) s[k] = s[k].filter(has);
      if (!town) s.town = [];
      if (!beasts) (s.herd = []), (s.others = []), (s.alone = null);
      else if (!dinos && !has('animals')) (s.others = []), (s.alone = has(s.alone) ? s.alone : null);
    }

    // ---- the land ----
    const land = [...base.land];
    if (has('mountains')) (land[0] = Math.max(land[0] * 1.6, 16)), (land[1] = Math.max(land[1], 0.6));
    if (has('hills')) (land[0] *= 1.25), (land[1] *= 0.5);
    if (has('cliffs')) (land[1] = 0.95), (land[0] = Math.max(land[0], 10));
    for (const k of ['mountains', 'hills', 'cliffs']) if (has(k)) land[0] *= 1 + 0.35 * W.get(k).size;
    if (has('flat') || wish.no.has('mountains') || wish.no.has('hills')) land[0] = 3;
    if (wish.no.has('cliffs') || (has('flat') && !has('cliffs'))) land[1] = 0.05;
    s.land = [Math.min(24, land[0]), land[1]];
    if (has('water')) s.water = [18, Math.max(26, base.water), 46][W.get('water').size + 1];
    if (has('waterfall')) (s.water = Math.max(s.water, 30)), (s.land[0] = Math.max(s.land[0], 10));
    if (s.afloat.length) s.water = Math.max(s.water, 30);
    if (wish.no.has('water')) (s.water = 0), (s.afloat = []);
    const wood = W.get('trees') ?? W.get('pines') ?? W.get('palms') ?? W.get('cacti');
    if (wood) s.trees = wood.size < 0 ? 0.15 : wood.size > 0 || wood.n === 0 ? 0.85 : Math.max(base.trees, 0.6);
    if (wish.no.has('trees')) s.trees = -1;
    // Which of the season's two kinds of tree: see PLANTS.
    if (has('pines') || wish.no.has('pines')) s.split = (themeName == 'winter') == has('pines') ? 1 : 0;
    if (has('palms') && themeName == 'desert') s.split = has('cacti') ? 0.5 : 0;
    else if (has('cacti') && themeName == 'desert') s.split = 1;
    if (W.get('trees')?.colour) s.leaf = W.get('trees').colour;

    // ---- what tm_autodeco_places.js tells beside the things ----
    // Less of all for a slow computer: low land, thin woods, a few houses, nothing far off.
    if (wish.light) {
      s.trees = s.trees > 0 ? s.trees * 0.4 : s.trees;
      s.land = has('mountains') || has('cliffs') ? [s.land[0] * 0.7, s.land[1]] : [Math.min(s.land[0], 2), 0.1];
      if (!has('water')) s.water = 0;
      s.town = s.town.slice(0, 5);
      s.far = s.far.filter(has);
    }
    if (wish.reading != null) {
      if (wish.trees == 'none' && !wood) s.trees = -1;
      if (wish.colours.trees) s.leaf ??= wish.colours.trees;
      s.ground = wish.colours.ground; // the colour of the ground, null: the season's own
      s.style = wish.style;
      s.sections = wish.sections; // [{from, to, blend, theme, place, must ...}] in parts of the drive
      s.mustSee = wish.must; // [{key, n, size, colour, where, can, part ...}] in the order of their worth
      s.avoid = wish.avoid; // what does not belong there
      s.clear = wish.clear; // free tiles wanted beside the road: null nothing said, 0 close to it, 6 far off; clearOf: only of these things
      s.clearOf = wish.clearOf;
    }

    // ---- bridges ----
    const spans = SPANS.filter(has);
    if (spans.length) s.bridges = spans;
    s.span = wish.no.has('bridge') ? 0 : has('bridge') || spans.length ? 2 : 1;

    // ---- colours ----
    s.paint = {};
    if (W.get('roofs')?.colour) s.paint.roof = W.get('roofs').colour;
    for (const k of ['walls', 'house', 'village', 'castle', 'tower', 'church', 'manor', 'inn', 'barn']) if (W.get(k)?.colour) s.paint.wall ??= W.get(k).colour;
    if (s.paint.wall) s.paint.gable = s.paint.barn = s.paint.wall;

    // ---- take out what was not wanted ----
    const gone = new Set(wish.no);
    if (gone.has('dinosaurs')) for (const k of ['longneck', 'horned', 'plated', 'hunter', 'sail']) has(k) || gone.add(k);
    if (gone.has('animals')) for (const k of BEASTS) has(k) || gone.add(k);
    if (gone.has('village')) (s.town = s.town.filter((k) => has(k))), gone.delete('house');
    if (gone.has('house')) for (const k of ['house', 'manor', 'inn']) has(k) || gone.add(k);
    for (const k of ['main', 'town', 'far', 'afloat', 'herd', 'others']) s[k] = s[k].filter((q) => !gone.has(q));
    if (gone.has(s.alone)) s.alone = null;
    if (wish.title) s.name = wish.title.replace(/^./, (c) => c.toUpperCase());
    else if (wish.heard.length) s.name = base.name + ', your way';
    return s;
  }

  // Asked for by name, but not among what was placed: there was no room for it on this track.
  const noRoom = (wish, placed) => {
    const names = placed.map((p) => p.name.toLowerCase().replace('bridge: ', ''));
    return [...wish.want.keys()].filter((k) => !wish.must || wish.must.some((m) => m.can && m.key == k && (m.asked || (!m.soft && wish.reading?.includes(m.shown))))).filter((k) => [...BEASTS, ...MAIN, ...IN_TOWN, ...OF_LAND, ...SPANS, 'ship', 'boat'].includes(k) && !names.includes(k)).map((k) => NAMES[k] ?? k).join(', ');
  };
  // A finished city, against what the wish promised: {text: what stands there, none: what found no room, not: refused and still there}.
  const SEEN = {
    lamp: ['lamp', 'pole'], vehicles: ['taxi', 'bus', 'cab', 'tram', 'cycle'], trees: ['tree'], palms: ['tree'], blossom: ['tree'], water: ['water'], canal: ['water'], beach: ['water'], boat: ['boat'], train: ['railway'], torii: ['torii'],
    bridge: ['footbridge', 'canal bridge', 'towerBridge', 'rialto', 'sighs', 'drawbridge', 'arch'],
  };
  function city(wish, last = root.TM.autodecoCity.last, must = wish.must) {
    const C = root.TM.autodecoCity,
      { kinds, plan, name = plan, signs, style } = last,
      marks = [...kinds].filter((k) => C.IS[k]),
      is = (k) => (k == 'signs' || k == 'neon' ? signs : SEEN[k] ? SEEN[k].some((q) => kinds.has(q)) : Object.values(C.IS).some((l) => l.includes(k)) && !['skyscraper', 'tower', 'hotel', 'casino'].includes(k) ? marks.some((q) => C.IS[q].includes(k)) : true),
      wood = { Palm: 'palms', blossom: 'cherry trees in blossom' }[style.trees?.[0]] ?? 'trees',
      seen = [['tree', wood], ['water', style.canal ? 'canals' : 'water'], ['boat', 'boats'], ['lamp', 'lamps'], ['taxi', 'parked cars'], ['railway', 'a railway over the street']];
    return {
      text: [(plan ?? name).replace(/^The /, 'A '), 'rows of houses', ...marks.map((k) => C.CALLED[k]), ...(signs ? ['signs'] : []), ...seen.filter(([k]) => kinds.has(k)).map((q) => q[1])].join(', '),
      none: must.filter((m) => m.can && !m.soft && !wish.no.has(m.key) && !is(m.key)).map((m) => m.label),
    };
  }
  // A map that is a city for one part of the drive (built: what quarters() gave): the lines for the land, with the city's.
  const partOf = ({ from, to }) => (from < 0.02 ? (to > 0.98 ? 'all along' : Math.abs(to - 0.5) < 0.02 ? 'first half' : 'start') : to > 0.98 ? (Math.abs(from - 0.5) < 0.02 ? 'second half' : 'end') : 'middle');
  function withCity(stats, wish, built) {
    const heads = [],
      none = [],
      said = [];
    for (const e of built) {
      const at = partOf(e);
      if (!e.kinds?.size) {
        none.push(e.name + ' (' + at + ', no road there)');
        continue;
      }
      const { text, none: lost } = city(wish, e, e.rows ? [] : e.must);
      heads.push(at + ': ' + (e.rows ? 'only rows of houses' + (e.kinds.has('lamp') ? ', lamps' : '') : text));
      if (e.rows) none.push(e.name + ' (its part of the road is only ' + e.len + ' tiles long: rows of houses stand there)');
      none.push(...lost);
      said.push(e.name);
    }
    const first = built[0]?.from < 0.02,
      rest = stats.builtText ?? stats.heard ?? '';
    stats.builtText = (first ? [heads.join(', '), rest && 'the rest: ' + rest] : [rest, heads.join(', ')]).filter(Boolean).join(', ');
    if (none.length) stats.noRoom = [stats.noRoom, ...none].filter(Boolean).join(', ');
    if (said.length) {
      const land = wish.title || wish.sections.length ? stats.story : wish.must.find((m) => m.asked && m.can && !m.soft)?.label ?? null,
        both = first ? [...said, land] : [land, ...said];
      stats.story = both.filter(Boolean).map((t, i) => (i && !/^[A-Z][a-z]+( [A-Z]|$)/.test(t) ? t[0].toLowerCase() + t.slice(1) : t)).join(' and ').replace(/^./, (c) => c.toUpperCase());
    }
    stats.cities = built.map((e) => ({ from: e.from, to: e.to, city: e.city, name: e.name, built: !!e.kinds?.size, rows: !!e.rows }));
  }
  // What to tell the player once the map is made: {heard: 'castle, no trees', missed: 'spaceship'}. Of a city what stands there.
  const tell = (wish) => {
    if (wish.reading == null) return { heard: wish.heard.filter((k, i, all) => k != 'bridge' || !all.some((q) => q.endsWith(' bridge') && q[0] != 'n')).join(', '), missed: wish.missed.join(', ') };
    const told = { heard: wish.heard.length ? wish.reading : '', missed: wish.missed.join(', '), not: root.TM.autodecoPlaces.tell(wish).not };
    if (!wish.city || !root.TM.autodecoCity?.last) return told;
    const { text, none } = city(wish);
    return { ...told, heard: text, builtText: text, ...(none.length && { noRoom: none.join(', ') }) };
  };

  // How much of a kind there is to be at a place of the drive (at 0..1), as a share of the usual (1): wish.amounts.
  function share(wish, key, at) {
    let v = 1;
    for (const a of wish?.amounts ?? []) {
      if (!a.keys.includes(key)) continue;
      const c = a.curve;
      let i = 1;
      while (i < c.length - 1 && at > c[i][0]) i++;
      const [p, q] = c[i - 1],
        [r, s] = c[i];
      v = Math.min(v, r > p ? q + (s - q) * Math.max(0, Math.min(1, (at - p) / (r - p))) : s);
    }
    return v;
  }
  // The same in the line of what was built: "no rocks" is said of the part of the drive it is true of.
  function withAmounts(stats, wish) {
    const list = (stats.builtText ?? stats.heard ?? '').split(', ').filter(Boolean);
    for (const a of wish.amounts ?? []) {
      const i = list.findIndex((w) => w == 'no ' + a.label || a.keys.some((k) => w == 'no ' + k));
      const zero = a.curve.filter(([, v]) => v == 0).map(([at]) => at),
        said = a.said ?? 'no ' + a.label + ' ' + { start: 'at the start', middle: 'in the middle', end: 'at the end' }[zero[0] < 0.2 ? 'start' : zero[0] < 0.6 ? 'middle' : 'end'];
      if (i >= 0) list.splice(i, 1);
      if (!list.includes(said)) list.push(said);
    }
    stats.builtText = list.join(', ');
  }
  root.TM.autodecoPlaces.able.add('amounts'); // (tm_autodeco.js takes away what is too much)
  root.TM.autodecoPrompt = { read, compose, tell, noRoom, withCity, withAmounts, partOf, share };
})();
