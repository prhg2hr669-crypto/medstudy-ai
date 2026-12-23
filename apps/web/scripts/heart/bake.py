"""Light on the heart, traced by Blender (Cycles) and kept on the points of its meshes.

For each point: the share of light that reaches it from around, with every
part in place and with the fat and its vessels taken away; the same from close
by, for the inside of the heart when it is opened; and how far the tissue goes
on under it, as the share of light it stops. Run by light.ts with a Python that has Blender as a
module (pip install bpy==5.3.1, needs Python 3.13):

    python bake.py <folder with the meshes at rest>
"""

import json
import sys
from pathlib import Path

import bpy
import numpy as np

FOLDER = Path(sys.argv[-1])
TYPES = {"Float32Array": np.float32, "Uint32Array": np.uint32, "Uint8Array": np.uint8}
# How far something can be and still take light away, cm: outside, in an open cavity, inside a wall.
AROUND, NEAR, THROUGH = 2.4, 1.0, 0.42
SAMPLES = 48


def read(name):
    raw = (FOLDER / f"{name}.mesh").read_bytes()
    at = 0
    for entry in json.loads((FOLDER / f"{name}.mesh.json").read_text()):
        arrays = {}
        for a in entry["arrays"]:
            dtype = TYPES[a["type"]]
            arrays[a["key"]] = np.frombuffer(raw, dtype, a["length"], at)
            at += -(-a["length"] * dtype().itemsize // 4) * 4
        yield entry["name"], arrays


def glowing(name, distance, inside):
    """A material as bright as the light that reaches it."""
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    nodes, links = material.node_tree.nodes, material.node_tree.links
    nodes.clear()
    light = nodes.new("ShaderNodeAmbientOcclusion")
    light.samples = 1
    light.inside = inside
    light.inputs["Distance"].default_value = distance
    emission = nodes.new("ShaderNodeEmission")
    links.new(light.outputs["AO"], emission.inputs["Color"])
    links.new(emission.outputs["Emission"], nodes.new("ShaderNodeOutputMaterial").inputs["Surface"])
    return material


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = SAMPLES
scene.cycles.use_denoising = False
scene.render.bake.target = "VERTEX_COLORS"

around, near, through = glowing("around", AROUND, False), glowing("near", NEAR, False), glowing("through", THROUGH, True)
objects = {}
for group in ("tissue", "fat", "valves", "tubes"):
    for name, a in read(f"{group}-rest"):
        # The conduction system lies inside the walls, and is not lit by the room.
        if group == "tubes" and np.any(a["wave"]):
            continue
        mesh = bpy.data.meshes.new(name)
        points, corners = a["positions"].reshape(-1, 3), a["indices"].reshape(-1, 3)
        mesh.from_pydata(points.tolist(), [], corners.tolist(), shade_flat=False)
        mesh.normals_split_custom_set_from_vertices(a["normals"].reshape(-1, 3).tolist())
        mesh.color_attributes.new("light", "FLOAT_COLOR", "POINT")
        mesh.materials.append(around)
        o = bpy.data.objects.new(name, mesh)
        scene.collection.objects.link(o)
        objects[name] = (group, o)


def bake(names, material):
    bpy.ops.object.select_all(action="DESELECT")
    for name in names:
        o = objects[name][1]
        o.data.materials[0] = material
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
    bpy.ops.object.bake(type="EMIT", target="VERTEX_COLORS")
    out = {}
    for name in names:
        colours = objects[name][1].data.color_attributes["light"]
        values = np.empty(4 * len(colours.data), np.float32)
        colours.data.foreach_get("color", values)
        out[name] = values[::4].copy()
    return out


everything = list(objects)
muscle = [n for n in everything if objects[n][0] in ("tissue", "valves")]
def show(names):
    for name in everything:
        objects[name][1].hide_render = name not in names


tubes = [n for n in everything if objects[n][0] == "tubes"]
light = bake(tubes, around)
# A thin vessel would darken the few points of the wall that happen to lie under it.
show([n for n in everything if n not in tubes])
light |= bake([n for n in everything if n not in tubes], around)
thick = bake(muscle, through)
show(muscle)
bare = bake(muscle, around)
close = bake(muscle, near)

with open(FOLDER / "light.bin", "wb") as f:
    index = []
    for name in everything:
        for key, values in (("light", light), ("bare", bare), ("close", close), ("thick", thick)):
            if name in values:
                f.write(values[name].tobytes())
                index.append({"name": name, "key": key, "length": len(values[name])})
(FOLDER / "light.json").write_text(json.dumps(index))
