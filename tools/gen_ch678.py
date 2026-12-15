# v0.8: generates src/data/chapter6..8.json. Moves/stars are then tuned by: npx tsx tools/tune.ts <chapter>
import json, random, sys
sys.path.insert(0, 'tools')
exec(open('tools/gen_ch345.py').read().split('# ---------------- Chapter 3')[0])
SAND, GOLD = {"type": "corrupt"}, None
CORAL = {"type": "stone"}
CLOUD = {"type": "cloud"}
def golden(n): return {"type": "golden", "count": n}
def lantern(n): return {"type": "lantern", "count": n}
GK = lambda kind, ch, st, mx: {"kind": kind, "chance": ch, "start": st, "max": mx}
BB = {"every": 18, "timer": 10, "max": 2}
# ---------------- Chapter 6: Sunscorch Dunes (sand drifts + golden gems) ----------------
c6 = []
gold = GK("golden", 0.05, 3, 4)
c6.append(lvl(106, 6, "Oasis Gate", [SAND], G().sym([(0, 8), (3, 8)], 'x'), tutorial="sand", weak=1))
c6.append(lvl(107, 6, "Palm Shade", [SAND, col(1, 30)], G().sym([(1, 7), (2, 8)], 'x'), weak=1))
c6.append(lvl(108, 6, "Merchant Road", [golden(6)], G(), gemKind=GK("golden", 0.07, 3, 4), tutorial="golden", weak=1))
c6.append(lvl(109, 6, "Camel Caravan", [SAND, golden(5)], G().sym([(0, 7), (3, 8)], 'x'), gemKind=gold, weak=1))
c6.append(lvl(110, 6, "Shifting Sands", [SAND, I], G().rows([2, 3], 'i').sym([(1, 8), (3, 7)], 'x'), weak=1))
c6.append(lvl(111, 6, "Dune Sea", [SAND], G().sym([(0, 5), (2, 7), (3, 8)], 'x').hole([(0, 0), (7, 0)]), weak=5))
c6.append(lvl(112, 6, "Buried Statue", [SAND, S], G().rows([4], 's', range(2, 6)).sym([(0, 8), (2, 8)], 'x'), weak=1))
c6.append(lvl(113, 6, "Gilded Ruins", [golden(8), col(4, 40)], G().sym([(1, 3), (3, 5)], 'c'), gemKind=gold, weak=4))
c6.append(lvl(114, 6, "Mirage Pools", [SAND, col(1, 45)], G().sym([(1, 6), (3, 8)], 'x'), portals=[[[0, 2], [7, 6]], [[7, 2], [0, 6]]], weak=1))
c6.append(lvl(115, 6, "Scarab Nest", [SAND, CH], G().sym([(0, 7), (2, 8)], 'x').sym([(1, 3), (3, 4), (2, 5)], 'c'), weak=1))
c6.append(lvl(116, 6, "Canyon Bridge", [SAND, golden(6)], G().hole([(3, 4), (4, 4)]).sym([(0, 8), (3, 7)], 'x'), gemKind=gold, weak=1))
c6.append(lvl(117, 6, "Cliff Dwellings", [SAND, I], G().rows([0, 1, 2], 'I').sym([(1, 8), (3, 6)], 'x'), weak=1))
c6.append(lvl(118, 6, "Sun Dial", [score(46000), SAND], G().hub(3, 4).sym([(0, 8)], 'x'), weak=0))
c6.append(lvl(119, 6, "Tomb of Kings", [SAND, A], G().sym([(1, 4), (3, 6)], 'A').sym([(0, 8), (2, 8)], 'x'), weak=1))
c6.append(lvl(120, 6, "Obelisk Avenue", [golden(10), SAND], G().sym([(1, 8), (3, 7)], 'x').sym([(2, 3)], 't'), gemKind=gold, runeBombs=BB, weak=1))
c6.append(lvl(121, 6, "Sphinx Statues", [SAND, S], G().sym([(0, 4), (3, 4)], 'S').sym([(1, 8), (3, 8)], 'x'), weak=1))
c6.append(lvl(122, 6, "Burning Braziers", [SAND, col(0, 50)], G().sym([(1, 6), (2, 8), (0, 8)], 'x'), weak=1))
c6.append(lvl(123, 6, "Golden Hoard", [golden(12), I], G().rows([6, 7, 8], 'i'), gemKind=GK("golden", 0.07, 4, 5), weak=4))
c6.append(lvl(124, 6, "Sandstorm Pass", [SAND, CH, col(1, 40)], G().sym([(0, 6), (2, 8), (3, 7)], 'x').sym([(1, 3), (3, 3)], 'c'), weak=1))
c6.append(lvl(125, 6, "Pyramid Steps", [SAND, golden(8)], G().sym([(0, 8), (1, 7), (3, 8)], 'x').hole([(0, 0), (7, 0), (0, 1), (7, 1)]), gemKind=gold, weak=1))
c6.append(lvl(126, 6, "The Sand Sphinx", [{"type": "boss"}], G().sym([(0, 8)], 'x'), tutorial="sphinx", gemKind=GK("golden", 0.05, 2, 3),
    boss={"name": "The Sand Sphinx", "hp": 11500, "attackEvery": 3, "attackCount": 2, "weak": 1, "art": "boss_sphinx", "icon": "sphinx_icon", "roar": "roar_golem", "bg": "dunes_bg", "attack": "sand",
          "phases": [{"at": 1, "name": "Riddle of Sand", "attacks": ["sand"], "attackEvery": 3, "attackCount": 2},
                     {"at": 0.6, "name": "Sandstorm", "text": "A sandstorm buries your gems in drifts!", "attacks": ["sand", "petrify"], "attackEvery": 3, "attackCount": 3},
                     {"at": 0.3, "name": "Wrath of the Sun", "text": "The Sphinx strikes every other turn!", "attacks": ["sand"], "attackEvery": 2, "attackCount": 3}]}))
# ---------------- Chapter 7: Sunken Tides (coral + tidal currents + sea lanterns) ----------------
c7 = []
lan = GK("lantern", 0.06, 3, 4)
c7.append(lvl(127, 7, "Kelp Forest", [score(40000)], G(), currents=[5], tutorial="current", weak=4))
c7.append(lvl(128, 7, "Coral Gardens", [CORAL], G().rows([7], 's', range(1, 7)).sym([(0, 5)], 's'), tutorial="coral", weak=4))
c7.append(lvl(129, 7, "Lantern Reef", [lantern(6)], G(), gemKind=GK("lantern", 0.07, 3, 4), tutorial="lantern", weak=4))
c7.append(lvl(130, 7, "Turtle Shoals", [CORAL, lantern(5)], G().sym([(1, 7), (3, 8)], 's'), gemKind=lan, currents=[4], weak=4))
c7.append(lvl(131, 7, "Clam Beds", [CORAL, col(5, 40)], G().sym([(0, 6), (2, 7), (3, 5)], 'S'), weak=5))
c7.append(lvl(132, 7, "Riptide Run", [lantern(7)], G(), gemKind=lan, currents=[3, -6], weak=4))
c7.append(lvl(133, 7, "Shipwreck", [CORAL, I], G().rows([7, 8], 'i').sym([(1, 4), (3, 5)], 's'), currents=[3], weak=4))
c7.append(lvl(134, 7, "Treasure Hold", [CORAL, CH], G().sym([(0, 7), (2, 8)], 'S').sym([(1, 3), (3, 4)], 'c'), weak=4))
c7.append(lvl(135, 7, "Drowned Plaza", [lantern(8), CORAL], G().sym([(0, 8), (3, 8)], 's'), gemKind=lan, currents=[5], weak=4))
c7.append(lvl(136, 7, "Marble Arches", [CORAL], G().hole([(3, 4), (4, 4)]).sym([(1, 5), (2, 7), (0, 3)], 'S'), weak=4))
c7.append(lvl(137, 7, "Mermaid Steps", [col(4, 45), lantern(6)], G().sym([(2, 3)], 't'), gemKind=lan, runeBombs=BB, currents=[6], weak=4))
c7.append(lvl(138, 7, "Jellyfish Trench", [CORAL, I], G().rows([0, 1], 'I').sym([(1, 7), (3, 6)], 's'), currents=[4, -6], weak=4))
c7.append(lvl(139, 7, "Sea Lantern Row", [lantern(10)], G().sym([(1, 3), (2, 6)], 'c'), gemKind=GK("lantern", 0.07, 4, 5), weak=4))
c7.append(lvl(140, 7, "Pearl Market", [CORAL, col(5, 50)], G().sym([(0, 5), (3, 7)], 'S'), portals=[[[0, 1], [7, 7]], [[7, 1], [0, 7]]], weak=5))
c7.append(lvl(141, 7, "Sunken Bell", [CORAL, CH], G().sym([(1, 5), (3, 8)], 's').sym([(0, 3), (2, 3)], 'c'), currents=[7], weak=4))
c7.append(lvl(142, 7, "Undertow", [lantern(8), I], G().rows([6, 7], 'i'), gemKind=lan, currents=[3, -5], weak=4))
c7.append(lvl(143, 7, "Statue of the Sea King", [CORAL, A], G().sym([(1, 4), (3, 6)], 'A').sym([(0, 8), (2, 8)], 's'), weak=4))
c7.append(lvl(144, 7, "Glowing Abyss", [CORAL, lantern(8)], G().sym([(0, 7), (3, 8)], 'S'), gemKind=lan, currents=[5], weak=4))
c7.append(lvl(145, 7, "Palace Moat", [CORAL, col(1, 50)], G().sym([(1, 6), (2, 8), (0, 8)], 'S'), currents=[4], weak=4))
c7.append(lvl(146, 7, "Tentacle Gate", [CORAL, lantern(8), CH], G().sym([(0, 8), (3, 7)], 's').sym([(1, 3)], 'c'), gemKind=lan, currents=[5], weak=4))
c7.append(lvl(147, 7, "The Kraken Queen", [{"type": "boss"}], G().sym([(0, 8), (3, 8)], 's'), tutorial="kraken", currents=[5],
    boss={"name": "The Kraken Queen", "hp": 12500, "attackEvery": 3, "attackCount": 2, "weak": 4, "art": "boss_kraken", "icon": "kraken_icon", "roar": "roar_witch", "bg": "tides_bg", "attack": "coral",
          "phases": [{"at": 1, "name": "Coral Crush", "attacks": ["coral"], "attackEvery": 3, "attackCount": 2},
                     {"at": 0.6, "name": "Ink Cloud", "text": "She plants ink bombs among your gems!", "attacks": ["bombs", "coral"], "attackEvery": 3, "attackCount": 2},
                     {"at": 0.3, "name": "Maelstrom", "text": "The whole sea turns against you!", "attacks": ["coral", "bombs"], "attackEvery": 2, "attackCount": 3}]}, bombPenalty=4))
# ---------------- Chapter 8: Stormspire Citadel (storm clouds + mimic gems) ----------------
c8 = []
mim = GK("mimic", 0.05, 3, 4)
c8.append(lvl(148, 8, "Thunder Road", [CLOUD], G().checker([6, 7], 'q'), tutorial="cloud", weak=3))
c8.append(lvl(149, 8, "Lightning Rods", [CLOUD, col(3, 30)], G().checker([2, 3], 'q', 1), weak=3))
c8.append(lvl(150, 8, "Shapeshift Pass", [score(46000)], G(), gemKind=GK("mimic", 0.06, 4, 5), tutorial="mimic", weak=3))
c8.append(lvl(151, 8, "Chasm Bridge", [CLOUD, I], G().rows([7, 8], 'i').checker([3, 4], 'q'), gemKind=mim, weak=3))
c8.append(lvl(152, 8, "Floating Isles", [CLOUD], G().hole([(0, 4), (7, 4), (3, 0), (4, 0)]).checker([1, 2, 6], 'q'), weak=3))
c8.append(lvl(153, 8, "Rain Gutters", [CLOUD, S], G().rows([5], 's', range(2, 6)).checker([7, 8], 'q'), weak=3))
c8.append(lvl(154, 8, "Gargoyle Ledge", [CLOUD, col(2, 45)], G().checker([1, 2, 3], 'q'), gemKind=mim, weak=2))
c8.append(lvl(155, 8, "Storm Battlements", [CLOUD, CH], G().checker([6, 7], 'q').sym([(1, 3), (3, 4)], 'c'), weak=3))
c8.append(lvl(156, 8, "Blue Braziers", [CLOUD, A], G().sym([(1, 4), (3, 6)], 'A').checker([1, 2], 'q'), gemKind=mim, weak=3))
c8.append(lvl(157, 8, "Drawbridge", [CLOUD], G().rows([4], 'q').checker([1, 7], 'q'), portals=[[[0, 2], [7, 6]], [[7, 2], [0, 6]]], weak=3))
c8.append(lvl(158, 8, "Spiral Stair", [score(52000), CLOUD], G().hub(3, 4).checker([7, 8], 'q'), gemKind=mim, weak=3))
c8.append(lvl(159, 8, "Iron Gates", [CLOUD, S, CH], G().rows([8], 'S', range(2, 6)).checker([2, 3], 'q').sym([(1, 5)], 'c'), weak=3))
c8.append(lvl(160, 8, "Tempest Tower", [CLOUD, I], G().rows([0, 1], 'I').checker([5, 6, 7], 'q'), weak=3))
c8.append(lvl(161, 8, "Mirror Hall", [col(3, 45), col(1, 45)], G().checker([3, 4, 5], 'q', 1), gemKind=GK("mimic", 0.06, 4, 5), weak=3))
c8.append(lvl(162, 8, "Charged Spires", [CLOUD], G().checker(range(1, 8), 'q').sym([(3, 4)], 't'), runeBombs=BB, weak=3))
c8.append(lvl(163, 8, "Courtyard of Storms", [CLOUD, A], G().sym([(0, 7), (2, 8)], 'A').checker([2, 3, 4], 'q'), gemKind=mim, weak=3))
c8.append(lvl(164, 8, "Bailey of Ash", [CLOUD, X], G().sym([(3, 4)], 'x').checker([6, 7, 8], 'q'), weak=4))
c8.append(lvl(165, 8, "Lich's Library", [CLOUD, CH, col(3, 50)], G().checker([1, 2], 'q').sym([(1, 5), (3, 6)], 'c'), gemKind=mim, weak=3))
c8.append(lvl(166, 8, "Throne Approach", [CLOUD, I], G().rows([6, 7, 8], 'i').checker([2, 3, 4], 'q', 1), weak=3))
c8.append(lvl(167, 8, "Eye of the Storm", [CLOUD, col(0, 50)], G().checker(range(1, 8), 'q', 1).hub(3, 4), gemKind=mim, weak=3))
c8.append(lvl(168, 8, "The Storm Lich", [{"type": "boss"}], G().checker([7, 8], 'q'), tutorial="lich", gemKind=GK("mimic", 0.04, 2, 3),
    boss={"name": "The Storm Lich", "hp": 13500, "attackEvery": 3, "attackCount": 3, "weak": 3, "art": "boss_lich", "icon": "lich_icon", "roar": "roar_dragon", "bg": "storm_bg", "attack": "clouds",
          "phases": [{"at": 1, "name": "Gathering Storm", "attacks": ["clouds"], "attackEvery": 3, "attackCount": 4},
                     {"at": 0.66, "name": "Thunderhead", "text": "Lightning turns your gems to stone!", "attacks": ["clouds", "petrify"], "attackEvery": 3, "attackCount": 3},
                     {"at": 0.33, "name": "Eye of the Storm", "text": "He calls the storm every other turn!", "attacks": ["clouds", "bombs"], "attackEvery": 2, "attackCount": 3}]}))

MECH = {"corrupt": ('x', 0, 9), "stone": ('s', 3, 5), "cloud": ('q', 3, 4)}
for L in (c6, c7, c8):
    for i, l in enumerate(L):
        if l.get("boss") or l.get("tutorial"): continue
        rows = [list(x) for x in l["layout"]]
        rnd = random.Random(l["id"] * 31)
        for g in l["goals"]:
            if g["type"] not in MECH: continue
            ch, base, div = MECH[g["type"]]
            if l["chapter"] == 6 and g["type"] == "stone": continue
            n = base + i // div; t = 0
            while n > 0 and t < 400:
                t += 1; c, r = rnd.randrange(CO), rnd.randrange(1, R)
                if rows[r][c] == 'o': rows[r][c] = ch; n -= 1
        l["layout"] = [''.join(x) for x in rows]

for n, name, L in [(6, "Sunscorch Dunes", c6), (7, "Sunken Tides", c7), (8, "Stormspire Citadel", c8)]:
    assert len(L) == 21 and [l["id"] for l in L] == list(range(L[0]["id"], L[0]["id"] + 21)), n
    p = 'src/data/chapter%d.json' % n
    try:
        old = {l["id"]: l for l in json.load(open(p))["levels"]}
        for l in L:
            o = old.get(l["id"])
            if o and o["layout"] == l["layout"] and o["goals"] == l["goals"]: l["moves"], l["stars"] = o["moves"], o["stars"]
    except FileNotFoundError: pass
    json.dump({"chapter": n, "name": name, "levels": L}, open(p, 'w'), indent=1)
    print(p, len(L))

