"""Small synthetic layout for path checks, with and without a false entrance."""

import json
import sys
from pathlib import Path

import bpy

if sys.argv[-2] == "verify":
    sys.path.insert(0, sys.argv[-1])
    from whole_set import check_props

    table = bpy.data.objects["dining-table"]
    assert abs(table.scale.x - 0.7) < 1e-5 and abs(table.rotation_euler.z - 0.2) < 1e-5
    assert table.modifiers.get("Trim")
    scene = bpy.context.scene
    assert table.active_material is None
    assert scene.render.engine == "BLENDER_WORKBENCH"
    assert scene.display.shading.color_type == "SINGLE"
    assert not any(ob.type == "LIGHT" for ob in scene.objects)

    def cross(x):
        keys = [{"space": "world", "position": [x, y, 1]} for y in [1, 3]]
        check_props([scene.objects["facade"]], {"props": [{"id": "cup", "keys": keys}]})

    cross(4)
    try:
        cross(5)
    except ValueError as error:
        assert "prop_path_blocked" in str(error)
    else:
        raise AssertionError("A solid section of wall did not block the prop")
    print("WHOLE_SET_VERIFIED")
    sys.exit(0)

D = Path(sys.argv[-1])
bpy.ops.wm.read_factory_settings(use_empty=True)
s = bpy.context.scene
s.world = bpy.data.worlds.new("Cloudy")
s.world.use_nodes = True
s.world.node_tree.nodes["Background"].inputs[0].default_value = (0.5, 0.6, 0.8, 1)


def box(name, p, size, c, role="fixture"):
    bpy.ops.mesh.primitive_cube_add(size=1, location=p)
    ob = bpy.context.object
    ob.name = name
    ob.dimensions = size
    ob["zoneId"] = k
    ob["role"] = role
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.diffuse_color = (*c, 1)
    m.node_tree.nodes.get("Principled BSDF").inputs[0].default_value = (*c, 1)
    ob.data.materials.append(m)
    return ob


kinds = ["parking", "approach", "context", "restroom", "entrance", "storage", "wash", "dining", "kitchen"]
zones = []
cameras = {}
links = []
for i, k in enumerate(kinds):
    x = i % 3 * 4
    y = i // 3 * 4
    zones.append(
        {
            "id": k,
            "name": k,
            "kind": k,
            "landmarks": [k + "-table"],
            "evidence": "fixture",
            "anchor": [x, y, 0],
            "bounds": [[x - 2, y - 2, -0.2], [x + 2, y + 2, 3.4]],
        }
    )
    for key, dy in [("front", -1.5), ("back", 1.5)]:
        cameras[k + "-" + key] = {
            "position": [x, y + dy, 1.6],
            "target": [x, y, 0.9],
            "lensMm": 24,
            "width": 128,
            "height": 96,
        }
    box(k + "-floor", (x, y, -0.05), (4, 4, 0.1), (0.45, 0.26, 0.17), "floor")
    box(k + "-table", (x + 0.92, y + 0.95, 0.42), (0.7, 0.9, 0.82), (0.1, 0.28, 0.5))
    if i >= 3:
        box(k + "-roof", (x, y, 3.1), (4, 4, 0.1), (0.7, 0.65, 0.51), "roof")
        if i >= 6:
            box(k + "-north", (x, y + 1.96, 1.5), (4, 0.08, 3), (0.7, 0.54, 0.23), "wall")
        if i % 3 == 2:
            box(k + "-east", (x + 1.96, y, 1.5), (0.08, 4, 3), (0.7, 0.54, 0.23), "wall")
        for sign in [-1, 1]:
            box(
                k + "-partition" + str(sign),
                (x + sign * 1.24, y - 1.96, 1.5),
                (1.5, 0.08, 3),
                (0.7, 0.54, 0.23),
                "wall",
            )
            box(
                k + "-west" + str(sign),
                (x - 1.96, y + sign * 1.24, 1.5),
                (0.08, 1.5, 3),
                (0.63, 0.45, 0.27),
                "wall",
            )
    if i == 4:
        box("shutter", (x, y - 1.96, 1.4), (0.98, 0.06, 2.8), (0.25, 0.28, 0.3), "door")
    if i % 3:
        links.append({"from": kinds[i - 1], "to": k})
    if i >= 3:
        links.append({"from": kinds[i - 3], "to": k, **({"doorId": "shutter"} if i == 4 else {})})
    bpy.ops.object.light_add(type="AREA", location=(x, y, 2.8))
    ob = bpy.context.object
    ob["zoneId"] = k
    ob.data.energy = 115
    ob.data.size = 2
spec = {
    "schemaVersion": 2,
    "revision": 1,
    "id": "market",
    "name": "Test market",
    "description": "Test shop",
    "units": "metres",
    "up": "Z",
    "invariants": ["fixed doorway"],
    "provenance": {"kind": "authored", "notes": "fixture"},
    "cameras": cameras,
    "states": {
        "open": {"label": "Open", "objects": {"shutter": {"visible": False}}, "light": 1},
        "closed": {"label": "Closed", "objects": {}, "light": 0.7},
    },
    "site": {
        "key": "market street 1",
        "aliases": ["Shop near market"],
        "kind": "restaurant",
        "openState": "open",
        "perimeter": "street and lot",
        "zones": zones,
        "links": links,
    },
}
for state in spec["states"].values():
    state.pop("light", None)
cameras["counter-detail"] = {
    "position": [4, 8, 1.5],
    "target": [4.9, 8.8, 0.7],
    "lensMm": 48,
    "width": 128,
    "height": 96,
    "purpose": "detail",
    "zoneId": "dining",
}
# A single mesh spans both sides of the entrance, including the open gap.
bpy.ops.object.select_all(action="DESELECT")
for sign in [-1, 1]:
    ob = s.objects["entrance-partition" + str(sign)]
    ob.select_set(True)
bpy.context.view_layer.objects.active = ob
bpy.ops.object.join()
ob.name = "facade"
ob["zoneId"] = "site"
table = s.objects["dining-table"]
table.rotation_euler.z = 0.2
table.modifiers.new("Trim", "BEVEL").width = 0.02
table.active_material.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 2
(D / "spec.json").write_text(json.dumps(spec))
for material in bpy.data.materials:
    if material.use_nodes:
        material.node_tree.nodes.new("ShaderNodeTexNoise")
bpy.ops.wm.save_as_mainfile(filepath=str(D / "blockout.blend"))
# Distinguish the furnished and placeholder cases with small fixture details.
for k, x, y in [("restroom", 0, 4), ("wash", 0, 8), ("kitchen", 8, 8)]:
    bpy.ops.mesh.primitive_torus_add(
        location=(x + 0.92, y + 0.95, 0.845), major_radius=0.22, minor_radius=0.025
    )
    ring = bpy.context.object
    ring.name = k + "-rim"
    ring["zoneId"] = k
    ring["role"] = "detail"
    enamel = bpy.data.materials.new("Enamel")
    enamel.diffuse_color = (0.8, 0.8, 0.75, 1)
    ring.data.materials.append(enamel)
k = "storage"
shelf = s.objects["storage-table"]
shelf.dimensions.z = 0.05
shelf.modifiers.new("Edge", "BEVEL").width = 0.02
for dy in (-0.38, 0.38):
    box("support" + str(dy), (8.92, 4.95 + dy, 0.2), (0.68, 0.04, 0.4), (0.4, 0.34, 0.21), "detail")
table.dimensions.z = 0.06
table.location.z = 0.8
k = "dining"
for dx in (-0.22, 0.22):
    for dy in (-0.3, 0.3):
        box(
            "leg" + str(dx) + str(dy),
            (4.92 + dx, 8.95 + dy, 0.385),
            (0.06, 0.06, 0.77),
            (0.12, 0.09, 0.05),
            "detail",
        )
# The production path must also accept a completely unpainted, unlit set.
for ob in list(s.objects):
    if ob.type == "LIGHT":
        bpy.data.objects.remove(ob, do_unlink=True)
    elif ob.type == "MESH":
        ob.data.materials.clear()
s.world = None
bpy.ops.wm.save_as_mainfile(filepath=str(D / "restaurant.blend"))
k = "entrance"
box("fake-wall", (4, 2.07, 1.32), (2, 0.04, 2.64), (0.7, 0.6, 0.4), "wall")
bpy.ops.wm.save_as_mainfile(filepath=str(D / "blocked.blend"))
for name in ["fake-wall", "entrance-west-1", "entrance-west1"]:
    bpy.data.objects.remove(s.objects[name], do_unlink=True)
bpy.ops.wm.save_as_mainfile(filepath=str(D / "undivided.blend"))
