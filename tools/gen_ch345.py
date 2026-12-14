# Generates src/data/chapter3..5.json (layouts, goals, mechanics, bosses). Moves and star scores are then set by
#   npx tsx tools/tune.ts <chapter>
import json, random
R, CO = 9, 8
def toCube(c, r): return c, r - (c - (c & 1)) // 2
def fromCube(x, z): return x, z + (x - (x & 1)) // 2
RING = [(0, 1), (1, 0), (1, -1), (0, -1), (-1, 0), (-1, 1)]
def nb(c, r):
    x, z = toCube(c, r); return [fromCube(x + dx, z + dz) for dx, dz in RING]
class G:
    def __init__(s): s.g = [list('o' * CO) for _ in range(R)]
    def set(s, c, r, ch):
        if 0 <= c < CO and 0 <= r < R and s.g[r][c] != '.': s.g[r][c] = ch
        return s
    def sym(s, pts, ch):
        for c, r in pts: s.set(c, r, ch); s.set(CO - 1 - c, r, ch)
        return s
    def rows(s, rows, ch, cols=range(CO)):
        for r in rows:
            for c in cols: s.set(c, r, ch)
        return s
    def checker(s, rows, ch, par=0):
        for r in rows:
            for c in range(CO):
                if (c + r) % 2 == par: s.set(c, r, ch)
        return s
    def hole(s, pts):
        for c, r in pts: s.g[r][c] = '.'
        return s
    def ring(s, c, r, ch):
        for a, b in nb(c, r): s.set(a, b, ch)
        return s
    def hub(s, c, r): s.g[r][c] = 'r'; return s
    def scatter(s, seed, n, ch, rows=range(2, 8), avoid='.rk aA'):
        rnd = random.Random(seed); k = 0; t = 0
        while k < n and t < 500:
            t += 1; c, r = rnd.randrange(CO), rnd.choice(list(rows))
            if s.g[r][c] == 'o': s.g[r][c] = ch; k += 1
        return s
    def out(s): return [''.join(x) for x in s.g]

def lvl(id, ch, name, goals, g, **kw):
    d = {"id": id, "chapter": ch, "name": name, "moves": 25, "colors": 6, "stars": [1000, 5000, 9000], "goals": goals, "layout": g.out()}
    d.update(kw); return d
W, K, I, S, CH, X, A = {"type": "web"}, {"type": "cocoon"}, {"type": "ice"}, {"type": "stone"}, {"type": "chain"}, {"type": "corrupt"}, {"type": "armor"}
SW = {"type": "swamp"}
def col(c, n): return {"type": "collect", "color": c, "count": n}
def score(n): return {"type": "score", "target": n}

# ---------------- Chapter 3: Webwood Hollow ----------------
c3 = []
c3.append(lvl(43, 3, "Silken Threshold", [W], G().checker(range(3, 6), 'w'), tutorial="web", weak=0))
c3.append(lvl(44, 3, "Spinner's Path", [W, col(0, 48)], G().sym([(1, 2), (2, 3), (3, 4), (1, 6), (2, 5)], 'w'), weak=0))
c3.append(lvl(45, 3, "Lantern Moss", [score(30000)], G().sym([(0, 3), (1, 4), (0, 5), (3, 2), (3, 6)], 'w').hole([(3, 0), (4, 0)]), weak=3))
c3.append(lvl(46, 3, "Cocoon Grove", [K], G().sym([(1, 3), (2, 5), (3, 3)], 'k').sym([(0, 6)], 'k'), tutorial="cocoon", weak=0))
c3.append(lvl(47, 3, "Tangled Roots", [W, S], G().rows([7], 's', range(1, 7)).checker(range(3, 6), 'w', 1), weak=2))
c3.append(lvl(48, 3, "Hatchling Nest", [K, W, col(2, 48)], G().sym([(2, 4), (3, 3)], 'k').ring(3, 4, 'w').ring(4, 4, 'w').sym([(2, 4), (3, 3)], 'k'), weak=0))
c3.append(lvl(49, 3, "Mothlight Glade", [I, W], G().rows([5, 6, 7], 'i').checker([2, 3], 'w'), weak=1))
c3.append(lvl(50, 3, "Widow's Watch", [X, W], G().sym([(3, 4)], 'x').checker([1, 2, 7], 'w'), weak=4))
c3.append(lvl(51, 3, "Silk Bridge", [W], G().hole([(3, 3), (4, 3), (3, 4), (4, 5), (3, 5)]).rows([2, 6], 'w').sym([(2, 4), (1, 4)], 'w'), weak=0))
c3.append(lvl(52, 3, "Hollow Bark", [K, CH, col(1, 48)], G().sym([(1, 2), (3, 5), (2, 7)], 'k').sym([(0, 4), (2, 4), (3, 3)], 'c'), weak=5))
c3.append(lvl(53, 3, "Whispering Pines", [col(3, 30), col(1, 48)], G().checker(range(1, 8), 'w', 0).hole([(0, 0), (7, 0)]), weak=3))
c3.append(lvl(54, 3, "Gossamer Falls", [W], G().rows(range(2, 7), 'w', [0, 1, 2, 5, 6, 7]).hole([(3, 0), (4, 0)]), weak=0))
c3.append(lvl(55, 3, "Eggsac Cavern", [K, I], G().rows([6, 7, 8], 'I').sym([(1, 3), (3, 4), (2, 2)], 'k'), weak=1))
c3.append(lvl(56, 3, "Spinneret Spire", [W], G().checker(range(2, 8), 'w').sym([(3, 4)], 't'), runeBombs={"every": 18, "timer": 10, "max": 2}, weak=2))
c3.append(lvl(57, 3, "Moonsilk Maze", [W, col(2, 25)], G().sym([(1, 3), (2, 4), (1, 5), (3, 6), (2, 6)], 'w'), portals=[[[0, 1], [7, 7]], [[7, 1], [0, 7]]], weak=2))
c3.append(lvl(58, 3, "Venom Glen", [X, K, col(3, 51)], G().sym([(0, 7)], 'x').sym([(2, 3), (3, 5)], 'k'), weak=4))
c3.append(lvl(59, 3, "Shroud Hollow", [W, S, CH], G().rows([8], 'S', range(2, 6)).sym([(1, 3), (2, 5), (0, 5)], 'w').sym([(3, 3), (2, 7)], 'c'), weak=0))
c3.append(lvl(60, 3, "Brood Chamber", [K, col(0, 58)], G().sym([(0, 2), (2, 2), (1, 4), (3, 4), (0, 6), (2, 6), (3, 7)], 'k'), weak=5))
c3.append(lvl(61, 3, "Thousand Eyes", [W, I, col(0, 25)], G().rows([6, 7, 8], 'i').checker([2, 3, 4], 'w', 1), weak=0))
c3.append(lvl(62, 3, "Widow's Gate", [W, K, S, col(4, 48)], G().sym([(0, 8), (3, 8)], 's').sym([(1, 5), (3, 3)], 'k').checker([2, 4, 6], 'w'), weak=0))
c3.append(lvl(63, 3, "Widow of the Webwood", [{"type": "boss"}], G().sym([(0, 4), (3, 7)], 'k'), tutorial="widow",
    boss={"name": "Widow of the Webwood", "hp": 8500, "attackEvery": 3, "attackCount": 3, "weak": 0, "art": "boss_widow", "icon": "widow_icon", "roar": "roar_widow", "bg": "webwood_bg", "attack": "web",
          "phases": [{"at": 1, "name": "Silk Snare", "attacks": ["web"], "attackEvery": 3, "attackCount": 3},
                     {"at": 0.5, "name": "Brood Frenzy", "text": "She spins faster and smothers more gems!", "attacks": ["web"], "attackEvery": 2, "attackCount": 4}]}))

# ---------------- Chapter 4: Clockwork Foundry ----------------
c4 = []
c4.append(lvl(64, 4, "Foundry Gates", [score(30000)], G().hub(3, 4), tutorial="rotor", weak=1))
c4.append(lvl(65, 4, "Cogwheel Hall", [col(0, 45)], G().hub(2, 3).hub(5, 5), weak=1))
c4.append(lvl(66, 4, "Rivet Row", [A], G().rows([6], 'A', range(1, 7)), tutorial="armor", weak=1))
c4.append(lvl(67, 4, "Steam Vents", [A, I], G().rows([3, 4], 'i').sym([(0, 6), (2, 6)], 'A'), weak=4))
c4.append(lvl(68, 4, "Twin Gears", [I], G().hub(2, 4).hub(5, 4).rows([6, 7, 8], 'I'), weak=1))
c4.append(lvl(69, 4, "Bellows Deep", [A, S], G().sym([(1, 7), (3, 7)], 'A').sym([(0, 4), (2, 4)], 's'), weak=0))
c4.append(lvl(70, 4, "Piston Walk", [CH], G().hub(3, 4).sym([(0, 2), (1, 3), (0, 6), (2, 7), (1, 1), (3, 7), (0, 8)], 'c'), weak=3))
c4.append(lvl(71, 4, "Brass Lattice", [A, col(2, 51)], G().hub(3, 3).checker([6, 7], 'a').sym([(0, 5)], 'A'), weak=1))
c4.append(lvl(72, 4, "Furnace Core", [I], G().rows(range(1, 8), 'I', [0, 7]).rows([7, 8], 'I').hub(2, 3).hub(5, 3), weak=0))
c4.append(lvl(73, 4, "Gearbox", [A, col(4, 48)], G().sym([(1, 3), (2, 5), (0, 7)], 'A').hub(3, 4), weak=4))
c4.append(lvl(74, 4, "Clocktower", [score(42000)], G().hub(2, 2).hub(5, 4).hub(2, 6).hole([(0, 0), (7, 0), (0, 8), (7, 8)]), weak=1))
c4.append(lvl(75, 4, "Molten Channel", [S, A], G().rows([5], 'S', range(2, 6)).sym([(0, 7), (1, 7)], 'A').sym([(3, 3)], 't'), runeBombs={"every": 18, "timer": 10, "max": 2}, weak=0))
c4.append(lvl(76, 4, "Copper Vault", [A], G().rows([5], 'A').rows([7], 'a', range(1, 7)).sym([(3, 3)], 'A'), weak=1))
c4.append(lvl(77, 4, "Smelter's Run", [col(1, 35), I], G().hub(3, 4).rows([0, 8], 'i'), portals=[[[0, 3], [7, 6]], [[7, 3], [0, 6]]], weak=1))
c4.append(lvl(78, 4, "Pressure Gauge", [A], G().sym([(1, 4), (2, 6), (3, 7), (0, 7)], 'A').sym([(2, 2)], 't'), runeBombs={"every": 16, "timer": 9, "max": 3}, weak=3))
c4.append(lvl(79, 4, "Chain Hoist", [CH, A], G().hub(2, 3).sym([(3, 6), (0, 6)], 'A').sym([(1, 5), (2, 7), (3, 4)], 'c'), weak=1))
c4.append(lvl(80, 4, "Spark Gallery", [I, col(0, 40)], G().rows([5, 6, 7, 8], 'I').hub(2, 2).hub(5, 2), weak=0))
c4.append(lvl(81, 4, "Anvil Hall", [A, S, CH], G().rows([8], 's').sym([(1, 6), (3, 6)], 'A').sym([(0, 4), (2, 4)], 'c'), weak=2))
c4.append(lvl(82, 4, "Overdrive", [A, col(5, 58)], G().hub(2, 2).hub(5, 3).hub(2, 6).sym([(0, 8), (3, 8)], 'A').sym([(3, 5)], 'a'), weak=1))
c4.append(lvl(83, 4, "Golem's Forge", [A, I], G().hub(3, 4).rows([7, 8], 'I').sym([(0, 3), (1, 6)], 'A'), weak=1))
c4.append(lvl(84, 4, "The Clockwork Golem", [{"type": "boss"}], G().hub(2, 5).hub(5, 5), tutorial="golem",
    boss={"name": "The Clockwork Golem", "hp": 9500, "attackEvery": 3, "attackCount": 2, "weak": 1, "art": "boss_golem", "icon": "golem_icon", "roar": "roar_golem", "bg": "foundry_bg", "attack": "armor", "armored": 0.35,
          "phases": [{"at": 1, "name": "Iron Shell", "attacks": ["armor"], "attackEvery": 3, "attackCount": 2, "openTurns": 2},
                     {"at": 0.66, "name": "Overdrive", "text": "Its gears spin faster and it hurls stone!", "attacks": ["armor", "petrify"], "attackEvery": 3, "attackCount": 3, "openTurns": 2},
                     {"at": 0.33, "name": "Meltdown", "text": "Its plates now snap shut after one turn!", "attacks": ["armor"], "attackEvery": 2, "attackCount": 3, "openTurns": 1}]}))

# ---------------- Chapter 5: Mirefen Bog ----------------
c5 = []
BB = {"every": 18, "timer": 10, "max": 2}
c5.append(lvl(85, 5, "Mirefen Edge", [SW], G().sym([(0, 6), (1, 7), (0, 8)], 'm'), tutorial="swamp", weak=3))
c5.append(lvl(86, 5, "Reed Maze", [SW, col(3, 25)], G().sym([(2, 4), (3, 4)], 'm'), weak=3))
c5.append(lvl(87, 5, "Bubbling Pools", [score(32000)], G().sym([(2, 3), (1, 6)], 't'), runeBombs={"every": 16, "timer": 10, "max": 3}, tutorial="bogbomb", weak=3))
c5.append(lvl(88, 5, "Lily Steps", [SW, I], G().rows([2, 3], 'i').sym([(1, 7), (3, 8)], 'm'), weak=1))
c5.append(lvl(89, 5, "Toad Hollow", [SW], G().sym([(0, 4), (3, 7)], 'm').sym([(2, 2)], 't'), runeBombs=BB, weak=3))
c5.append(lvl(90, 5, "Will-o'-Wisp Way", [SW, col(5, 25)], G().sym([(2, 7), (3, 7)], 'm'), portals=[[[0, 2], [7, 6]], [[7, 2], [0, 6]]], weak=5))
c5.append(lvl(91, 5, "Sunken Shrine", [SW, S], G().rows([4], 's', range(1, 7)).sym([(0, 8), (3, 8)], 'm'), weak=3))
c5.append(lvl(92, 5, "Hag's Garden", [SW, CH], G().sym([(1, 5), (2, 7)], 'm').sym([(0, 3), (2, 3), (3, 5)], 'c'), weak=0))
c5.append(lvl(93, 5, "Fog Lantern", [col(3, 30), col(2, 48)], G().sym([(1, 4)], 't').hole([(0, 0), (7, 0)]), runeBombs={"every": 15, "timer": 9, "max": 3}, portals=[[[1, 2], [6, 7]]], weak=3))
c5.append(lvl(94, 5, "Murkwater", [SW], G().sym([(0, 3), (3, 4), (1, 6), (3, 8)], 'm'), weak=3))
c5.append(lvl(95, 5, "Rotting Bridge", [I], G().rows([3, 4, 5], 'I').hole([(0, 4), (7, 4)]).sym([(3, 2)], 't'), runeBombs=BB, weak=1))
c5.append(lvl(96, 5, "Leech Bank", [SW, S], G().rows([6], 'S', range(2, 6)).sym([(0, 8), (2, 8)], 'm').sym([(3, 3)], 't'), runeBombs=BB, weak=3))
c5.append(lvl(97, 5, "Cauldron Steam", [SW, A], G().sym([(1, 3), (3, 6)], 'A').sym([(0, 7), (2, 8)], 'm'), weak=3))
c5.append(lvl(98, 5, "Witchlight Ring", [SW, I], G().rows([0, 1], 'i').sym([(3, 6), (2, 8)], 'm'), portals=[[[0, 4], [7, 4]], [[3, 1], [4, 7]]], weak=2))
c5.append(lvl(99, 5, "Drowned Bell", [SW, CH], G().sym([(0, 6), (3, 8)], 'm').sym([(1, 3), (3, 4)], 'c').sym([(2, 5)], 't'), runeBombs=BB, weak=3))
c5.append(lvl(100, 5, "Hundred Hollows", [score(45000), SW], G().sym([(3, 4)], 'm').sym([(1, 2), (2, 6)], 'k').sym([(0, 5)], 't'), runeBombs=BB, weak=3))
c5.append(lvl(101, 5, "Mirefen Deep", [SW, X], G().sym([(0, 8)], 'm').sym([(3, 3)], 'x'), weak=4))
c5.append(lvl(102, 5, "Hex Circle", [SW, col(1, 54)], G().hub(3, 4).sym([(0, 7), (1, 8), (0, 2)], 'm'), weak=3))
c5.append(lvl(103, 5, "Bogbound", [SW, K, col(4, 58)], G().sym([(1, 3), (3, 5)], 'k').sym([(0, 7), (2, 8)], 'm'), weak=3))
c5.append(lvl(104, 5, "Witch's Doorstep", [SW, col(3, 48)], G().sym([(1, 7), (3, 8)], 'm').sym([(2, 3)], 't'), runeBombs=BB, portals=[[[0, 1], [7, 5]], [[7, 1], [0, 5]]], weak=3))
c5.append(lvl(105, 5, "Morwenna the Bog Witch", [{"type": "boss"}], G().sym([(0, 8)], 'm'), tutorial="witch",
    portals=[[[0, 2], [7, 6]], [[7, 2], [0, 6]]],
    boss={"name": "Morwenna the Bog Witch", "hp": 10500, "attackEvery": 3, "attackCount": 2, "weak": 3, "art": "boss_witch", "icon": "witch_icon", "roar": "roar_witch", "bg": "mirefen_bg", "attack": "bombs", "bombTimer": 7,
          "phases": [{"at": 1, "name": "Hex Bombs", "attacks": ["bombs"], "attackEvery": 3, "attackCount": 2},
                     {"at": 0.66, "name": "Twisted Gates", "text": "She swaps the portal exits!", "attacks": ["portals", "bombs"], "attackEvery": 3, "attackCount": 3},
                     {"at": 0.33, "name": "Bog Surge", "text": "The swamp rises to drown your gems!", "attacks": ["swamp", "bombs", "portals"], "attackEvery": 2, "attackCount": 3}]}))

# density pass: later levels get more of their chapter's obstacles (keeps the 12-move floor from making them trivial)
EXTRA = {48: 7, 52: 5, 58: 6, 60: 8, 62: 5, 71: 5, 82: 6, 102: 3, 103: 7, 46: 0, 54: 3, 66: 0}
MECH = {"web": ('w', 4, 2), "cocoon": ('k', 5, 3), "armor": ('A', 3, 4), "swamp": ('m', 1, 6)}
for L in (c3, c4, c5):
    for i, l in enumerate(L):
        if l.get("boss") or l.get("tutorial"): continue
        rows = [list(x) for x in l["layout"]]
        rnd = random.Random(l["id"] * 31)
        for g in l["goals"]:
            if g["type"] not in MECH: continue
            ch, base, div = MECH[g["type"]]
            n = base + i // div + EXTRA.get(l["id"], 0); t = 0
            while n > 0 and t < 400:
                t += 1; c, r = rnd.randrange(CO), rnd.randrange(1, R)
                if rows[r][c] == 'o': rows[r][c] = ch; n -= 1
        l["layout"] = [''.join(x) for x in rows]

for n, name, L in [(3, "Webwood Hollow", c3), (4, "Clockwork Foundry", c4), (5, "Mirefen Bog", c5)]:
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
