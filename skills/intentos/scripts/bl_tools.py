"""Runs inside Blender. Small helpers that stop instead of failing silently.
Live through Blender MCP:   import sys; sys.path.insert(0, r"SKILL/scripts"); import bl_tools as T
In the background:          the same two lines at the top of the script"""
import bpy

BLUR_AT_CUTS = {"first": "START", "last": "END"}


def must(collection, name):
    """The named thing, or a stop that lists what does exist. A misspelt name once made a fix change nothing."""
    x = collection.get(name)
    if x is None:
        close = [k for k in collection.keys() if name.split(".")[0].lower() in k.lower()][:12]
        raise SystemExit(f"NOT FOUND: '{name}'. Similar names: {close or 'none'}")
    return x


def material_of(obj, contains=""):
    """The material really on the object, not one with a likely name."""
    found = [s.material for s in obj.material_slots if s.material and contains.lower() in s.material.name.lower()]
    if len(found) != 1:
        raise SystemExit(f"{obj.name}: {len(found)} materials match '{contains}': {[s.material.name for s in obj.material_slots if s.material]}")
    return found[0]


def set_input(material, node, socket, value):
    """Set a node value and prove it took. Refuses when a link would override it, or when the node leads nowhere."""
    n = must(material.node_tree.nodes, node)
    s = must(n.inputs, socket)
    if s.is_linked:
        raise SystemExit(f"{material.name}/{node}/{socket} is driven by a link, so setting it changes nothing")
    if not any(o.is_linked for o in n.outputs):
        raise SystemExit(f"{material.name}/{node} is not connected to anything")
    before = tuple(s.default_value) if hasattr(s.default_value, "__len__") else s.default_value
    s.default_value = value
    after = tuple(s.default_value) if hasattr(s.default_value, "__len__") else s.default_value
    if before == after:
        raise SystemExit(f"{material.name}/{node}/{socket} already was {before}: this edit changes nothing")
    return before, after


def gpu_on():
    """Use the graphics card and prove it. Opening a file can drop this setting without a word (26 s a frame against 0.8)."""
    scene = bpy.context.scene
    if scene.render.engine != "CYCLES":
        return scene.render.engine
    pr = bpy.context.preferences.addons["cycles"].preferences
    for kind in ("OPTIX", "CUDA", "HIP", "METAL", "ONEAPI"):
        try:
            pr.compute_device_type = kind
        except TypeError:
            continue
        pr.refresh_devices()
        cards = [d for d in pr.devices if d.type == kind]
        if cards:
            for d in pr.devices:
                d.use = d.type == kind
            scene.cycles.device = "GPU"
            return kind
    raise SystemExit("NO GRAPHICS CARD: Cycles would render on the processor")
