"""Render a silent motion reference from directed block and camera tracks in Blender."""
import json
import math
from pathlib import Path
import subprocess
import sys
import tempfile

import bpy
from mathutils import Vector


def keyframes(track):
    previous = -1
    for frame, center, target in track:
        if not isinstance(frame, int) or not previous < frame < count or (previous < 0 and frame):
            raise ValueError("Start each track at frame zero and use increasing frame numbers inside the shot")
        if len(center) != 3 or len(target) != 3 or not all(math.isfinite(v) for v in center + target):
            raise ValueError("Expected two finite XYZ vectors per key")
        previous = frame
        yield frame, Vector(center), Vector(target)
    if previous < 0:
        raise ValueError("A track needs at least one key")


def material(obj, color):
    if len(color) != 3 or not all(0 <= c <= 1 for c in color):
        raise ValueError("Use RGB values in [0, 1]")
    obj.color = (*color, 1)


def animate(obj, frame):
    for prop in ("location", "rotation_euler"):
        obj.keyframe_insert(data_path=prop, frame=frame)


source, destination = map(Path, sys.argv[sys.argv.index("--") + 1:])
data = json.loads(source.read_text())
if not destination.name.endswith("-cuboid.mp4") or destination.exists():
    raise ValueError("Choose an unused <shot>-cuboid.mp4 output name")
fps, count = data["fps"], data["frames"]
width, height = data["size"]
if not all(type(n) is int and n > 0 for n in (fps, count, width, height)) or width % 2 or height % 2:
    raise ValueError("Use positive integers and even pixel dimensions")
if not data["blocks"] or len(data["camera"]) < 2 or data["camera"][-1][0] != count - 1:
    raise ValueError("Include blocks and camera keys spanning the entire shot")
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.frame_start, scene.frame_end = 0, count - 1
render = scene.render
render.engine = "BLENDER_WORKBENCH"
render.fps = fps
render.resolution_x, render.resolution_y, render.resolution_percentage = width, height, 100
render.image_settings.file_format = "PNG"
shading = scene.display.shading
shading.color_type = "OBJECT"
shading.show_cavity = True
shading.show_specular_highlight = False
bpy.ops.mesh.primitive_plane_add(size=100)
material(bpy.context.object, [0.18, 0.18, 0.18])
for name, block in data["blocks"].items():
    bpy.ops.mesh.primitive_cube_add(size=1)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = block["size"]
    material(obj, block["color"])
    for frame, center, angles in keyframes(block["keys"]):
        obj.location = center
        obj.rotation_euler = [math.radians(v) for v in angles]
        animate(obj, frame)

bpy.ops.object.camera_add()
camera = scene.camera = bpy.context.object
camera.data.lens = data.get("lensMm", 35)
for frame, position, target in keyframes(data["camera"]):
    if (target - position).length < 0.001:
        raise ValueError("Camera and target must be distinct")
    camera.location = position
    camera.rotation_euler = (target - position).to_track_quat("-Z", "Y").to_euler("XYZ", camera.rotation_euler)
    animate(camera, frame)

destination.parent.mkdir(parents=True, exist_ok=True)
with tempfile.TemporaryDirectory(dir=destination.parent) as tmp:
    render.filepath = str(Path(tmp) / "frame####")
    bpy.ops.render.render(animation=True)
    movie = Path(tmp) / "motion.mp4"
    subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-framerate", str(fps),
                    "-i", str(Path(tmp) / "frame%04d.png"), "-frames:v", str(count),
                    "-an", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "15",
                    "-movflags", "+faststart", str(movie)], check=True)
    destination.hardlink_to(movie)
