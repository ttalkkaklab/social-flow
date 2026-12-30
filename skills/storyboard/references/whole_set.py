"""Measure a packed set, test its paths and derive reusable looks and staging geometry."""

import itertools
import json
import math
import os
import re

import bpy
from mathutils import Euler, Matrix, Vector
from mathutils.bvhtree import BVHTree
from walk_camera import walk_camera


def require(condition, message):
    if not condition:
        raise ValueError("whole_set_required: " + message)


def pose(ob, base, state):
    change = state.get("objects", {}).get(base["id"], {})
    rotation = Euler([math.radians(x) for x in change.get("rotation", [0, 0, 0])]).to_matrix()
    arm = Vector(base["pivot"])
    center = Vector(change.get("position", base["position"])) + arm
    if "siteRest" in ob:
        # Keep object-space shaders and the authored scale. Apply only the
        # state delta to the rest matrix, about the actual object origin.
        rest = Matrix([ob["siteRest"][i : i + 4] for i in range(0, 16, 4)])
        ob.matrix_world = Matrix.Translation(center) @ rotation.to_4x4() @ rest.to_3x3().to_4x4()
    elif not ob.get("siteStatic"):
        ob.rotation_euler = rotation.to_euler()
        ob.location = center - rotation @ arm
    ob.hide_render = not change.get("visible", True)


def composition_display(scene):
    # Show silhouettes, contact and recesses consistently in the survey and
    # stills, including on completely unlit, material-free masters.
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "SINGLE"
    scene.display.shading.single_color = (0.55, 0.55, 0.55)
    scene.display.shading.show_cavity = True
    scene.display.shading.cavity_type = "BOTH"
    scene.display.render_aa = "8"


def look_display(scene):
    # The authored materials, lights and world, for comparison with photographs of
    # the real place or object. Every composition guide keeps the neutral display above.
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 64
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.use_denoising = True
    try:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        for kind in ("METAL", "OPTIX", "CUDA"):
            try:
                prefs.compute_device_type = kind
            except TypeError:
                continue
            prefs.get_devices()
            # The processor stays free for other work. A machine without a GPU keeps the CPU default.
            if not any(device.type == kind for device in prefs.devices):
                continue
            for device in prefs.devices:
                device.use = device.type == kind
            scene.cycles.device = "GPU"
            scene.cycles.denoising_use_gpu = True
            break
    except KeyError:
        pass
    scene.render.use_compositing = False
    scene.render.film_transparent = False


def review_light(scene):
    """Light a scene that has no lamp and no lit world, so its materials can be judged."""
    if any(ob.type == "LIGHT" and not ob.hide_render and ob.data.energy > 0 for ob in scene.objects):
        return False
    world = scene.world
    if world and world.use_nodes and any(
        # Blender's own default world is a 0.05 grey, too dark to judge a material by.
        n.type == "BACKGROUND" and n.inputs["Strength"].default_value
        * (1 if n.inputs["Color"].is_linked else max(n.inputs["Color"].default_value[:3])) > 0.1
        for n in world.node_tree.nodes
    ):
        return False
    scene.world = bpy.data.worlds.new("Review light")
    scene.world.use_nodes = True
    background = scene.world.node_tree.nodes["Background"]
    background.inputs["Color"].default_value = (0.75, 0.8, 0.9, 1)
    background.inputs["Strength"].default_value = 0.6
    sun = bpy.data.lights.new("Review sun", "SUN")
    sun.energy, sun.angle = 3, 0.05
    ob = bpy.data.objects.new("Review sun", sun)
    ob.rotation_euler = (0.7, 0.2, 0.6)
    scene.collection.objects.link(ob)
    return True


def clear_segment(solids, a, b, message):
    a, b = Vector(a), Vector(b)
    if (b - a).length <= 0.004:
        return
    for ob in solids:
        if ob.hide_render:
            continue
        inv = ob.matrix_world.inverted()
        p, q = inv @ a, inv @ b
        direction = (q - p).normalized()
        hit = ob.ray_cast(p + direction * 0.002, direction, distance=max(0, (q - p).length - 0.004))
        require(not hit[0], message + " through " + ob.name)


def check_props(solids, staging):
    for prop in staging.get("props", []):
        for a, b in zip(prop["keys"], prop["keys"][1:]):
            if a["space"] == b["space"] == "world":
                clear_segment(solids, a["position"], b["position"], "prop_path_blocked: " + prop["id"])


def check_walk(scene, site, zones, site_cameras, objects):
    # Sweep a standing box along each segment, including diagonal travel. Floor
    # rays also catch disconnected floating walk marks and gaps in the slab.
    vertices, faces = [], []
    for ob in scene.objects:
        if ob.type != "MESH" or ob.hide_render:
            continue
        start = len(vertices)
        vertices.extend(ob.matrix_world @ v.co for v in ob.data.vertices)
        faces.extend(tuple(start + i for i in p.vertices) for p in ob.data.polygons)
    world = BVHTree.FromPolygons(vertices, faces)
    hull = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    # An open lot partitioned only on paper is not a building. Check the
    # canopy and surrounding walls against evaluated surfaces at eye height.
    architecture = []
    for ob in scene.objects:
        if ob.get("role") in ("wall", "roof") and not ob.hide_render:
            architecture.append(ob)

    def ray(origin, direction, distance, role):
        return any(
            o.get("role") == role
            and o.ray_cast(
                o.matrix_world.inverted() @ origin,
                o.matrix_world.inverted().to_3x3() @ Vector(direction),
                distance=distance,
            )[0]
            for o in architecture
        )

    for z in zones.values():
        private = z["kind"] in ("restroom", "bathroom", "sleeping", "storage")
        if z["kind"] in ("approach", "parking", "context", "grounds") or (
            not private and z.get("openAirEvidence")
        ):
            continue
        eye = Vector(z["anchor"]) + Vector((0, 0, 1.5))
        require(ray(eye, (0, 0, 1), 30, "roof"), "missing indoor overhead cover in " + z["id"])
        hits = sum(
            ray(eye, (math.cos(i * math.pi / 6), math.sin(i * math.pi / 6), 0), 50, "wall") for i in range(12)
        )
        require(hits >= 3, "no enclosing architecture in " + z["id"])
        if private:
            # A room label in an undivided hall cannot supply privacy. Look for
            # a partition beside each opening leading out to the next zone.
            for link in site["links"]:
                if z["id"] not in (link["from"], link["to"]):
                    continue
                other = link["to"] if link["from"] == z["id"] else link["from"]
                delta = Vector(zones[other]["anchor"]) - Vector(z["anchor"])
                if abs(delta.z) > 1.8:
                    continue
                across = Vector((-delta.y, delta.x, 0)).normalized()
                require(
                    any(
                        ray(eye + across * d, delta.normalized(), delta.length, "wall")
                        for d in (0, 0.65, -0.65, 1, -1)
                    ),
                    "missing partition between " + z["id"] + " and " + other,
                )
    if site["kind"] != "outdoor":
        outside = next(z for z in zones.values() if z["kind"] == "approach")
        entrance = next(z for z in zones.values() if z["kind"] == "entrance")
        eye = Vector(outside["anchor"]) + Vector((0, 0, 1.5))
        bearing = Vector(entrance["anchor"]) - Vector(outside["anchor"])
        angle = math.atan2(bearing.y, bearing.x)
        require(
            any(
                ray(
                    eye, (math.cos(angle + i * 0.1), math.sin(angle + i * 0.1), 0), bearing.length + 5, "wall"
                )
                for i in range(-6, 7)
            ),
            "no facade facing the approach",
        )
    # Test openings against the closed/rest geometry too. A missing shutter
    # link would otherwise let a camera route pass in every operating state.
    thresholds = {}
    for row in objects:
        if row["role"] == "door":
            mesh = scene.objects[row["id"]].data
            thresholds[row["id"]] = BVHTree.FromPolygons(
                [Vector(row["position"]) + v.co for v in mesh.vertices],
                [list(p.vertices) for p in mesh.polygons],
            )
    for link in site["links"]:
        a, b = link["from"], link["to"]
        route = [Vector(p) for p in [zones[a]["anchor"], *link.get("via", []), zones[b]["anchor"]]]
        for p, q in itertools.pairwise(route):
            delta = q - p
            lateral = Vector((-delta.y, delta.x, 0))
            require(lateral.length > 0.001, "invalid walking segment " + a + " to " + b)
            lateral.normalize()
            require(abs(delta.z) <= math.hypot(delta.x, delta.y), "vertical jump " + a + " to " + b)

            corners = [
                v + lateral * t + Vector((0, 0, h))
                for v in (p, q)
                for t in (-0.30, 0.30)
                for h in (0.12, 1.86)
            ]
            require(
                not world.overlap(BVHTree.FromPolygons(corners, hull)),
                "blocked 60 cm passage " + a + " to " + b,
            )
            for name, door in thresholds.items():
                if door.ray_cast(p + Vector((0, 0, 1)), delta.normalized(), delta.length)[0] is not None:
                    require(
                        link.get("doorId") == name, "identify doorId " + name + " between " + a + " and " + b
                    )
            steps = math.ceil(delta.length / 0.12)
            for i in range(steps + 1):
                foot = p.lerp(q, i / steps)
                for offset in (-0.24, 0, 0.24):
                    point = foot + lateral * offset
                    hit = world.ray_cast(point + Vector((0, 0, 0.12)), (0, 0, -1), 0.24)[0]
                    require(hit is not None, "unsupported passage " + a + " to " + b)
                    near = world.find_nearest(point + Vector((0, 0, 0.9)), 0.055 if offset else 0.295)[0]
                    require(near is None, "obstacle in passage " + a + " to " + b)
    for z in zones.values():
        for side in ("front", "back"):
            name = z["id"] + "-" + side
            spec = site_cameras[name]
            eye = Vector(spec["position"])
            require(world.find_nearest(eye, 0.04)[0] is None, "camera in a wall: " + name)
            ray = Vector(spec["target"]) - eye
            require(
                world.ray_cast(eye, ray.normalized(), min(0.5, ray.length * 0.7))[0] is None,
                "blocked sightline: " + name,
            )


def check_furnishing(scene, zones, objects):
    # Detect the specific blockout failure. This is not an aesthetic score.
    # Evaluate visible shapes independently of paint, shaders and lighting.
    rooms = {
        "dining",
        "kitchen",
        "wash",
        "storage",
        "restroom",
        "living",
        "sleeping",
        "bathroom",
        "work",
        "interior",
    }
    furniture = {z["id"]: [] for z in zones.values() if z["kind"] in rooms}
    for row in objects:
        if row["role"] not in ("fixture", "detail") or row["zoneId"] not in furniture:
            continue
        ob = scene.objects[row["id"]]
        if not ob.hide_render:
            furniture[row["zoneId"]].append(ob)

    for key, items in furniture.items():
        # An assembly of rectangular parts can convey a detailed silhouette.
        # A single textured or untextured box cannot stand for a whole room.
        require(
            items
            and (len(items) > 1 or len(items[0].data.vertices) != 8 or len(items[0].data.polygons) != 6),
            "unfinished blockout in " + key + ": model functional shapes, gaps and clearances",
        )


def collect(scene, zones, baked, moving):
    objects = []
    # Materialize collection instances on this working copy only.
    for ob in list(scene.objects):
        if ob.instance_collection:
            bpy.ops.object.select_all(action="DESELECT")
            ob.select_set(True)
            bpy.context.view_layer.objects.active = ob
            bpy.ops.object.duplicates_make_real(use_base_parent=True, use_hierarchy=True)
            for child in bpy.context.selected_objects:
                if ob.get("zoneId") and not child.get("zoneId"):
                    child["zoneId"] = ob["zoneId"]
            ob.instance_collection = None
        if ob.type in ("CURVE", "FONT", "SURFACE"):
            bpy.ops.object.select_all(action="DESELECT")
            ob.select_set(True)
            bpy.context.view_layer.objects.active = ob
            bpy.ops.object.convert(target="MESH")
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    require(
        not any(instance.is_instance for instance in deps.object_instances),
        "realize remaining procedural instances on the shoot copy before measuring the site",
    )
    # Freeze world transforms before unlinking parents or changing modifiers.
    transforms = {ob: ob.evaluated_get(deps).matrix_world.copy() for ob in scene.objects}
    for ob in list(scene.objects):
        require(
            ob.type in ("MESH", "LIGHT", "CAMERA", "EMPTY"), "convert geometry to meshes first: " + ob.name
        )
        require(
            not ob.animation_data and not ob.instance_collection, "apply animation or instances: " + ob.name
        )
        if ob.type in ("EMPTY", "CAMERA", "LIGHT"):
            continue
        collections = {c.get("zoneId") for c in ob.users_collection if c.get("zoneId")}
        zone = ob.get("zoneId") or (next(iter(collections)) if len(collections) == 1 else None)
        ob["zoneId"] = zone or ""
        require(zone in zones or zone == "site", "unassigned geometry: " + ob.name)
        require(
            not ob.hide_render and not ob.hide_viewport and ob.visible_get(), "hidden geometry: " + ob.name
        )
        if ob.get("locationId"):
            key = ob["locationId"]
            require(key == ob.name or key not in bpy.data.objects, "duplicate landmark " + key)
            ob.name = key
        elif not re.fullmatch("[a-zA-Z0-9_-]{1,54}", ob.name):
            ob["label"] = ob.get("label", ob.name)
            ob.name = "detail-" + str(len(objects))
        require(
            re.fullmatch("[a-zA-Z0-9_-]{1,54}", ob.name)
            and ob.name not in ("constructor", "prototype", "__proto__", "location-camera", "key", "fill"),
            "give the mesh a stable ID: " + ob.name,
        )
        role = ob.get("role", "fixture")
        require(
            role in ("fixture", "wall", "roof", "floor", "door", "detail"), "invalid mesh role " + ob.name
        )
        obj = ob.evaluated_get(deps)
        matrix = transforms[ob]
        mesh = bpy.data.meshes.new_from_object(obj, depsgraph=deps)
        require(len(mesh.polygons), "provide mesh geometry: " + ob.name)
        mesh.transform(matrix)
        low = Vector([min(v.co[i] for v in mesh.vertices) for i in range(3)])
        high = Vector([max(v.co[i] for v in mesh.vertices) for i in range(3)])
        center = (low + high) * 0.5
        for v in mesh.vertices:
            v.co -= center
        # Keep the original mesh, UVs, modifiers and transforms for the detailed
        # render. The centred evaluated copy is only used for path checks and staging.
        baked[ob.name] = mesh
        if ob.name in moving:
            ob.parent = None
            ob.constraints.clear()
            ob["siteRest"] = [v for row in matrix for v in row]
        else:
            ob["siteStatic"] = True
        ob["locationId"] = ob.name
        objects.append(
            {
                "id": ob.name,
                "label": ob.get("label", ob.name),
                "zoneId": zone,
                "kind": "mesh",
                "role": role,
                "fixed": role in ("floor", "roof", "wall"),
                "position": list(center),
                "pivot": list(matrix.translation - center),
                "size": [max(0.001, x) for x in high - low],
                "color": "#999999",
            }
        )
    return objects


def survey(scene, m, out, camera):
    dest = os.path.join(out, "survey")
    os.makedirs(dest)
    composition_display(scene)
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.film_transparent = False
    scene.render.use_border = False
    scene.render.use_stamp = False
    scene.render.use_sequencer = False
    scene.render.use_compositing = False

    def capture(name):
        scene.render.filepath = os.path.join(dest, name + ".png")
        bpy.ops.render.render(write_still=True)
        image = bpy.data.images.load(scene.render.filepath, check_existing=False)
        try:
            image.scale(32, 32)
            values = [v for i, v in enumerate(image.pixels) if i % 4 != 3]
            require(max(values) > 0.01 and max(values) - min(values) > 0.005, "dark or blank survey " + name)
        finally:
            bpy.data.images.remove(image)

    for key, spec in m["cameras"].items():
        cam = camera(spec)
        cam.data.clip_start = 0.015
        capture(key)
    bounds = [b for z in m["site"]["zones"] for b in [z["bounds"], *z.get("extensions", [])]]
    low = Vector([min(b[0][i] for b in bounds) for i in range(3)])
    high = Vector([max(b[1][i] for b in bounds) for i in range(3)])
    center = (low + high) * 0.5
    cam = camera(
        {
            "position": [center.x, center.y, high.z + 10],
            "target": list(center),
            "lensMm": 35,
            "width": 960,
            "height": 960,
        }
    )
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = 1.05 * max((high - low)[:2])
    for ob in scene.objects:
        if ob.get("role") == "roof":
            ob.hide_render = True
    capture("plan")
    bpy.data.objects.remove(cam, do_unlink=True)


def build(job, camera):
    m, out = job["manifest"], job["output"]
    site = m["site"]
    zones = {z["id"]: z for z in site["zones"]}
    bpy.ops.wm.open_mainfile(filepath=job["blend"], load_ui=False, use_scripts=False)
    scene = bpy.context.scene
    require(
        len(bpy.data.scenes) == 1
        and not bpy.data.libraries
        and not bpy.utils.blend_paths(absolute=True, packed=False),
        "pack all resources and localize one static scene",
    )
    require(abs(scene.unit_settings.scale_length - 1) < 1e-5, "use metre units")
    require(not bpy.data.objects.get("location-camera"), "reserve location-camera for staging")
    bpy.context.preferences.filepaths.save_version = 0
    for marker in list(scene.timeline_markers):
        if marker.camera:
            scene.timeline_markers.remove(marker)
    scene.render.use_border = False
    scene.render.use_sequencer = False
    scene.render.use_compositing = False
    composition_display(scene)
    baked = {}
    moving = {
        key
        for state in m["states"].values()
        for key, change in state.get("objects", {}).items()
        if "rotation" in change or "position" in change
    }
    objects = collect(scene, zones, baked, moving)
    require(objects, "the set is empty")
    state = m["states"][site["openState"]]
    for row in objects:
        pose(scene.objects[row["id"]], row, state)
    bpy.context.view_layer.update()
    render_file = os.path.join(out, "render.blend")
    entry = next(iter(m["cameras"].values()))
    walk_camera(scene, entry["position"], entry["target"])
    bpy.ops.wm.save_as_mainfile(filepath=render_file, compress=True)
    for row in objects:
        ob = scene.objects[row["id"]]
        ob.parent = None
        ob.constraints.clear()
        ob.modifiers.clear()
        ob.data = baked[row["id"]]
        for attr in ("siteRest", "siteStatic"):
            if attr in ob:
                del ob[attr]
        ob.rotation_mode = "XYZ"
        ob.matrix_world = Matrix.Identity(4)
        pose(ob, row, state)
    bpy.context.view_layer.update()
    check_walk(scene, site, zones, m["cameras"], objects)
    check_furnishing(scene, zones, objects)
    with open(os.path.join(out, "objects.json"), "w", encoding="utf8") as f:
        json.dump(objects, f)
    for row in objects:
        ob = scene.objects[row["id"]]
        pose(ob, row, {})
        mat = bpy.data.materials.new(row["id"])
        mat.diffuse_color = (0.32, 0.32, 0.32, 1.0)
        ob.data.materials.clear()
        ob.data.materials.append(mat)
        if len(ob.data.polygons) > 1500:
            mod = ob.modifiers.new("Staging detail", "DECIMATE")
            mod.ratio = 1500 / len(ob.data.polygons)
            bpy.context.view_layer.objects.active = ob
            bpy.ops.object.modifier_apply(modifier=mod.name)
    for ob in list(scene.objects):
        if ob.type != "MESH":
            bpy.data.objects.remove(ob, do_unlink=True)
    scene.world = bpy.data.worlds.new("Staging")
    scene.world.use_nodes = True
    bpy.data.orphans_purge(do_recursive=True)
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(out, "preview.glb"),
        export_format="GLB",
        export_extras=True,
        export_animations=False,
        export_cameras=False,
        export_lights=False,
    )
    walk_camera(scene, entry["position"], entry["target"])
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out, "staging.blend"), compress=True)
    bpy.ops.wm.open_mainfile(filepath=render_file, load_ui=False, use_scripts=False)
    survey(bpy.context.scene, m, out, camera)
