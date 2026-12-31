"""Checks the logic of bl_tools.py with a made-up bpy. This is NOT a test in Blender."""
import sys
import types
from types import SimpleNamespace as N

bpy = types.ModuleType("bpy")
sys.modules["bpy"] = bpy
sys.path.insert(0, sys.argv[1])
import bl_tools as T


def stops(f, words):
    try:
        f()
    except SystemExit as e:
        assert words in str(e), e
        return
    raise AssertionError(f"should have stopped: {words}")


sock = lambda v, linked=False: N(default_value=v, is_linked=linked)
node = lambda s, used=True: N(inputs={"Roughness": s}, outputs=[N(is_linked=used)])
mat = lambda n: N(name="Vest", node_tree=N(nodes={"BSDF": n}))
stops(lambda: T.must({"C-LIFEVEST.001": 1}, "C-LIFEVEST"), "NOT FOUND")          # the real name that a fix once missed
assert T.must({"C-LIFEVEST.001": 1}, "C-LIFEVEST.001") == 1
assert T.set_input(mat(node(sock(.5))), "BSDF", "Roughness", .7) == (.5, .7)
stops(lambda: T.set_input(mat(node(sock(.5, True))), "BSDF", "Roughness", .7), "driven by a link")
stops(lambda: T.set_input(mat(node(sock(.5), False)), "BSDF", "Roughness", .7), "not connected")
stops(lambda: T.set_input(mat(node(sock(.7))), "BSDF", "Roughness", .7), "changes nothing")
o = N(name="Vest", material_slots=[N(material=N(name="C-LIFEVEST.001")), N(material=N(name="Strap"))])
assert T.material_of(o, "lifevest").name == "C-LIFEVEST.001"
stops(lambda: T.material_of(o, "vest-old"), "0 materials")


class Prefs:
    def __init__(self, cards):
        self.cards, self.devices = cards, []

    def refresh_devices(self):
        self.devices = [N(type=c, use=False) for c in self.cards]


def with_cards(cards):
    scene = N(render=N(engine="CYCLES"), cycles=N(device="CPU"))
    bpy.context = N(scene=scene, preferences=N(addons={"cycles": N(preferences=Prefs(cards))}))
    return scene


s = with_cards(["CPU", "OPTIX"])
assert T.gpu_on() == "OPTIX" and s.cycles.device == "GPU"
with_cards(["CPU"])
stops(T.gpu_on, "NO GRAPHICS CARD")
print("ok")
