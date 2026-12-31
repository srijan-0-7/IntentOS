"""Runs inside Blender. Renders the frames it is given, one file each, and never leaves half a file under a finished name.
  blender -b scene.blend --python bl_render.py -- --dir OUT --frames 1,2,3 [--shots intentos/shots.json]
With --shots, blur on the first and last frame of a shot stays inside that shot."""
import argparse
import json
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bl_tools


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--dir", required=True), p.add_argument("--frames", required=True), p.add_argument("--shots")
    o = p.parse_args(sys.argv[sys.argv.index("--") + 1:])
    scene = bpy.context.scene
    print("rendering on", bl_tools.gpu_on(), flush=True)
    r = scene.render
    r.image_settings.file_format = "PNG"
    r.use_persistent_data = True
    usual, edges = r.motion_blur_position, {}
    if o.shots:
        with open(o.shots, encoding="utf-8") as f:
            for s in json.load(f)["shots"]:
                edges[s["start"]], edges[s["end"] - 1] = bl_tools.BLUR_AT_CUTS["first"], bl_tools.BLUR_AT_CUTS["last"]
    os.makedirs(o.dir, exist_ok=True)
    for f in map(int, o.frames.split(",")):
        final, part = os.path.join(o.dir, f"{f:04d}.png"), os.path.join(o.dir, f"part_{f:04d}.png")
        r.motion_blur_position = edges.get(f, usual)
        scene.frame_set(f)
        r.filepath = part
        bpy.ops.render.render(write_still=True)
        os.replace(part, final)
        print("frame", f, flush=True)


main()
