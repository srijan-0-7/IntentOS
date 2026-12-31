"""Every check must fail on known-bad work and pass on good work.
  python tests/run_tests.py [part of a test name]
Bad cases copy real failures from our logs. Cases marked (real) use files from our two films and are skipped on other computers.
Needs numpy and Pillow. No Blender, no graphics card. Nothing outside a temporary folder is written."""
import json
import math
import os
import shutil
import subprocess
import sys
import tempfile
import time
import wave
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
SCRIPTS = os.path.join(os.path.dirname(HERE), "scripts")
sys.path.insert(0, SCRIPTS)
sys.dont_write_bytecode = True
FILM1, FILM2 = "C:/scene-test/final/", "C:/scene-test/jets/"
W, H, FPS = 320, 180, 24
SHOTS = [("shot 1", 0, 20), ("shot 2", 20, 44)]
TESTS = []


def test(name, needs=()):
    def keep(f):
        TESTS.append((name, f, needs))
        return f
    return keep


class Project:
    """A complete good project. Each test breaks one thing."""

    def __init__(self):
        self.dir = tempfile.mkdtemp(prefix="intentos_")
        self.write("scripts/suit.py", "colour = 1\n"), self.write("assets/jet.glb", "x"), self.write("ref/clip.txt", "timings")
        self.save("brief", {"prompt": "jet turns hard in a canyon", "watch_or_play": "watch", "look": "realistic", "feeling": "fear", "own_files": "none given",
                            "computer": "laptop", "defaults_used": ["look"], "moment": "the pass so close the lens shakes", "hero": "one grey fighter jet",
                            "movement": "banks before turning, from flight data", "giveaway": ["slides like a toy", "hangs in the air", "clean paint"],
                            "world": "snow lifts under the jet", "source": "sourced jet and real terrain", "bar": "a photo of the real jet",
                            "heroes": ["pilot"], "movement_reference": "ref/clip.txt", "bar_reference": "https://example.org/photo"})
        self.save("assets", [
            {"thing": "jet", "kind": "vehicle", "source": "sourced", "link": "https://example.org/jet", "licence": "CC BY 4.0", "file": "assets/jet.glb", "closest_m": 2, "objects": ["Jet*"]},
            {"thing": "snow dust", "kind": "effect", "source": "made", "closest_m": 4, "objects": ["Dust*"],
             "searches": [{"words": "snow dust vdb", "where": "library", "result": "only smoke"}, {"words": "powder spray clip", "where": "stock", "result": "paid only"}]},
            {"thing": "pilot turn", "kind": "motion", "source": "user", "file": "ref/clip.txt"}])
        self.save("probe", {"engine": "CYCLES", "device": "GPU", "skies": 1, "haze": True, "lights": [{"name": "Sun", "type": "SUN", "energy": 3}],
                            "shots": [{"name": n, "exposure": 0, "exposure_moves": False, "sun_direction": [0, .5, .86], "sun_angle": 30} for n, _, _ in SHOTS],
                            "objects": [{"name": "Jet.body", "seconds_seen": 1.8, "closest_m": 2, "max_screen": .4, "facet_px": .4, "texture_stretch": .7, "worst_frame": 9}]})
        self.save("shots", {"fps": FPS, "size": [W, H], "shots": [{"name": n, "start": a, "end": b, "uses": ["scripts/suit.py"]} for n, a, b in SHOTS]})
        for f in range(44):
            self.picture(f"rough/{f:04d}.png", scene(f)), self.picture(f"grey/{f:04d}.png", scene(f, 3)), self.picture(f"ref/{f:04d}.png", scene(f, 5))
        self.picture("still/a.png", scene(4)), self.picture("ref/photo.png", scene(9, 8))
        self.save("still", {"still": "still/a.png", "photo": "ref/photo.png"})
        self.save("motion", [{"name": "pilot", "frames": "grey/%04d.png", "start": 0, "end": 44, "ref_frames": "ref/%04d.png", "ref_start": 0}])
        self.save("rough", {"frames": "rough/%04d.png", "sound": "rough/mix.wav"})
        self.sound("rough/mix.wav", 44 / FPS)
        self.save("tracks/pilot", pilot_track())
        self.save("render", {"size": [W, H], "poll": .2, "need_charger": False, "tries": 2, "jobs": [
            {"name": n, "dir": "final", "start": a, "end": b, "command": [sys.executable, os.path.join(HERE, "fake_blender.py"), "{dir}", "{frames}"]} for n, a, b in SHOTS]})

    def path(self, p):
        return os.path.join(self.dir, p)

    def write(self, p, text):
        os.makedirs(os.path.dirname(self.path(p)), exist_ok=True)
        with open(self.path(p), "w", encoding="utf-8") as f:
            f.write(text)

    def save(self, name, data):
        self.write(f"intentos/{name}.json", json.dumps(data))

    def load(self, name):
        with open(self.path(f"intentos/{name}.json"), encoding="utf-8") as f:
            return json.load(f)

    def edit(self, name, change):
        d = self.load(name)
        change(d)
        self.save(name, d)

    def picture(self, p, a):
        os.makedirs(os.path.dirname(self.path(p)), exist_ok=True)
        Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).save(self.path(p))

    def sound(self, p, seconds, loud=1):
        with wave.open(self.path(p), "w") as w:
            w.setnchannels(1), w.setsampwidth(2), w.setframerate(8000)
            w.writeframes((np.random.default_rng(1).normal(0, 3000 * loud, int(8000 * seconds))).astype(np.int16).tobytes())

    def run(self, script, *a, env=None, timeout=90):
        p = subprocess.run([sys.executable, "-B", os.path.join(SCRIPTS, script + ".py"), *map(str, a)], capture_output=True, text=True, encoding="utf-8", timeout=timeout, cwd=self.dir,
                           env={**os.environ, "INTENTOS_PROJECT": self.dir, "INTENTOS_LIBRARY": "none", "INTENTOS_SENSOR": sensor(80, 60), **(env or {})})
        return p.returncode, p.stdout + p.stderr

    def good(self, script, *a, **k):
        code, out = self.run(script, *a, **k)
        assert code == 0, f"{script} {a} should pass, gave {code}:\n{out}"
        return out

    def bad(self, words, script, *a, **k):
        code, out = self.run(script, *a, **k)
        assert code in (1, 2) and "Traceback" not in out, f"{script} {a} should fail, gave {code}:\n{out}"
        assert words in out, f"{script} failed for another reason, wanted '{words}':\n{out}"
        return out

    def judged(self, what, answer=None):
        """Pack, then answer as a judge who knows the planted sheet. The key is broken open here only because this is a test."""
        import hashlib
        self.good("judge", "pack", what)
        k = self.load(f"judge/{what}.key")
        letters = [chr(65 + i) for i in range(k["sheets"])]
        planted = next(x for x in letters if hashlib.sha256((k["salt"] + x).encode()).hexdigest() == k["key"])
        s = {x: {"verdict": "fix", "faults": ["stuck picture"]} if x == planted else {"verdict": "pass", "faults": []} for x in letters}
        if answer:
            answer(s, planted)
        self.save(f"judge/{what}/answer", {"judge": "test", "sheets": s})

    def tested_frames(self):
        for n, a, b in SHOTS:
            for f in sorted({a, (a + b - 1) // 2, b - 1}):
                self.good("shots", "record", n, f, f"rough/{f:04d}.png")

    def everything(self):
        self.good("look", "watch", "scripts/*.py")
        for what in ("still", "motion", "rough"):
            self.judged(what)
        self.tested_frames()
        self.good("orders", "add", "a jet turns hard in a canyon")
        self.good("orders", "prove", 1, "still/a.png", "jet in the middle of the frame")


def sensor(load, heat, used=4000):
    return f'"{sys.executable}" -c "print(\'{load},{heat},{used},8192\')"'.replace("\\", "/")


NOISE = {}


def scene(f, seed=0):
    """A textured picture that slides a little each frame. Shot 2 is another part of it."""
    if seed not in NOISE:
        r = np.random.default_rng(seed)
        big = np.kron(r.random((60, 120, 3)), np.ones((8, 8, 1))) * .6 + r.random((480, 960, 3)) * .3
        NOISE[seed] = big
    x = f * 3 + (300 if f >= 20 else 0)
    return NOISE[seed][40:40 + H, x:x + W]


def blur(a, n):
    return np.mean([np.roll(a, k, 1) for k in range(n)], 0)


# ---------- movement data
def quat(deg, axis=2):
    a = np.radians(np.asarray(deg, float)) / 2
    q = np.zeros((len(a), 4))
    q[:, 0], q[:, 1 + axis] = np.cos(a), np.sin(a)
    return q.tolist()


def life(seed, n, size=1.0):
    import opcam
    m = opcam.mix(seed, .25, 2.6, 16, .8)
    return np.array([m(i / FPS) for i in range(n)]) * size


def step(t, a, b):
    k = np.clip((t - a) / (b - a), 0, 1)
    return k * k * (3 - 2 * k)


def body(parts, size, subject, n, **more):
    return {"fps": FPS, "subject": subject, "size_m": size, "camera": person_camera(n), "parts": {
        k: {"main": True, "pos": np.stack([life(50 + i, n, .02 * size), life(70 + i, n, .02 * size), np.full(n, 1.)], 1).tolist(), "rot": quat(v)} for i, (k, v) in enumerate(parts.items())}, **more}


def person_camera(n, computed=False):
    import opcam
    look = lambda t: (opcam.turn(np.array([1., 0, 0]), (.4 * math.sin(.8 * t), .05 * t)), 50)
    op = opcam.Operator(0, n / FPS + .1, look, 7)
    yaw, pitch = [], []
    for i in range(n):
        d = look(i / FPS)[0]
        d = d if computed else opcam.turn(d, op(i / FPS))
        yaw.append(math.atan2(d[1], d[0])), pitch.append(math.asin(d[2]))
    a, b = np.array(yaw) / 2, -np.array(pitch) / 2
    q = np.stack([np.cos(a) * np.cos(b), -np.sin(a) * np.sin(b), np.cos(a) * np.sin(b), np.sin(a) * np.cos(b)], 1)
    return {"pos": [[0, 0, 0]] * n, "rot": q.tolist()}


def pilot_track():
    """A look round led by the shoulders, timed to a reference: the kind of movement the user accepted."""
    n = 44
    t = np.arange(n) / FPS
    return body({"hips": 8 * step(t, .55, .95) + life(1, n, 1.5), "chest": 45 * step(t, .62, .95) + life(2, n, 1.5), "head": 115 * step(t, .75, 1.0) + life(3, n, 1.5)}, 1.8, "human", n,
                ref={"source": "ref/clip.txt", "events": [{"part": "head", "start": .75, "end": 1.0, "degrees": 115}]})


def roar_track():
    """The dinosaur's roar, from the formula in its own animation script: 7 degrees, 1.35 times a second, hips still."""
    n = 53
    t = np.arange(n) / FPS
    s = 7 * np.sin(2 * np.pi * 1.35 * t)
    p = body({"hips": 0 * t, "chest": 0 * t, "neck1": s * .5, "neck2": s * .8, "head": s}, 9, "creature", n, ref={"source": "ref/clip.txt", "events": [{"part": "head", "start": .4, "end": .8, "degrees": 25}]})
    for k in ("hips", "chest"):
        p["parts"][k]["pos"] = [[0, 0, 4]] * n
    return p


def jet_track(rate, n=72, path=None):
    """A jet at 205 m/s seen through a slow-motion curve: rate(screen time) -> share of real speed."""
    if path is not None:
        return made(path)
    tau = np.arange(0, n / FPS, 1 / 960)
    flight = np.concatenate([[0], np.cumsum(rate(tau)[:-1] / 960)])[::40][:n]
    pos = np.stack([0 * flight, 205 * flight, 60 + 0 * flight], 1)
    return made(pos)


def made(pos):
    return {"fps": FPS, "subject": "vehicle", "size_m": 20, "fast": True, "camera": person_camera(len(pos)), "parts": {"jet": {"main": True, "pos": pos.tolist(), "rot": quat(life(4, len(pos), 2), 1)}},
            "ref": {"source": "ref/clip.txt", "events": [{"part": "jet", "start": .5, "end": .9, "degrees": 40}]}}


def with_roll(t):
    n = len(t["parts"]["jet"]["pos"])
    t["parts"]["jet"]["rot"] = quat(40 * step(np.arange(n) / FPS, .5, .9) + life(4, n, .5), 1)
    return t


@test("brief: vague answers refused, full brief passes")
def _(p):
    p.good("brief")
    p.edit("brief", lambda b: b.update(giveaway=["fake"]))
    p.bad("at least three things", "brief")
    p.edit("brief", lambda b: b.update(giveaway=["slides like toy", "clean paint", "empty sky"], watch_or_play="play"))
    p.bad("Playable games are not supported", "brief")


@test("assets: flock built from ten points with 'only background' refused")
def _(p):
    p.good("assets")
    p.edit("assets", lambda a: a.append({"thing": "birds", "kind": "creature", "source": "made", "closest_m": 40, "why": "only background"}))
    out = p.bad("'only background' is not a reason", "assets")
    assert "without two different recorded searches" in out


@test("assets: hand-built gunsight near the lens refused")
def _(p):
    s = [{"words": "gunsight model", "where": "web", "result": "none free"}, {"words": "hud frame cockpit", "where": "web", "result": "too coarse"}]
    p.edit("assets", lambda a: a.append({"thing": "gunsight", "kind": "prop", "source": "made", "closest_m": .6, "searches": s}))
    p.bad("made in code and near the lens", "assets")
    p.edit("assets", lambda a: a[-1].update(closest_m=30))
    p.good("assets")


@test("assets: thing in the scene without a row; no movement source")
def _(p):
    p.edit("probe", lambda d: d["objects"].append({"name": "Tongue", "seconds_seen": 2.1, "closest_m": 5}))
    p.bad("'Tongue' is on screen", "assets")
    p.edit("assets", lambda a: a.pop())
    p.bad("no movement source", "assets")


@test("orders: request without proof, then proved; exception needs the user")
def _(p):
    p.good("orders", "add", "use real models for everything")
    p.bad("no picture proves it", "orders")
    p.good("orders", "prove", 1, "still/a.png", "jet in the middle")
    p.good("orders")
    p.good("orders", "add", "add birds"), p.good("orders", "except", 2, "no good free model was found")
    out = p.bad("has not accepted", "orders")
    assert out.index("EXCEPTION") < out.index("FAIL"), "exceptions must come first"
    p.good("orders", "except", 2, "no good free model was found", "fine, leave them out")
    p.good("orders")


@test("look: change with no lookup, and lookup used at the start then dropped (lesson 10)")
def _(p):
    p.good("look", "watch", "scripts/*.py"), p.good("look")
    p.picture("a.png", scene(1)), p.picture("b.png", scene(1) * .8)
    p.write("scripts/suit.py", "colour = 2\n")
    p.bad("no change was recorded", "look")
    say = ["kind=look", "what=suit colour made darker", "why=it was washed out", "before=a.png", "after=b.png"]
    p.bad("no lookup since the last change", "look", "change", *say, "record=fix:washed-out-surface")
    p.good("look", "ask", "surface looks washed out and pale")
    p.bad("was not opened", "look", "change", *say, "record=fix:washed-out-surface")
    p.good("look", "open", "fix:washed-out-surface"), p.good("look", "change", *say, "record=fix:washed-out-surface"), p.good("look")
    p.write("scripts/suit.py", "colour = 3\n")
    p.bad("no lookup since the last change", "look", "change", *say, "record=fix:washed-out-surface")
    p.bad("cannot be reset", "look", "watch", "scripts/*.py")


@test("look: weak answer must be asked again; a miss needs a source")
def _(p):
    p.good("look", "watch", "scripts/*.py")
    p.picture("a.png", scene(1)), p.picture("b.png", scene(1) * .8)
    say = ["kind=look", "what=visor made more reflective", "why=visor had no reflection", "before=a.png", "after=b.png"]
    p.good("look", "ask", "zebra quantum teapot")
    p.bad("Ask again in other words", "look", "change", *say)
    p.good("look", "ask", "violet porcelain umbrella")
    p.bad("both lookups missed", "look", "change", *say)
    p.good("look", "change", *say, "source=https://example.org/visor")


@test("diff: edit that changed nothing (lesson 9), and a change that spilled over")
def _(p):
    a = scene(1).copy()
    b = a.copy()
    p.picture("a.png", a), p.picture("same.png", a + np.random.default_rng(3).normal(0, .02, a.shape))
    p.bad("nothing changed where it should", "diffcheck", "a.png", "same.png")
    b[40:100, 40:120] *= .6
    p.picture("b.png", b)
    p.good("diffcheck", "a.png", "b.png", "--region", ".1,.2,.4,.6")
    p.bad("outside the region also changed", "diffcheck", "a.png", "b.png", "--region", ".6,.6,.9,.9")


R = FILM2 + "final/"


@test("diff (real): same pilot frame at two sample counts is 'no change'; suit recolour spilling into the close-up is caught",
      [R + "pr/0020.png", R + "ins/r_roo/0020.png", FILM2 + "old/instest-v10/a_mav/0012.png", FILM2 + "old/instest-v11/a_mav/0012.png"])
def _(p):
    p.bad("nothing changed where it should", "diffcheck", R + "pr/0020.png", R + "ins/r_roo/0020.png")
    a, b = (FILM2 + f"old/instest-v{v}/a_mav/0012.png" for v in (10, 11))
    p.good("diffcheck", a, b, "--region", "0,.25,1,1")
    p.bad("outside the region also changed", "diffcheck", a, b, "--region", "0,0,.3,.3")


@test("motion: the robotic roar fails for still hips, one beat, joints together")
def _(p):
    p.save("tracks/roar", roar_track())
    out = p.bad("hips is nearly still for 2.17 s", "motion", "intentos/tracks/roar.json")
    assert "fixed beat (1.35" in out and "joints peak together" in out and "against the reference" in out, out


@test("motion: a look round led by the shoulders passes")
def _(p):
    p.good("motion", "intentos/tracks/pilot.json")


@test("motion: right movement, wrong timing against the clip; and no clip at all")
def _(p):
    p.edit("tracks/pilot", lambda t: t["ref"]["events"][0].update(start=.8, end=.88))
    p.bad("the real one 0.08 s", "motion", "intentos/tracks/pilot.json")
    p.edit("tracks/pilot", lambda t: t.pop("ref"))
    p.bad("no real reference", "motion", "intentos/tracks/pilot.json")


@test("motion: hit-stop at 5 percent fails, the accepted ramp at 56 percent passes")
def _(p):
    # both curves are the ones in our blast scripts, before and after the user's complaint
    old = np.array([(0, 1), (.405, 1), (.425, .05), (.54, .05), (.70, .86), (1.42, .86), (1.58, .26), (2.30, .26), (2.65, .80), (2.85, 1.), (9, 1.)])
    ease = lambda a, b, u, v: [(a + (b - a) * k, u + (v - u) * k * k * (3 - 2 * k)) for k in np.linspace(0, 1, 9)]
    new = np.array([(0, 1), *ease(.75, 1.25, 1., .56), *ease(2.15, 2.75, .56, 1.), (9, 1.)])
    p.save("tracks/old", with_roll(jet_track(lambda t: np.interp(t, old[:, 0], old[:, 1]))))
    p.save("tracks/new", with_roll(jet_track(lambda t: np.interp(t, new[:, 0], new[:, 1]))))
    p.bad("must not seem to stop", "motion", "intentos/tracks/old.json"), p.good("motion", "intentos/tracks/new.json")


@test("motion: jet that vanishes when hit; excuse needs a reason and is printed")
def _(p):
    t = with_roll(jet_track(lambda t: np.ones_like(t)))
    for i in range(50, 72):
        t["parts"]["jet"]["pos"][i] = [None] * 3
    p.save("tracks/jet", t)
    p.bad("vanishes at 2.08 s", "motion", "intentos/tracks/jet.json")
    p.edit("tracks/jet", lambda t: t.update(allow=[{"check": "speed", "why": "ok"}]))
    p.bad("vanishes", "motion", "intentos/tracks/jet.json")
    p.edit("tracks/jet", lambda t: t.update(allow=[{"check": "speed", "why": "it flies behind the cliff here"}]))
    assert "EXCEPTION" in p.good("motion", "intentos/tracks/jet.json")


@test("motion (real): the finished film's lead jet passes the speed check", [FILM2 + "chase.npz"])
def _(p):
    P = np.load(FILM2 + "chase.npz")["P"]
    t = with_roll(jet_track(None, path=P[60:132]))
    p.save("tracks/jet", t)
    p.good("motion", "intentos/tracks/jet.json")
    t["parts"]["jet"]["pos"][30:42] = [t["parts"]["jet"]["pos"][30]] * 12
    p.save("tracks/jet", t)
    p.bad("must not seem to stop", "motion", "intentos/tracks/jet.json")


@test("motion (real): the pilot turn the user accepted passes against its clip timing; the old stiff turn fails", [FILM2 + "work/rotest/curves.npz"])
def _(p):
    z = np.load(FILM2 + "work/rotest/curves.npz")
    n = int(float(z["END"]) * FPS)
    at = lambda k: np.interp(np.arange(n) / FPS, z["q"], z[k])
    t = np.arange(n) / FPS
    # whip round, read off the clip: 122 to 8 degrees between frames 40 and 47 at 30 a second, cut starts at 1.067 s
    ref = {"source": "ref/clip.txt", "events": [{"part": "head", "start": 1.067, "end": 1.30, "degrees": 114}]}
    b = body({"seat": 4 * step(t, 1.0, 1.3) + life(1, n, 1.2), "chest": at("twist"), "head": at("yaw")}, 1.8, "human", n, ref=ref)
    b["parts"]["chest"]["pos"] = np.stack([at("side"), at("rise"), 0 * t], 1).tolist()
    p.save("tracks/roo", b)
    p.good("motion", "intentos/tracks/roo.json")
    stiff = body({"seat": 0 * t, "chest": 0 * t, "head": 25 * step(t, 1.0, 1.36)}, 1.8, "human", n, ref=ref)       # old_alive.py: 25 degrees in .36 s, body almost still
    for k in ("seat", "chest"):
        stiff["parts"][k]["pos"] = [[0, 0, 0]] * n
    p.save("tracks/roo", stiff)
    out = p.bad("chest is nearly still", "motion", "intentos/tracks/roo.json")
    assert "degrees, the real one 114" in out, out


@test("camera: computed path fails, human operator passes")
def _(p):
    p.edit("tracks/pilot", lambda t: t.update(camera=person_camera(44, computed=True)))
    p.bad("perfectly smooth", "motion", "intentos/tracks/pilot.json")
    n = 72
    shake = {"pos": [[0, 0, 0]] * n, "rot": quat(1.5 * np.sin(2 * np.pi * 3 * np.arange(n) / FPS))}
    t = with_roll(jet_track(lambda t: np.ones_like(t)))
    t["camera"] = shake
    p.save("tracks/jet", t)
    p.bad("one repeating wave", "motion", "intentos/tracks/jet.json")


@test("feet: slide while planted")
def _(p):
    p.edit("tracks/pilot", lambda t: t["parts"].update(foot={"pos": [[0, i * .01, 0] for i in range(44)], "contacts": [[0, 12]]}))
    p.bad("slides 12.0 cm", "motion", "intentos/tracks/pilot.json")
    p.edit("tracks/pilot", lambda t: t["parts"]["foot"].update(pos=[[0, 0, 0]] * 44))
    p.good("motion", "intentos/tracks/pilot.json")


@test("lens: flat-sided bow at 60 cm, small texture, hand-made gunsight fail; good jet passes")
def _(p):
    p.good("lens")
    p.edit("probe", lambda d: d["objects"].append({"name": "Bow", "seconds_seen": 1, "closest_m": .6, "max_screen": .5, "facet_px": 9.2, "texture_stretch": 3.1}))
    out = p.bad("too few faces", "lens")
    assert "too small a texture" in out
    p.edit("probe", lambda d: d["objects"].__setitem__(-1, {"name": "Dust.sight", "seconds_seen": 1, "closest_m": .6, "facet_px": 0, "texture_stretch": .5}))
    p.edit("assets", lambda a: a[1].update(kind="prop"))
    p.bad("built by hand from simple shapes", "lens")


@test("light: fill lamps, changed exposure, side sun, veil, processor all fail")
def _(p):
    p.good("light")
    for change, words in (
            (lambda d: d["lights"].append({"name": "Fill", "type": "AREA", "energy": 50}), "'Fill' has no cause"),
            (lambda d: d["lights"].append({"name": "Sun2", "type": "SUN", "energy": 1}), "more than one sun"),
            (lambda d: d["shots"][1].update(exposure=1.5), "exposure 1.5 differs"),
            (lambda d: d["shots"][1].update(sun_angle=89), "square to the side"),
            (lambda d: d["shots"][1].update(sun_angle=134), "a grey veil"),
            (lambda d: d.update(device="CPU"), "on the processor")):
        good = p.load("probe")
        p.edit("probe", change)
        p.bad(words, "light")
        p.save("probe", good)
    p.edit("probe", lambda d: d["shots"][1].update(sun_angle=89))
    p.save("light", {"shots": {"shot 2": "the user asked for this exact angle"}})
    assert "EXCEPTION" in p.good("light")


@test("shots: shared code changed after the tests (lesson 14)")
def _(p):
    p.bad("no test frame", "shots")
    p.tested_frames()
    p.good("shots")
    p.write("scripts/suit.py", "colour = 9\n")
    out = p.bad("changed after test frame", "shots")
    assert "shot 1" in out and "shot 2" in out


@test("shots: a shot that renders nothing; a small test frame; a cut between frames")
def _(p):
    p.tested_frames()
    p.picture("t.png", np.zeros((H, W, 3)))
    p.bad("looks different from its last", "shots", "record", "shot 1", 0, "t.png")
    p.good("shots", "record", "shot 1", 0, "t.png", "--seen", "yes I looked at it")
    p.bad("is black: the shot renders nothing", "shots")
    p.picture("t.png", scene(0)[::2, ::2]), p.good("shots", "record", "shot 1", 0, "t.png", "--seen", "yes I looked at it")
    p.bad("not full size", "shots")
    p.edit("shots", lambda s: (s["shots"][0].update(end=19.2), s["shots"][1].update(start=19.2)))
    p.bad("falls between two frames", "shots")


@test("shots (real): neon suit in the close-up is stopped against the last seen frame", [FILM2 + "old/instest-v10/a_mav/0012.png", FILM2 + "old/instest-v11/a_mav/0012.png"])
def _(p):
    p.good("shots", "record", "shot 1", 0, FILM2 + "old/instest-v11/a_mav/0012.png")
    p.bad("looks different from its last", "shots", "record", "shot 1", 0, FILM2 + "old/instest-v10/a_mav/0012.png")


@test("cuts: missing, damaged, frozen, black, wrong size, smeared, wrong or silent sound")
def _(p):
    c = ("cuts", "rough/%04d.png", "--sound", "rough/mix.wav")
    p.good(*c)
    f = p.path("rough/0019.png")
    keep = open(f, "rb").read()
    os.remove(f), p.bad("1 frame(s) missing: [19]", *c)
    with open(f, "wb") as o:
        o.write(keep[:len(keep) // 2])
    p.bad("frame 19 is damaged", *c)
    p.picture("rough/0019.png", blur(scene(19), 24)), p.bad("frame 19, last of shot 1, is smeared", *c)
    p.picture("rough/0019.png", scene(19)[::2, ::2]), p.bad("different sizes", *c)
    p.picture("rough/0019.png", scene(18)), p.bad("frozen from frame 18 to 19", *c)
    p.picture("rough/0019.png", scene(19) * 0), p.bad("frame 19 is black", *c)
    p.picture("rough/0019.png", scene(19)), p.good(*c)
    p.sound("rough/mix.wav", 5), p.bad("the sound is 5.00 s", *c)
    p.sound("rough/mix.wav", 44 / FPS, 0), p.bad("silent", *c)


def film_cut(p, folder, name, cut, script_args=()):
    """Real frames around one real cut, renumbered from 0."""
    p.save("shots", {"fps": FPS, "size": [W, H], "shots": [{"name": "before", "start": 0, "end": 4, "uses": ["x"]}, {"name": "after", "start": 4, "end": 8, "uses": ["x"]}]})
    os.makedirs(p.path("cut"), exist_ok=True)
    for i, f in enumerate(range(cut - 4, cut + 4)):
        shutil.copy(folder + name % f, p.path(f"cut/{i:04d}.png"))


@test("cuts (real): the dinosaur film's two smeared frames fail, the repaired ones pass", [FILM1 + "frames/f0259.png", FILM1 + "final_f/f0331.png"])
def _(p):
    for cut in (260, 332):
        film_cut(p, FILM1 + "frames/", "f%04d.png", cut), p.bad("frame 3, last of before, is smeared", "cuts", "cut/%04d.png")
        film_cut(p, FILM1 + "final_f/", "f%04d.png", cut), p.good("cuts", "cut/%04d.png")


@test("cuts (real): jet film frame 442 fails, the cut at 557 passes", [FILM2 + "work/prev4/0442.png", FILM2 + "work/prev4/0560.png"])
def _(p):
    # frames 442 onward are one shot; the shot before it sits elsewhere, so the test uses 442 as the first frame of its own shot
    p.save("shots", {"fps": FPS, "size": [W, H], "shots": [{"name": "after", "start": 442, "end": 448, "uses": ["x"]}]})
    p.bad("frame 442, first of after, is smeared", "cuts", FILM2 + "work/prev4/%04d.png")
    p.save("shots", {"fps": FPS, "size": [W, H], "shots": [{"name": "a", "start": 551, "end": 557, "uses": ["x"]}, {"name": "b", "start": 557, "end": 563, "uses": ["x"]}]})
    p.good("cuts", FILM2 + "work/prev4/%04d.png")


@test("footage: clip flattened to a yellow sticker fails, placed clip passes")
def _(p):
    a = scene(3)
    p.picture("clip.png", a), p.picture("ok.png", a * .9 + .03)
    p.good("footage", "clip.png", "ok.png")
    y = a.mean(2, keepdims=True) * np.array([1.9, 1.6, .5])
    p.picture("bad.png", blur(y, 5)), p.bad("of the clip's detail is left", "footage", "clip.png", "bad.png")
    p.picture("burnt.png", a * 2.2), p.bad("burnt out", "footage", "clip.png", "burnt.png")


@test("footage (real): the user's explosion as first graded ('flat yellow sticker') fails, as fixed passes",
      [FILM2 + "old/endhit-v1.py", FILM2 + "endhit.py", FILM2 + "work/vfx/aer/0013.png", FILM2 + "work/prev4/0682.png"])
def _(p):
    q = subprocess.run([sys.executable, "-B", os.path.join(HERE, "real_explosion.py"), p.dir], capture_output=True, text=True, timeout=80)
    assert q.returncode == 0, q.stderr
    for f in (677, 682):
        p.bad("of the clip's detail is left", "footage", f"clip_{f}.png", f"old_{f}.png")
        p.good("footage", f"clip_{f}.png", f"new_{f}.png")


@test("judge: missing the planted fault voids the round; faults block; changed pictures void it")
def _(p):
    p.bad("no judge has seen it", "judge", "mark", "rough")
    p.judged("rough", lambda s, planted: s[planted].update(verdict="pass", faults=[]))
    p.bad("this round does not count", "judge", "mark", "rough")
    p.judged("rough", lambda s, planted: next(v for k, v in s.items() if k != planted).update(verdict="fix", faults=["jet hangs at 12"]))
    p.bad("jet hangs at 12", "judge", "mark", "rough")
    p.judged("rough"), p.good("judge", "mark", "rough")
    p.picture("rough/0005.png", scene(6))
    p.bad("changed after they were judged", "judge", "mark", "rough")
    p.judged("rough"), p.good("judge", "pack", "rough")
    p.bad("rounds are used up", "judge", "pack", "rough")


@test("gate: stops at the first failing gate, passes a complete project, refuses the render without a yes")
def _(p):
    p.good("look", "watch", "scripts/*.py")
    assert "no judge has seen it" in p.bad("STOPPED AT GATE 4", "gate")
    p.everything()
    p.good("gate", 8)
    p.bad("the user has not said yes", "gate")
    p.bad("RENDER REFUSED", "render", "run")
    assert not os.path.exists(p.path("final")), "nothing may render before the yes"
    p.bad("no measured time yet", "gate", "approve", "yes do it")


@test("render: trial, yes, full render, damaged frame redone, second start finds nothing to do")
def _(p):
    p.everything()
    assert "at most" in p.good("render", "trial")
    p.good("gate", "approve", "yes, render it tonight")
    os.makedirs(p.path("final"), exist_ok=True)
    with open(p.path("final/0003.png"), "wb") as f:
        f.write(b"half a picture" * 9000)               # big enough to fool a size check
    p.good("render", "run")
    assert "44 of 44 frames done" in p.good("render", "status"), p.good("render", "status")
    Image.open(p.path("final/0003.png")).load()
    assert open(p.path("intentos/render.log")).read().count("to do") == 4, "two trial starts and two full starts expected"
    p.good("render", "run")
    assert open(p.path("intentos/render.log")).read().count("to do") == 4, "finished frames must not be rendered again"
    assert os.path.exists(p.path("intentos/RESUME_RENDER.bat" if os.name == "nt" else "intentos/RESUME_RENDER.sh"))
    p.edit("render", lambda r: r.update(tries=9))
    p.bad("render.json changed after the user said yes", "render", "run")


@test("render: crash is retried and frames kept; a shot that never renders is reported")
def _(p):
    p.everything(), p.good("render", "trial"), p.good("gate", "approve", "yes go ahead")
    p.good("render", "run", env={"FAKE": "crash"})                  # dies after 4 frames each time, like a driver fault
    q = Project()
    try:
        q.edit("render", lambda r: r["jobs"][1]["command"].append("nothing"))
        q.bad("shot 2: frame 31 did not render", "render", "trial")
    finally:
        shutil.rmtree(q.dir)


@test("render: idle card is stopped (ours sat at 0 to 4 percent)")
def _(p):
    p.edit("render", lambda r: r.update(idle_minutes=.02))
    p.bad("the card is idle", "render", "trial", env={"INTENTOS_SENSOR": sensor(3, 50), "FAKE": "slow"})
    shutil.rmtree(p.path("final"), ignore_errors=True)
    p.good("render", "trial", env={"INTENTOS_SENSOR": sensor(97, 72), "FAKE": "slow"})


@test("render: too hot in the middle of a frame pauses the renderer itself, then goes on")
def _(p):
    p.write("heat.py", "import os,time\nf='t0'\nif not os.path.exists(f): open(f,'w').write(str(time.time()))\nd=time.time()-float(open(f).read())\nprint(f'95,{88 if .5<d<4 else 60},4000,8192')\n")
    p.edit("render", lambda r: r["jobs"].pop())
    out = p.good("render", "trial", env={"INTENTOS_SENSOR": f'"{sys.executable}" "{p.path("heat.py")}"'.replace("\\", "/"), "FAKE": "ticks"})
    assert "88 degrees during a frame: paused" in out and "goes on" in out, out
    ticks = [float(x) for x in open(p.path("final/ticks.txt")).read().split()]
    assert max(b - a for a, b in zip(ticks, ticks[1:])) > 1.5, "the renderer kept working while it should have been paused"


@test("render: only one queue at a time")
def _(p):
    env = {**os.environ, "INTENTOS_PROJECT": p.dir, "INTENTOS_SENSOR": sensor(80, 60), "FAKE": "slow"}
    a = subprocess.Popen([sys.executable, "-B", os.path.join(SCRIPTS, "render.py"), "trial"], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _i in range(60):
            if os.path.exists(p.path("intentos/render.log")):
                break
            time.sleep(.1)
        p.bad("already running", "render", "trial")
    finally:
        a.wait(60)


def small_clips(p):
    from clip import ffmpeg
    for name, kind in (("a.mp4", "testsrc"), ("b.mp4", "testsrc2")):
        subprocess.run([ffmpeg(), "-loglevel", "error", "-f", "lavfi", "-i", f"{kind}=d=1:s=320x180:r=24", "-threads", "1", p.path(name)], check=True, timeout=60)


@test("clip: missing or broken clip refused, good clip gives frames")
def _(p):
    small_clips(p)
    p.bad("no such clip", "clip", "none.mp4", "r1")
    p.write("broken.mp4", "not a film")
    p.bad("0 frames", "clip", "broken.mp4", "r2")
    assert "24 frames" in p.good("clip", "a.mp4", "r3")
    p.bad("already holds frames", "clip", "a.mp4", "r3")


@test("blind test tool: unanswered pair refused, few pairs or losses give no claim, 8 of 10 does")
def _(p):
    small_clips(p)
    tool = os.path.join("..", "tests", "blind")
    p.write("c.json", json.dumps({f"p{i}": {"intentos": "a.mp4", "plain": "b.mp4"} for i in range(10)}))
    p.good(tool, "pack", "c.json", "out", timeout=110)
    p.bad("has no answer", tool, "tally", "out")
    with open(p.path("out-KEY-do-not-open.json"), encoding="utf-8") as f:
        key = {k["pair"]: k for k in json.load(f)}
    for wins, code in ((7, "MAY NOT CLAIM"), (8, "MAY SAY")):
        rows = ["pair,prompt,better,why"] + [f"{n},{k['prompt']},{'A' if (k['A'] == 'intentos') == (i < wins) else 'B'},x" for i, (n, k) in enumerate(sorted(key.items()))]
        p.write("out/answers.csv", "\n".join(rows))
        (p.bad if wins < 8 else lambda w, *a: p.good(*a))(code, tool, "tally", "out")


LIBRARY = "C:/scene-test/library/The-Last-Metre"


@test("look (real): The Last Metre answers when it is on this computer, and an unknown record is refused", [LIBRARY + "/bible.py"])
def _(p):
    on = {"INTENTOS_LIBRARY": LIBRARY}
    p.good("look", "watch", "scripts/*.py")
    assert "problem:too-few-triangles-near-camera" in p.good("look", "ask", "too few triangles near camera", env=on)
    p.good("look", "open", "problem:too-few-triangles-near-camera", env=on)
    p.bad("no such record", "look", "open", "problem:made-up-name", env=on)


@test("blender scripts: missing name, dead node, overridden value, unchanged value all stop (stand-in Blender)")
def _(p):
    code = subprocess.run([sys.executable, "-B", os.path.join(HERE, "blender_standin.py"), SCRIPTS], capture_output=True, text=True, timeout=60)
    assert code.returncode == 0, code.stdout + code.stderr


def one(item):
    name, f, needs = item
    if not all(os.path.exists(n) for n in needs):
        return name, "skipped", "files from our films are not on this computer"
    p, t = Project(), time.time()
    try:
        f(p)
        return name, "ok", f"{time.time() - t:.0f} s"
    except AssertionError as e:
        return name, "WRONG", str(e)
    except Exception as e:
        return name, "WRONG", f"{type(e).__name__}: {e}"
    finally:
        shutil.rmtree(p.dir, ignore_errors=True)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    want = " ".join(sys.argv[1:]).lower()
    with ThreadPoolExecutor(4) as pool:
        got = list(pool.map(one, [t for t in TESTS if want in t[0].lower()]))
    for name, result, text in got:
        print(f"{result:8} {name}" + (f"\n{text}\n" if result == "WRONG" else f"  ({text})"))
    count = {k: sum(r == k for _, r, _ in got) for k in ("ok", "WRONG", "skipped")}
    print(f"\n{count['ok']} ok, {count['WRONG']} wrong, {count['skipped']} skipped")
    sys.exit(1 if count["WRONG"] or not got else 0)
