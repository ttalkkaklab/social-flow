"""Reusable sheet geometry, wrist targets and grip transforms in a location shot."""
import json
import math
import os

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Euler, Matrix, Vector


def package(job, material):
    if job.get('parts'):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        root = bpy.data.objects.new(job['object'], None)
        bpy.context.collection.objects.link(root)
        for part in job['parts']:
            if part['shape'] == 'box':
                bpy.ops.mesh.primitive_cube_add(size=1)
            elif part['shape'] == 'cylinder':
                bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=.5, depth=1)
            else:
                bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, radius=.5)
            mesh = bpy.context.object
            mesh.name = part['name']
            mesh.parent = root
            mesh.dimensions = part['size']
            mesh.location = part['center']
            mesh.rotation_euler = [math.radians(v) for v in part.get('rotationDeg', [0,0,0])]
            mesh.data.materials.append(material(part.get('color',job['color'])))
        bpy.context.view_layer.update()
    else:
        bpy.ops.wm.open_mainfile(filepath=job['source'])
        root = bpy.data.objects.get(job['object'])
    if not root or root.parent:
        raise ValueError('Sheet source needs the named top-level root object')
    if any(abs(root.matrix_world[i][j] - float(i == j)) > 1e-4 for i in range(4) for j in range(4)):
        raise ValueError('Apply the root transform; the sheet root must be at the origin with unit scale')
    objects = {root, *root.children_recursive}
    if not any(o.type == 'MESH' for o in objects):
        raise ValueError('Sheet root has no mesh')
    if job.get('bones'):
        rigs = [o for o in objects if o.type == 'ARMATURE']
        if len(rigs) != 1:
            raise ValueError('Character sheet needs one armature below its root')
        for label, name in job['bones'].items():
            bone = rigs[0].pose.bones.get(name)
            if bone is None or (label != 'head' and not (bone.parent and bone.parent.parent)):
                raise ValueError('Missing sheet bone or arm chain: ' + name)
    if bpy.data.libraries or any(i.source == 'FILE' and i.filepath and not i.packed_file
                                 for i in bpy.data.images):
        raise ValueError('Pack external sheet dependencies in the source .blend first')
    points = [o.matrix_world @ Vector(corner) for o in objects if o.type == 'MESH' for corner in o.bound_box]
    bounds = {key:[round(fn(p[i] for p in points), 5) for i in range(3)] for key, fn in [('min',min),('max',max)]}
    with open(os.path.join(job['output'],'bounds.json'),'w',encoding='utf-8') as stream:
        json.dump(bounds, stream)
    bpy.data.libraries.write(os.path.join(job['output'], 'source.blend'), objects, compress=True)


def load_model(model):
    with bpy.data.libraries.load(model['source'], link=False) as (src, dst):
        names = list(src.objects)
        dst.objects = list(names)
    by_name = dict(zip(names, dst.objects))
    root = by_name[model['object']]
    for ob in [root, *root.children_recursive]:
        bpy.context.scene.collection.objects.link(ob)
    return root


def sample(keys, t, fields):
    """Piecewise linear world marks. Held endpoints extend to the shot boundary."""
    left = keys[0]
    for right in keys[1:]:
        if t < right['at']:
            u = (t-left['at'])/(right['at']-left['at'])
            return {f: mix(left[f], right[f], u) for f in fields}
        left = right
    return {f: left[f] for f in fields}


def mix(a, b, u):
    if isinstance(a, (list, tuple)):
        return [x + (y-x)*u for x, y in zip(a, b)]
    return a + (b-a)*u


def camera_sample(keys, t, style):
    fields = ['position', 'target', 'lensMm']
    if style != 'smooth' or len(keys) < 2:
        return sample(keys, t, fields)
    i = next((i for i in range(len(keys)-1) if t <= keys[i+1]['at']), len(keys)-2)
    a, b = keys[i:i+2]
    span = b['at']-a['at']
    u = (t-a['at'])/span

    def component(field, axis):
        def value(k):
            return keys[k][field] if axis is None else keys[k][field][axis]

        def tangent(k):
            if k == 0 or k == len(keys)-1:
                return 0
            before = (value(k)-value(k-1))/(keys[k]['at']-keys[k-1]['at'])
            after = (value(k+1)-value(k))/(keys[k+1]['at']-keys[k]['at'])
            return 2*before*after/(before+after) if before*after > 0 else 0

        return ((2*u**3-3*u*u+1)*value(i) + (u**3-2*u*u+u)*span*tangent(i)
                + (-2*u**3+3*u*u)*value(i+1) + (u**3-u*u)*span*tangent(i+1))

    return {f: [component(f, j) for j in range(3)] if f != 'lensMm' else component(f,None)
            for f in fields}


def grip_pose(key, rigs, grip):
    rotation = Euler(tuple(math.radians(v) for v in key.get('rotationDeg', [0, 0, 0]))).to_matrix().to_4x4()
    if key['space'] == 'world':
        return Matrix.Translation(Vector(key['position'])) @ rotation
    rig, bones = rigs[key['actor']]
    wrist = rig.matrix_world @ rig.pose.bones[bones[key['side']]].matrix
    # Strip rig/character scale from the prop. Grip is measured in the prop's own metres.
    return Matrix.LocRotScale(wrist.translation, wrist.to_quaternion(), None) @ rotation @ Matrix.Translation(-grip)


class SheetStage:
    def __init__(self, job, actors):
        self.plan = job.get('staging') or {}
        self.rigs = {}
        self.hands = []
        self.props = {}
        self.contacts = []
        self.samples = []
        self.previous_keys = {}
        models = {(m['kind'], m['id']): m for m in job.get('sheetModels', [])}
        for actor in self.plan.get('actors', []):
            aid = actor['id']
            model = models[('character', aid)]
            root = load_model(model)
            root.parent = actors[aid][0]
            root.scale.x *= model['recipe'].get('widthScale', 1)
            rig = next(o for o in [root, *root.children_recursive] if o.type == 'ARMATURE')
            bones = model['bones']
            self.rigs[aid] = (rig, bones)
            for hand in actor.get('hands', []):
                wrist = rig.pose.bones[bones[hand['side']]]
                target = bpy.data.objects.new(aid + '-' + hand['side'] + '-wrist-target', None)
                bpy.context.scene.collection.objects.link(target)
                ik = wrist.parent.constraints.new('IK')
                ik.target, ik.chain_count, ik.use_stretch = target, 2, False
                self.hands.append((target, hand['keys'], aid, hand['side']))
        for prop in self.plan.get('props', []):
            model = models[('prop', prop['id'])]
            root = load_model(model)
            root.name = 'sheet-prop-' + prop['id']
            self.props[prop['id']] = (root, Vector(model['recipe']['grip']), prop['keys'])

    def apply(self, actors, t, pose, frame=None):
        for target, keys, _, _ in self.hands:
            target.location = sample(keys, t, ['position'])['position']
            if frame is not None:
                target.keyframe_insert(data_path='location', frame=frame)
        bpy.context.view_layer.update()
        for pid, (root, grip, keys) in self.props.items():
            index = max(i for i, key in enumerate(keys) if key['at'] <= t)
            key = keys[index]
            transform = grip_pose(key, self.rigs, grip)
            if index+1 < len(keys) and key['space'] == keys[index+1]['space'] == 'world':
                u = (t-key['at'])/(keys[index+1]['at']-key['at'])
                transform = transform.lerp(grip_pose(keys[index+1], self.rigs, grip), u)
            previous = self.previous_keys.get(pid, index)
            if frame is not None and previous != index and (key['space']=='hand' or keys[previous]['space']=='hand'):
                old = grip_pose(keys[previous], self.rigs, grip)
                self.contacts.append({'prop':pid, 'frame':frame, 'gapMetres':round(((old @ grip)-(transform @ grip)).length, 4)})
            self.previous_keys[pid] = index
            root.location = transform.translation
            root.rotation_mode = 'QUATERNION'
            root.rotation_quaternion = transform.to_quaternion()
            if frame is not None:
                root.keyframe_insert(data_path='location',frame=frame)
                root.keyframe_insert(data_path='rotation_quaternion',frame=frame)
        bpy.context.view_layer.update()

        for aid, (_, head_marker) in actors.items():
            prop = self.props.get(pose[aid].get('gazeTarget'))
            if prop:
                root, grip, _ = prop
                direction = root.matrix_world @ grip - head_marker.matrix_world.translation
                if direction.length > 1e-6:
                    head_marker.rotation_quaternion = actors[aid][0].rotation_euler.to_quaternion().inverted() @ direction.to_track_quat('-Y', 'Z')
        for aid, (rig, bones) in self.rigs.items():
            head = rig.pose.bones[bones['head']]
            rest = head.bone.matrix_local.to_quaternion()
            head.rotation_mode = 'QUATERNION'
            head.rotation_quaternion = rest.inverted() @ actors[aid][1].rotation_quaternion @ rest
            if frame is not None:
                head.keyframe_insert(data_path='rotation_quaternion', frame=frame)
        bpy.context.view_layer.update()

    def observe(self, actors, frame):
        scene = bpy.context.scene
        points = {aid:head.matrix_world.translation for aid, (_,head) in actors.items()}
        points.update({pid:root.matrix_world @ grip for pid,(root,grip,_) in self.props.items()})
        subjects = {}
        for name, point in points.items():
            screen = world_to_camera_view(scene, scene.camera, point)
            delta = point-scene.camera.location
            blocker = None
            if delta.length > .0001:
                hit, _, _, _, obj, _ = scene.ray_cast(bpy.context.evaluated_depsgraph_get(),
                    scene.camera.location, delta.normalized(), distance=delta.length-.0001)
                if hit:
                    while obj.parent:
                        obj = obj.parent
                    owner = obj.name.removeprefix('actor-').removeprefix('sheet-prop-')
                    if owner != name:
                        blocker = owner
            subjects[name] = {'blockedBy':blocker, 'xy':[round(screen.x,3), round(screen.y,3)],
                              'inFrame':screen.z > 0 and 0 <= screen.x <= 1 and 0 <= screen.y <= 1}
        reach = {}
        for target, _, aid, side in self.hands:
            rig, bones = self.rigs[aid]
            wrist = (rig.matrix_world @ rig.pose.bones[bones[side]].matrix).translation
            reach[aid + '.' + side] = round((wrist-target.location).length, 4)
        self.samples.append({'frame':frame,'subjects':subjects,'wristErrorMetres':reach})

    def report(self, out):
        with open(os.path.join(out,'staging.json'),'w',encoding='utf-8') as stream:
            json.dump({'contacts':self.contacts, 'samples':self.samples}, stream)
