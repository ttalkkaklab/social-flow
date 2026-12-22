"""Keep inspection independent of the scene camera and timeline markers."""
import bpy
from mathutils import Vector


def walk_camera(scene=None, position=None, target=None):
    scene = scene or bpy.context.scene
    cam = next((o for o in scene.objects if o.type == 'CAMERA' and o.get('sfWalkCamera')), None)
    if cam is None:
        name = 'SF Walk'
        cam = bpy.data.objects.new(name, bpy.data.cameras.new(name))
        scene.collection.objects.link(cam)
        cam['sfWalkCamera'] = True
        cam.data.clip_start = 0.01
        cam.data.lens = 24
        cam.data.display_size = 0.15
        if scene.camera:
            bpy.context.view_layer.update()
            cam.matrix_world = scene.camera.matrix_world.copy()
        else:
            position = position or (0, -3, 1.6)
            target = target or (0, 0, 1)
    if position is not None:
        cam.location = position
        cam.rotation_euler = (Vector(target) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    # A local viewport camera leaves renders and camera cuts untouched.
    for screen in bpy.data.screens:
        if screen.name.split('.')[0] != 'Layout' and screen != bpy.context.screen:
            continue
        for area in screen.areas:
            if area.type != 'VIEW_3D':
                continue
            view = area.spaces.active
            view.use_local_camera = True
            view.camera = cam
            view.lock_camera = True
            view.clip_start = 0.01
            view.region_3d.view_perspective = 'CAMERA'
    return cam
