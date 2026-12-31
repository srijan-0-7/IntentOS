"""Runs inside Blender. Measures the real scene and writes the numbers the other checks read. Changes nothing in the scene.
Background:  blender -b scene.blend --python probe.py -- PROJECT_FOLDER
Live (MCP):  import sys; sys.path.insert(0, r"SKILL/scripts"); import probe; probe.measure(r"PROJECT_FOLDER")
Reads intentos/shots.json, and intentos/parts.json for movement:
 {"lead":{"subject":"creature","size_m":9,"start":0,"end":60,"fast":false,"parts":{"hips":{"object":"Rig","bone":"hips","main":true}}, "watch":"head"}}
Writes intentos/probe.json and intentos/tracks/NAME.json (your ref, contacts and allow entries in an existing track are kept).
Limits: it cannot see what hides behind something else, and it does not know about texture repeats set in the material."""
import json
import math
import os
import random
import sys

import bpy
import numpy as np
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector

DETAIL_NODES = {"TEX_NOISE", "TEX_VORONOI", "TEX_WAVE", "TEX_MUSGRAVE", "TEX_BRICK", "TEX_GABOR"}


def read(path):
    with open(path, encoding="utf-8-sig") as f:
        return json.load(f)


def write(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=1)


def camera_at(scene, f):
    scene.frame_set(f)
    marks = [m for m in scene.timeline_markers if m.camera and m.frame <= f]
    if marks:
        scene.camera = max(marks, key=lambda m: m.frame).camera
    return scene.camera


def on_screen(scene, cam, corners):
    """Share of the picture height, or None when out of view."""
    v = [world_to_camera_view(scene, cam, c) for c in corners]
    v = [p for p in v if p.z > 0]
    if not v:
        return None
    x0, x1, y0, y1 = min(p.x for p in v), max(p.x for p in v), min(p.y for p in v), max(p.y for p in v)
    if x1 < 0 or x0 > 1 or y1 < 0 or y0 > 1:
        return None
    if len(v) < 8:
        y0, y1 = 0, 1                              # it reaches behind the lens: treat it as filling the frame
    return min(y1, 1) - max(y0, 0)


def closest(cam, obj, matrix):
    co = np.empty(len(obj.data.vertices) * 3, np.float32)
    obj.data.vertices.foreach_get("co", co)
    m = np.array(matrix)
    p = co.reshape(-1, 3) @ m[:3, :3].T + m[:3, 3]
    eye, ahead = np.array(cam.matrix_world.translation), -np.array(cam.matrix_world.col[2][:3])
    d = p - eye
    front = d @ ahead > cam.data.clip_start
    return float(np.linalg.norm(d[front], axis=1).min()) if front.any() else None


def detail(scene, cam, obj, matrix, dist):
    """How far the outline is from a true curve, and how stretched the largest texture is, both in screen pixels."""
    import bmesh
    width = scene.render.resolution_x * scene.render.resolution_percentage / 100
    per_metre = width * cam.data.lens / cam.data.sensor_width / max(dist, 1e-3)
    scale = abs(matrix.determinant()) ** (1 / 3)
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.edges.ensure_lookup_table(), bm.faces.ensure_lookup_table()
    pick = random.Random(1)
    edges = bm.edges if len(bm.edges) <= 20000 else [bm.edges[pick.randrange(len(bm.edges))] for _ in range(20000)]
    off = []
    for e in edges:
        a = e.calc_face_angle(0)
        if math.radians(1) < a < math.radians(60):         # sharper than this is a real corner
            off.append(e.calc_length() * scale * per_metre * a / 8)
    facet = float(np.percentile(off, 95)) if off else 0.0
    uv, stretch, procedural = bm.loops.layers.uv.active, None, False
    images = []
    for s in obj.material_slots:
        if s.material and s.material.node_tree:
            for n in s.material.node_tree.nodes:
                if n.type == "TEX_IMAGE" and n.image and n.outputs[0].is_linked:
                    images.append(n.image.size[0] * n.image.size[1])
                procedural |= n.type in DETAIL_NODES
    if uv and images and max(images):
        faces = bm.faces if len(bm.faces) <= 20000 else [bm.faces[pick.randrange(len(bm.faces))] for _ in range(20000)]
        world = flat = 0.0
        for f in faces:
            world += f.calc_area() * scale ** 2
            p = [l[uv].uv for l in f.loops]
            flat += abs(sum(p[i].x * p[i - 1].y - p[i - 1].x * p[i].y for i in range(len(p)))) / 2
        if world and flat:
            stretch = per_metre / math.sqrt(flat * max(images) / world)
    bm.free()
    return facet, stretch, procedural


def objects(scene, shots, fps):
    seen = {}
    for s in shots:
        frames = sorted({*range(s["start"], s["end"], 6), s["end"] - 1})
        for f in frames:
            cam = camera_at(scene, f)
            dg = bpy.context.evaluated_depsgraph_get()
            here = set()
            for i in dg.object_instances:
                o = i.instance_object if i.is_instance else i.object
                if o.type != "MESH" or not i.show_self or o.original.hide_render or not len(o.data.vertices):
                    continue
                m = i.matrix_world.copy()
                tall = on_screen(scene, cam, [m @ Vector(c) for c in o.bound_box])
                if tall is None:
                    continue
                name = o.original.name
                x = seen.setdefault(name, {"name": name, "seconds_seen": 0, "closest_m": 1e9, "max_screen": 0, "facet_px": 0, "texture_stretch": None, "procedural": False})
                here.add(name)
                x["max_screen"] = round(max(x["max_screen"], tall), 4)
                reach = (m.translation - cam.matrix_world.translation).length - max((m @ Vector(c) - m.translation).length for c in o.bound_box)
                if reach > 5 and tall < .15:
                    x["closest_m"] = min(x["closest_m"], max(reach, 0))
                    continue
                d = closest(cam, o, m)
                if d is not None and d < x["closest_m"] - .01:
                    x["closest_m"], x["worst_frame"] = round(d, 3), f
                    x["facet_px"], x["texture_stretch"], x["procedural"] = detail(scene, cam, o, m, d)
            for name in here:
                seen[name]["seconds_seen"] += min(6, s["end"] - f) / fps
    return sorted(seen.values(), key=lambda x: x["closest_m"])


def lights(scene):
    out = []
    dg = bpy.context.evaluated_depsgraph_get()
    for i in dg.object_instances:
        o = i.instance_object if i.is_instance else i.object
        if o.type == "LIGHT" and not o.original.hide_render and o.original.name not in {x["name"] for x in out}:
            out.append({"name": o.original.name, "type": o.data.type, "energy": o.data.energy})
    return out


def shots_light(scene, shots):
    out = []
    for s in shots:
        cam = camera_at(scene, (s["start"] + s["end"]) // 2)
        x = {"name": s["name"], "exposure": scene.view_settings.exposure}
        sun = next((o for o in scene.objects if o.type == "LIGHT" and o.data.type == "SUN" and not o.hide_render), None)
        if sun:
            to_sun = (sun.matrix_world.to_3x3() @ Vector((0, 0, 1))).normalized()
            view = (cam.matrix_world.to_3x3() @ Vector((0, 0, -1))).normalized()
            x["sun_direction"], x["sun_angle"] = [round(v, 4) for v in to_sun], round(math.degrees(view.angle(to_sun)), 1)
        e = []
        for f in (s["start"], s["end"] - 1):
            scene.frame_set(f)
            e.append(scene.view_settings.exposure)
        x["exposure_moves"] = abs(e[0] - e[1]) > .01
        out.append(x)
    return out


def tracks(scene, folder, fps):
    path = os.path.join(folder, "parts.json")
    if not os.path.exists(path):
        return
    for name, t in read(path).items():
        out = os.path.join(folder, "tracks", name + ".json")
        old = read(out) if os.path.exists(out) else {}
        parts = {k: {"main": bool(p.get("main")), "cyclic": bool(p.get("cyclic")), "pos": [], "rot": [], "local": [],
                     "contacts": old.get("parts", {}).get(k, {}).get("contacts", [])} for k, p in t["parts"].items()}
        cam = {"pos": [], "rot": [], "screen": []}
        for f in range(t["start"], t["end"]):
            c = camera_at(scene, f)
            dg = bpy.context.evaluated_depsgraph_get()
            for k, p in t["parts"].items():
                o = bpy.data.objects.get(p["object"])
                if o is None:
                    raise SystemExit(f"NOT FOUND: object '{p['object']}'")
                e = o.evaluated_get(dg)
                m, local = e.matrix_world, e.matrix_local
                if p.get("bone"):
                    b = e.pose.bones.get(p["bone"])
                    if b is None:
                        raise SystemExit(f"NOT FOUND: bone '{p['bone']}' in {p['object']}: {[x.name for x in e.pose.bones][:30]}")
                    m = e.matrix_world @ b.matrix
                    local = b.parent.matrix.inverted() @ b.matrix if b.parent else b.matrix
                hidden = o.hide_render
                parts[k]["pos"].append([None] * 3 if hidden else list(m.translation))
                parts[k]["rot"].append(list(m.to_quaternion())), parts[k]["local"].append(list(local.to_quaternion()))
                if k == t.get("watch"):
                    v = world_to_camera_view(scene, c, m.translation)
                    cam["screen"].append([v.x, v.y])
            e = c.evaluated_get(dg).matrix_world
            cam["pos"].append(list(e.translation)), cam["rot"].append(list(e.to_quaternion()))
        if not cam["screen"]:
            del cam["screen"]
        if old.get("camera", {}).get("locked"):
            cam["locked"] = old["camera"]["locked"]
        write(out, {**{k: old[k] for k in ("ref", "allow") if k in old}, "fps": fps, "subject": t["subject"], "size_m": t["size_m"],
                    "fast": bool(t.get("fast")), "parts": parts, "camera": cam})
        print("wrote", out)


def measure(project):
    folder = os.path.join(project, "intentos")
    d = read(os.path.join(folder, "shots.json"))
    scene, fps = bpy.context.scene, d["fps"]
    frame, camera = scene.frame_current, scene.camera
    try:
        w = scene.world.node_tree.nodes if scene.world and scene.world.node_tree else []
        output = next((n for n in w if n.type == "OUTPUT_WORLD"), None)
        write(os.path.join(folder, "probe.json"), {
            "engine": scene.render.engine, "device": scene.cycles.device if hasattr(scene, "cycles") else "",
            "skies": sum(n.type in ("TEX_ENVIRONMENT", "TEX_SKY") for n in w),
            "haze": bool(output and output.inputs["Volume"].is_linked) or any("haze" in o.name.lower() or "fog" in o.name.lower() for o in scene.objects if not o.hide_render),
            "lights": lights(scene), "shots": shots_light(scene, d["shots"]), "objects": objects(scene, d["shots"], fps)})
        tracks(scene, folder, fps)
    finally:
        scene.camera = camera
        scene.frame_set(frame)
    print("wrote", os.path.join(folder, "probe.json"))


if __name__ == "__main__" and "--" in sys.argv:
    measure(sys.argv[sys.argv.index("--") + 1])
