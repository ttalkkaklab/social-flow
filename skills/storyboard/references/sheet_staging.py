"""Reusable sheet geometry, wrist targets and grip transforms in a location shot."""
import json
import math
import os
import tempfile
from walk_camera import walk_camera

import bpy
import numpy as np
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
    if job.get('bones'):
        rigs = [o for o in objects if o.type == 'ARMATURE']
        head_bone = rigs[0].pose.bones.get(job['bones']['head'])
        head_mid = rigs[0].matrix_world @ head_bone.head.lerp(head_bone.tail, .5)
        landmarks = {
            'headCenterZ': round(head_mid.z, 5),
            'crownZ': bounds['max'][2],
            'baseZ': bounds['min'][2],
        }
        with open(os.path.join(job['output'], 'landmarks.json'), 'w', encoding='utf-8') as stream:
            json.dump(landmarks, stream)
    # Isolate the asset from the artist's other scenes and cameras before saving a navigable file.
    with tempfile.TemporaryDirectory() as folder:
        path = os.path.join(folder, 'asset.blend')
        bpy.data.libraries.write(path, objects)
        bpy.ops.wm.read_factory_settings(use_empty=True)
        load_model({'source': path, 'object': job['object']})
    center = (Vector(bounds['min']) + Vector(bounds['max'])) * .5
    distance = max(.1, (Vector(bounds['max']) - Vector(bounds['min'])).length * 1.5)
    walk_camera(position=center + Vector((0, -distance, 0)), target=center)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(job['output'], 'source.blend'), compress=True)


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
    if any(key.get('rollDeg') for key in keys):
        fields.append('rollDeg')
        keys = [dict(key, rollDeg=key.get('rollDeg', 0)) for key in keys]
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

    return {f: [component(f, j) for j in range(3)] if f in ('position', 'target') else component(f,None)
            for f in fields}


def grip_pose(key, rigs, grip):
    rotation = Euler(tuple(math.radians(v) for v in key.get('rotationDeg', [0, 0, 0]))).to_matrix().to_4x4()
    if key['space'] == 'world':
        return Matrix.Translation(Vector(key['position'])) @ rotation
    rig, bones = rigs[key['actor']]
    wrist = rig.matrix_world @ rig.pose.bones[bones[key['side']]].matrix
    # Strip rig/character scale from the prop. Grip is measured in the prop's own metres.
    return Matrix.LocRotScale(wrist.translation, wrist.to_quaternion(), None) @ rotation @ Matrix.Translation(-grip)


class CameraCheck:
    """Collect violations and intersect feasible lens multipliers at one fixed camera path."""

    def __init__(self):
        self.issues = {}
        self.total = 0
        self.low, self.high = 0., math.inf
        self.lower, self.upper = '', ''
        self.invalid_geometry = False

    def fail(self, code, message, severity=1., group=None):
        self.total += 1
        key = (code, group or message)
        previous = self.issues.get(key)
        if not previous or severity > previous['severity']:
            self.issues[key] = dict(code=code, message=message, severity=severity)

    def bound(self, label, low=0., high=math.inf):
        if low > self.low:
            self.low, self.lower = low, label
        if high < self.high:
            self.high, self.upper = high, label

    def position(self, label, x, left, right):
        # x(s) = .5 + s * (x(1) - .5). A centred point cannot change sides.
        if x == .5:
            if not left <= x <= right:
                self.bound(label, high=0.)
        else:
            self.bound(label, *sorted(((left-.5)/(x-.5), (right-.5)/(x-.5))))

    def refuse(self, job, proposal):
        diagnostic = job.get('diagnostic')
        if not diagnostic:
            raise ValueError('blender_camera_direction: ' + next(iter(self.issues.values()))['message'])
        # Preserve the worst sample for each cause before filling the remaining space.
        worst = {}
        for row in self.issues.values():
            if row['code'] not in worst or row['severity'] > worst[row['code']]['severity']:
                worst[row['code']] = row
        rows = list(worst.values())
        rows.extend(row for row in self.issues.values() if row is not worst[row['code']])
        # Bound the encoded report below the reader's 128 KiB limit, including
        # the targets for at most 64 camera keys.
        issues = []
        for row in rows[:80]:
            text = row['message'].encode('utf-8')[:1024].decode('utf-8', 'ignore')
            issues.append(dict(code=row['code'], message=text))
        report = dict(token=diagnostic['token'], shotId=diagnostic['shotId'], total=self.total,
                      issues=issues, proposal=proposal)
        with open(os.path.join(job['output'], 'camera-direction.json'), 'x', encoding='utf-8') as stream:
            json.dump(report, stream, ensure_ascii=False, allow_nan=False)
        raise ValueError('blender_camera_direction: ' + report['shotId'] + ' ' + report['token'])


class SheetStage:
    def __init__(self, job, actors):
        self.check = CameraCheck()
        self.plan = job.get('staging') or {}
        self.rigs = {}
        self.variants = {}
        self.baselines = {}
        self.calibration = {}
        self.bone_tracks = {}
        self.prev_bone_quats = {}
        self._pose_cache = {}
        self.hands = []
        self.props = {}
        self.prop_visibility = {}
        self.prop_visibility_baselines = {}
        self.contacts = []
        self.samples = []
        self.landmarks = job.get('landmarks', [])
        self.previous_keys = {}
        frame_end = max(1, int(job.get('frameEnd') or 1))
        def snap_at(at_val):
            if frame_end <= 1:
                return float(at_val)
            return math.ceil(float(at_val) * (frame_end - 1) - 1e-7) / (frame_end - 1)

        models = {(m['kind'], m['id'], m['version']): m for m in job.get('sheetModels', [])}
        self.poses = {}
        for actor in self.plan.get('actors', []):
            aid = actor['id']
            marks = [{'at': 0, 'version': actor['version']}, *actor.get('poses', [])]
            variants = {}
            for version in dict.fromkeys(m['version'] for m in marks):
                model = models[('character', aid, version)]
                root = load_model(model)
                root.parent = actors[aid][0]
                root.scale.x *= model['recipe'].get('widthScale', 1)
                objects = [root, *root.children_recursive]
                rig = next(o for o in objects if o.type == 'ARMATURE')
                meshes = [o for o in objects if o.type == 'MESH']
                variants[version] = (rig, model['bones'], meshes)
                # Capture immutable baseline pose in QUATERNION mode before any IK or track mutates bones.
                base = {}
                for pb in rig.pose.bones:
                    q = pb.rotation_quaternion.copy() if pb.rotation_mode == 'QUATERNION' else pb.rotation_euler.to_quaternion()
                    pb.rotation_mode = 'QUATERNION'
                    pb.rotation_quaternion = q.copy()
                    base[pb.name] = (q.copy(), pb.location.copy())
                self.baselines[(aid, version)] = base
                # Calibrate facial reference origin (0.91*h in upright neutral rig) and crown (1.00*h) in head-bone local space.
                recipe_h = float(model['recipe']['height'])
                rest_max_z = float(model['bounds']['max'][2])
                rest_min_z = float(model['bounds']['min'][2])
                head_pb = rig.pose.bones[model['bones']['head']]
                head_mat = head_pb.matrix.copy()
                head_inv = head_mat.inverted()
                head_mid_rig = head_pb.head.lerp(head_pb.tail, .5)
                if rest_max_z >= .95 * recipe_h:
                    ref_rig = Vector((0.0, 0.0, .91 * recipe_h))
                    crown_rig = Vector((0.0, 0.0, recipe_h))
                else:
                    ref_rig = Vector((head_mid_rig.x, head_mid_rig.y, head_mid_rig.z - .03 * recipe_h))
                    crown_rig = Vector((head_mid_rig.x, head_mid_rig.y, rest_max_z))
                self.calibration[(aid, version)] = {
                    'recipeHeight': recipe_h,
                    'restMinZ': rest_min_z,
                    'restMaxZ': rest_max_z,
                    'headRefLocal': head_inv @ ref_rig,
                    'crownLocal': head_inv @ crown_rig,
                    'headRestQuat': head_pb.bone.matrix_local.to_quaternion(),
                }
            self.variants[aid] = variants
            if len(variants) > 1:
                self.poses[aid] = (marks, variants)
            self.rigs[aid] = variants[actor['version']][:2]
            ik_bones = set()
            for hand in actor.get('hands', []):
                target = bpy.data.objects.new(aid + '-' + hand['side'] + '-wrist-target', None)
                bpy.context.scene.collection.objects.link(target)
                for rig, bones, _ in variants.values():
                    wrist = rig.pose.bones[bones[hand['side']]]
                    if wrist.parent:
                        ik_bones.add(wrist.parent.name)
                        if wrist.parent.parent:
                            ik_bones.add(wrist.parent.parent.name)
                    ik = wrist.parent.constraints.new('IK')
                    ik.target, ik.chain_count, ik.use_stretch = target, 2, False
                self.hands.append((target, hand['keys'], aid, hand['side']))
            tracks = []
            for track in actor.get('boneKeys', []):
                bname = track['bone']
                for ver, (rig, _, _) in variants.items():
                    if rig.pose.bones.get(bname) is None:
                        avail = ', '.join(sorted(rig.pose.bones.keys()))
                        raise ValueError(f"Unknown bone '{bname}' on {aid} v{ver}; available: {avail}")
                if bname in ik_bones:
                    raise ValueError(f"Cannot animate IK chain bone '{bname}' on {aid} while hand IK is active")
                rot_raw = [{'at': snap_at(k['at']), 'val': list(k['rotationDeg'])} for k in track['keys'] if k.get('rotationDeg') is not None]
                loc_raw = [{'at': snap_at(k['at']), 'val': list(k['location'])} for k in track['keys'] if k.get('location') is not None]
                if rot_raw and rot_raw[0]['at'] > 0:
                    rot_raw.insert(0, {'at': 0.0, 'val': [0.0, 0.0, 0.0]})
                if loc_raw and loc_raw[0]['at'] > 0:
                    loc_raw.insert(0, {'at': 0.0, 'val': [0.0, 0.0, 0.0]})
                tracks.append({'bone': bname, 'rot': rot_raw, 'loc': loc_raw})
            if tracks:
                self.bone_tracks[aid] = tracks
        for prop in self.plan.get('props', []):
            model = models[('prop', prop['id'], prop['version'])]
            root = load_model(model)
            root.name = 'sheet-prop-' + prop['id']
            self.props[prop['id']] = (root, Vector(model['recipe']['grip']), prop['keys'])
            if prop.get('visibility'):
                self.prop_visibility[prop['id']] = [dict(key, at=snap_at(key['at'])) for key in prop['visibility']]
                self.prop_visibility_baselines[prop['id']] = [
                    (obj, obj.hide_render, obj.hide_viewport) for obj in [root, *root.children_recursive]
                ]

    def active_version(self, aid, t):
        if aid not in self.poses:
            return next(iter(self.variants[aid].keys()))
        marks, _ = self.poses[aid]
        return next(key['version'] for key in reversed(marks) if key['at'] <= t + 1e-9)

    def select_pose(self, t, frame=None):
        self._pose_cache.clear()
        # A different posed mesh can share a path and hand targets with the opening rig.
        for aid, (marks, variants) in self.poses.items():
            selected = next(key['version'] for key in reversed(marks) if key['at'] <= t + 1e-9)
            self.rigs[aid] = variants[selected][:2]
            for version, (_, _, meshes) in variants.items():
                for mesh in meshes:
                    mesh.hide_render = mesh.hide_viewport = version != selected
                    if frame is not None:
                        for attr in ('hide_render', 'hide_viewport'):
                            mesh.keyframe_insert(data_path=attr, frame=frame)

    def apply(self, actors, t, pose, frame=None):
        self._pose_cache.clear()
        self.select_pose(t, frame)
        head_deltas = {}
        for aid, variants in self.variants.items():
            ver = self.active_version(aid, t)
            rig, bones, _ = variants[ver]
            base = self.baselines[(aid, ver)]
            tracks = self.bone_tracks.get(aid, [])
            if tracks:
                # Reset tracked bones to captured variant baseline first for deterministic seeking.
                for tr in tracks:
                    pb = rig.pose.bones[tr['bone']]
                    bq, bl = base[tr['bone']]
                    pb.rotation_mode = 'QUATERNION'
                    pb.rotation_quaternion = bq.copy()
                    pb.location = bl.copy()
                for tr in tracks:
                    bname = tr['bone']
                    pb = rig.pose.bones[bname]
                    rest = pb.bone.matrix_local.to_3x3()
                    bq, bl = base[bname]
                    if tr['rot']:
                        deg = sample(tr['rot'], t, ['val'])['val']
                        world_rot = Euler(tuple(math.radians(v) for v in deg), 'XYZ').to_matrix()
                        dq = (rest.inverted() @ world_rot @ rest).to_quaternion()
                        if bname == bones['head']:
                            head_deltas[aid] = world_rot.to_quaternion()
                        q = dq @ bq
                        qkey = (aid, ver, bname)
                        prev_q = self.prev_bone_quats.get(qkey)
                        if prev_q is not None and prev_q.dot(q) < 0:
                            q = -q
                        self.prev_bone_quats[qkey] = q.copy()
                        pb.rotation_quaternion = q
                        if frame is not None and bname != bones['head']:
                            pb.keyframe_insert(data_path='rotation_quaternion', frame=frame)
                    if tr['loc']:
                        dloc = sample(tr['loc'], t, ['val'])['val']
                        pb.location = bl + rest.inverted() @ Vector(dloc)
                        if frame is not None:
                            pb.keyframe_insert(data_path='location', frame=frame)
        for target, keys, _, _ in self.hands:
            target.location = sample(keys, t, ['position'])['position']
            if frame is not None:
                target.keyframe_insert(data_path='location', frame=frame)
        bpy.context.view_layer.update()
        for pid, (root, grip, keys) in self.props.items():
            visibility = self.prop_visibility.get(pid)
            if visibility:
                visible = next(key['visible'] for key in reversed(visibility) if key['at'] <= t + 1e-9)
                for mesh, original_render, original_viewport in self.prop_visibility_baselines[pid]:
                    mesh.hide_render = original_render if visible else True
                    mesh.hide_viewport = original_viewport if visible else True
                    if frame is not None:
                        mesh.keyframe_insert(data_path='hide_render', frame=frame)
                        mesh.keyframe_insert(data_path='hide_viewport', frame=frame)
            index = max(i for i, key in enumerate(keys) if key['at'] <= t)
            key = keys[index]
            key_grip = Vector(key['grip']) if key.get('grip') is not None else grip
            transform = grip_pose(key, self.rigs, key_grip)
            if index+1 < len(keys) and key['space'] == keys[index+1]['space'] == 'world':
                u = (t-key['at'])/(keys[index+1]['at']-key['at'])
                next_grip = Vector(keys[index+1]['grip']) if keys[index+1].get('grip') is not None else grip
                transform = transform.lerp(grip_pose(keys[index+1], self.rigs, next_grip), u)
            previous = self.previous_keys.get(pid, index)
            if frame is not None and previous != index and (key['space']=='hand' or keys[previous]['space']=='hand'):
                prev_key = keys[previous]
                prev_grip = Vector(prev_key['grip']) if prev_key.get('grip') is not None else grip
                prev_rigs = dict(self.rigs)
                if prev_key['space'] == 'hand' and prev_key['actor'] in self.poses:
                    pver = self.active_version(prev_key['actor'], max(0.0, t - 1e-6))
                    prev_rigs[prev_key['actor']] = self.variants[prev_key['actor']][pver][:2]
                old = grip_pose(prev_key, prev_rigs, prev_grip)
                rot_gap = round(math.degrees(old.to_quaternion().rotation_difference(transform.to_quaternion()).angle), 2)
                self.contacts.append({
                    'prop':pid,
                    'frame':frame,
                    'gapMetres':round(((old @ grip)-(transform @ grip)).length, 4),
                    'rotationGapDeg':rot_gap,
                })
            self.previous_keys[pid] = index
            root.location = transform.translation
            root.rotation_mode = 'QUATERNION'
            root.rotation_quaternion = transform.to_quaternion()
            if frame is not None:
                root.keyframe_insert(data_path='location',frame=frame)
                root.keyframe_insert(data_path='rotation_quaternion',frame=frame)
        bpy.context.view_layer.update()

        # Evaluate current skull positions before solving gaze so kneeling/seated eyelines aim accurately.
        head_origins = {}
        for aid, (_, head_marker) in actors.items():
            if aid in self.rigs:
                ver = self.active_version(aid, t)
                rig, bones, _ = self.variants[aid][ver]
                cal = self.calibration[(aid, ver)]
                head_pb = rig.pose.bones[bones['head']]
                head_origins[aid] = rig.matrix_world @ (head_pb.matrix @ cal['headRefLocal'])
            else:
                head_origins[aid] = head_marker.matrix_world.translation.copy()

        for aid, (_, head_marker) in actors.items():
            target_id = pose[aid].get('gazeTarget')
            target_pt = None
            if target_id in head_origins:
                target_pt = head_origins[target_id]
            elif target_id in self.props:
                proot, pgrip, _ = self.props[target_id]
                target_pt = proot.matrix_world @ pgrip
            elif target_id and bpy.data.objects.get(target_id) is not None:
                target_pt = bpy.data.objects[target_id].matrix_world.translation.copy()
            if target_pt is not None:
                direction = target_pt - head_origins[aid]
                if direction.length > 1e-6:
                    head_marker.rotation_quaternion = actors[aid][0].rotation_euler.to_quaternion().inverted() @ direction.to_track_quat('-Y', 'Z')

        for aid, (rig, bones) in self.rigs.items():
            ver = self.active_version(aid, t)
            cal = self.calibration[(aid, ver)]
            head = rig.pose.bones[bones['head']]
            rest = cal['headRestQuat']
            world_aim = actors[aid][0].rotation_euler.to_quaternion() @ actors[aid][1].rotation_quaternion
            if aid in head_deltas:
                world_aim = world_aim @ head_deltas[aid]
            if head.parent:
                rest_local = (head.parent.bone.matrix_local.inverted() @ head.bone.matrix_local).to_quaternion()
                parent_world_q = (rig.matrix_world @ head.parent.matrix).to_quaternion()
                q_head = (parent_world_q @ rest_local).inverted() @ world_aim @ rest
            else:
                q_head = (rig.matrix_world.to_quaternion() @ rest).inverted() @ world_aim @ rest
            qkey = (aid, ver, bones['head'])
            prev_q = self.prev_bone_quats.get(qkey)
            if prev_q is not None and prev_q.dot(q_head) < 0:
                q_head = -q_head
            self.prev_bone_quats[qkey] = q_head.copy()
            head.rotation_mode = 'QUATERNION'
            head.rotation_quaternion = q_head
            if frame is not None:
                head.keyframe_insert(data_path='rotation_quaternion', frame=frame)
        bpy.context.view_layer.update()

    def sightline(self, name, point, precise=False):
        scene = bpy.context.scene
        screen = world_to_camera_view(scene, scene.camera, point)
        delta = point-scene.camera.location
        blocker, surface_gap = None, None
        if delta.length > .0001:
            graph, direction = bpy.context.evaluated_depsgraph_get(), delta.normalized()
            start = scene.camera.location.copy()
            while True:
                hit, surface, _, _, obj, _ = scene.ray_cast(graph, start, direction,
                    distance=max(0, (point-start).length-.0001))
                # A state hides set objects from the render only; the ray still meets them.
                if not hit or not obj.hide_render:
                    break
                start = surface + direction*.0005
                if (point-start).dot(direction) <= .0001:
                    hit = False
                    break
            if hit:
                while obj.parent:
                    obj = obj.parent
                owner = obj.name.removeprefix('actor-').removeprefix('sheet-prop-')
                if owner != name:
                    blocker = owner
                    surface_gap = (surface-point).length
        return {'blockedBy':blocker, 'surfaceGap':surface_gap, 'xy':[screen.x, screen.y] if precise else [round(screen.x,3), round(screen.y,3)],
                'depth':screen.z if precise else round(screen.z, 3),
                'inFrame':screen.z > 0 and 0 <= screen.x <= 1 and 0 <= screen.y <= 1}

    def _actor_pose_metrics(self, name, actors, height):
        scene = bpy.context.scene
        frame = scene.frame_current
        rig_pair = self.rigs.get(name)
        cache_key = (frame, name, id(rig_pair[0]) if rig_pair else 0)
        cached = self._pose_cache.get(cache_key)
        if cached is not None:
            return cached
        root, head_empty = actors[name]
        foot = root.matrix_world.translation.copy()
        if not rig_pair:
            metrics = {
                'foot': foot,
                'headRef': head_empty.matrix_world.translation.copy(),
                'headQuat': head_empty.matrix_world.to_quaternion(),
                'crownZ': foot.z + height,
                'baseZ': foot.z,
                'meshMaxZ': foot.z + height,
            }
            self._pose_cache[cache_key] = metrics
            return metrics
        rig, bones = rig_pair
        ver = next((v for v, (r, _, _) in self.variants[name].items() if r == rig), next(iter(self.variants[name].keys())))
        cal = self.calibration[(name, ver)]
        _, _, meshes = self.variants[name][ver]
        graph = bpy.context.evaluated_depsgraph_get()
        eval_rig = rig.evaluated_get(graph)
        eval_head = eval_rig.pose.bones[bones['head']]
        head_world = eval_rig.matrix_world @ eval_head.matrix
        head_ref = eval_rig.matrix_world @ (eval_head.matrix @ cal['headRefLocal'])
        crown_pt = eval_rig.matrix_world @ (eval_head.matrix @ cal['crownLocal'])
        # The trunk bone that hinges nearest half the standing height.
        hips = min([eval_head, *eval_head.parent_recursive], key=lambda b: abs(b.bone.head_local.z - .5 * cal['recipeHeight']))
        head_quat = head_world.to_quaternion() @ cal['headRestQuat'].inverted()
        min_z, max_z = foot.z, crown_pt.z
        got_mesh = False
        for obj in meshes:
            if obj.hide_render:
                continue
            eval_obj = obj.evaluated_get(graph)
            verts = eval_obj.data.vertices
            if not verts:
                continue
            xyz = np.empty(len(verts) * 3, dtype=np.float32)
            verts.foreach_get('co', xyz)
            mw = np.array(eval_obj.matrix_world, dtype=np.float32)
            zs = xyz.reshape(-1, 3) @ mw[2, :3] + mw[2, 3]
            lo_z, hi_z = float(zs.min()), float(zs.max())
            min_z = lo_z if not got_mesh else min(min_z, lo_z)
            max_z = hi_z if not got_mesh else max(max_z, hi_z)
            got_mesh = True
        metrics = {
            'foot': foot,
            'headRef': head_ref,
            'hips': eval_rig.matrix_world @ hips.head,
            'headQuat': head_quat,
            'crownZ': crown_pt.z,
            'baseZ': min(foot.z, min_z),
            'meshMaxZ': max(crown_pt.z, max_z),
        }
        self._pose_cache[cache_key] = metrics
        return metrics

    def _posed_z(self, metrics, height, fraction, full_body=False):
        crown_z = metrics['meshMaxZ'] if full_body else metrics['crownZ']
        base_z = metrics['baseZ']
        # Upright neutral rig has crown_z == foot.z + height and base_z == foot.z,
        # reducing algebraically to foot.z + fraction * height.
        if abs((crown_z - metrics['foot'].z) - height) < 1e-4 and abs(base_z - metrics['foot'].z) < 1e-4:
            return metrics['foot'].z + fraction * height
        if full_body:
            span = max(.25 * height, crown_z - base_z)
            if fraction < 0:
                return base_z + fraction * height
            if fraction > 1:
                return crown_z + (fraction - 1.0) * height
            return base_z + fraction * span
        if fraction >= .4:
            return max(base_z, crown_z - (1.0 - fraction) * height)
        if fraction < 0:
            return base_z + fraction * height
        body_span = max(.25 * height, crown_z - base_z)
        return base_z + fraction * body_span

    def _leans(self, metrics, height):
        # Standing rigs carry the head a little forward of the mark.
        return (metrics['headRef'].xy - metrics['foot'].xy).length >= .1 * height

    def _posed_point(self, metrics, height, fraction, full_body=False):
        """World place of a body height: over the mark when upright, along the trunk when it leans."""
        foot, head = metrics['foot'], metrics['headRef']
        if not self._leans(metrics, height):
            return Vector((foot.x, foot.y, self._posed_z(metrics, height, fraction, full_body)))
        hips = metrics['hips']
        if fraction >= .91:
            return head + Vector((0, 0, (fraction - .91) * height))
        if fraction >= .5:
            return hips.lerp(head, (fraction - .5) / .41)
        # ponytail: the legs run from the mark to the hips, so feet a hip turn lifts off the mark are not followed.
        return foot.lerp(hips, max(0., fraction) / .5)

    def check_subject(self, focus, actors, job, moment):
        name = focus['id']
        check = self.check
        label = name + (' '+focus['hand']+' hand' if focus.get('hand') else '') + (' '+focus['region'] if focus.get('region') else '')
        guide = ' guide='+str(focus['guideFrame']) if focus.get('guideFrame') else ''
        subject = moment+' subject '+label
        scene = bpy.context.scene
        camera = scene.camera.matrix_world.to_quaternion()
        right, up = camera @ Vector((1,0,0)), camera @ Vector((0,1,0))
        actor_metrics = None
        if focus.get('region'):
            height = next(a['height'] for a in job['blocking']['actors'] if a['id']==name)
            actor_metrics = self._actor_pose_metrics(name, actors, height)
            region = focus['region']
            if region in ('head', 'face', 'eyes', 'mouth'):
                level = {'head':0, 'face':-.015, 'eyes':.015, 'mouth':-.048}[region]
                depth = 0 if region=='head' else -.067
                head_frame = Matrix.LocRotScale(actor_metrics['headRef'], actor_metrics['headQuat'], None)
                marks = [head_frame @ (height*Vector((x, depth, level+z)))
                         for x in (-.031, 0, .031) for z in (-.01, .01)]
                facing = actor_metrics['headQuat'] @ Vector((0,-1,0))
                to_camera = (scene.camera.location - actor_metrics['headRef']).normalized()
                if region!='head' and facing.dot(to_camera)<-.45:
                    marks = []
            else:
                level, width = (.63, .095) if region=='chest' else (.045, .105)
                base = self._posed_point(actor_metrics, height, level, full_body=(region != 'chest'))
                fwd = actor_metrics['headQuat'] @ Vector((0, -.05 * height, 0))
                marks = [base + Vector((0, 0, height * z)) + fwd + (x * height) * right
                         for x in (-width, width) for z in (-.02,.02)]
        elif focus.get('hand'):
            rig, bones = self.rigs[name]
            sides = ('left', 'right') if focus['hand']=='either' else (focus['hand'],)
            marks = []
            for side in sides:
                bone = rig.pose.bones[bones[side]]
                if bone.parent:
                    marks.append(rig.matrix_world @ bone.parent.head.lerp(bone.head, .88))
                for fraction in (0, .4, .8):
                    marks.append(rig.matrix_world @ bone.head.lerp(bone.tail, fraction))
        elif focus.get('detail'):
            detail = focus['detail']
            marks = [Vector(detail['point']) + detail['span'] * (x*right + y*up)
                     for x in (-.15, 0, .15) for y in (-.15, 0, .15)]
        elif name in actors:
            height = next(a['height'] for a in job['blocking']['actors'] if a['id']==name)
            actor_metrics = self._actor_pose_metrics(name, actors, height)
            low, high = focus.get('bodySpan', [0,1])
            low, high = max(.05,low), min(.98,high)
            foot = actor_metrics['foot']
            if focus.get('fullBody'):
                for fraction in (.025,.98):
                    point = self._posed_point(actor_metrics, height, fraction, full_body=True)
                    screen = world_to_camera_view(scene, scene.camera, point)
                    extent = max(abs(screen.x-.5), abs(screen.y-.5))
                    check.bound(subject+' full body', high=.51/max(1e-12, extent) if screen.z > 0 else 0.)
                    if screen.z <= 0 or not (-.01 <= screen.x <= 1.01 and -.01 <= screen.y <= 1.01):
                        check.fail('full_body', f'full shot crops {name} at the {moment} (fraction={fraction}, screen=[{screen.x:.8g},{screen.y:.8g}], depth={screen.z:.8g}, expected=-.01..1.01, lensMm={scene.camera.data.lens:.6g}).'+guide, extent)
            marks = [self._posed_point(actor_metrics, height, level, full_body=bool(focus.get('fullBody'))) + x*height*right
                     for level in (low+t*(high-low) for t in (.18,.5,.82)) for x in (-.04,0,.04)]
            if name in self.rigs and self._leans(actor_metrics, height):
                # A leaning body can leave the size's band and still be in the picture, so any limb in view counts.
                rig = self.rigs[name][0]
                marks += [rig.matrix_world @ bone.head.lerp(bone.tail, .5) for bone in rig.pose.bones if bone.bone.use_deform]
            if 'bodySpan' not in focus and name in self.rigs:
                rig, bones = self.rigs[name]
                for side in ('left','right'):
                    wrist = rig.matrix_world @ rig.pose.bones[bones[side]].matrix
                    marks.append(wrist.translation)
        else:
            root = self.props[name][0] if name in self.props else bpy.data.objects.get(name)
            meshes = [obj for obj in [root, *root.children_recursive] if obj.type=='MESH' and not obj.hide_render] if root else []
            marks = []
            for obj in meshes:
                corners = [Vector(corner) for corner in obj.bound_box]
                center = sum(corners, Vector()) / 8
                marks.extend(obj.matrix_world @ center.lerp(corner,.65) for corner in corners)
                marks.append(obj.matrix_world @ center)
        crop = focus.get('crop')
        if crop:
            def project(point):
                return world_to_camera_view(scene, scene.camera, point)
            p_fit = getattr(self, 'portrait_fit', None)
            p_scale = float(p_fit['scale']) if p_fit and p_fit.get('scale', 1.0) < 1.0 else 1.0
            if name in actors:
                if actor_metrics is None:
                    height = next(a['height'] for a in job['blocking']['actors'] if a['id']==name)
                    actor_metrics = self._actor_pose_metrics(name, actors, height)
                lo, hi = crop['bodySpan']
                is_full = crop['size'] in ('fs', 'ls', 'ws', 'els')
                z_lo = self._posed_z(actor_metrics, height, lo, full_body=is_full)
                z_hi = self._posed_z(actor_metrics, height, hi, full_body=is_full)
                z_mid = self._posed_z(actor_metrics, height, min(.98, (lo+hi)/2), full_body=is_full)
                center = Vector((actor_metrics['headRef'].x, actor_metrics['headRef'].y, z_mid))
                if self._leans(actor_metrics, height):
                    center = self._posed_point(actor_metrics, height, min(.98, (lo+hi)/2), full_body=is_full)
                span_h = max(.05 * height, abs(z_hi - z_lo))
                span = up * span_h
                apparent = abs(project(center+span/2).y-project(center-span/2).y)
                base_min = .40 if crop['size']=='choker' else .52
                protected = bool(p_fit and any(a['id'] == name for a in p_fit.get('actors', [])))
                minimum = base_min * p_scale if (protected and crop['size'] in ('fs', 'mfs', 'ms', 'mcu')) else base_min
                maximum = 1.85
                fits = minimum <= apparent <= maximum
            else:
                points = [project(p) for p in marks]
                apparent = max((max(v[i] for v in points)-min(v[i] for v in points)
                               for i in (0,1)), default=0) if points else 0
                minimum, maximum = {'els':(.005,.23),'ls':(.02,.45),'ws':(.02,.45),'fs':(.35,1.25),
                    'mfs':(.35,1.65),'ms':(.35,2),'mcu':(.42,2.5),'cu':(.50,4),'choker':(.65,6),'ecu':(.75,100)}[crop['size']]
                fits = minimum <= apparent <= maximum
                center = sum(marks,Vector())/len(marks) if marks else scene.camera.location
            if apparent > 0:
                check.bound(subject+' crop', minimum/apparent, maximum/apparent)
            else:
                check.bound(subject+' crop', high=0.)
            if not fits:
                check.fail('crop', f"{subject} does not match the {crop['size']} crop "
                           f"(apparent={apparent:.8g}, expected={minimum:.8g}..{maximum:.8g}, "
                           f"lensMm={scene.camera.data.lens:.8g}, portraitScale={p_scale:.8g})."+guide,
                           max(minimum-apparent, apparent-maximum))
            if crop.get('position'):
                left, right_bound = {'left':(0,.44),'center':(.30,.70),'right':(.56,1)}[crop['position']]
                cx = project(center).x
                check.position(subject+' '+crop['position'], cx, left, right_bound)
                if not left <= cx <= right_bound:
                    check.fail('position', f"{subject} misses the {crop['position']} of the frame "
                               f"(x={cx:.8g}, expected={left:.2f}..{right_bound:.2f})."+guide,
                               max(left-cx, cx-right_bound))
        rays = [self.sightline(name, point, precise=True) for point in marks]
        # At least one clear sample must survive for each required part. A hand
        # and its prop may meet at a shared grip, but nowhere else.
        contacts = focus.get('contact', [])
        clear = [r for r in rays if r['blockedBy'] is None or
                 (r['blockedBy'] in contacts and r['surfaceGap'] <= .09)]
        half = .2 if focus.get('center') else .5
        usable = [r for r in clear if r['depth'] > 0]
        ceiling = max((half/max(1e-12, *(abs(v-.5) for v in r['xy'])) for r in usable), default=0.)
        check.bound(subject+' visibility', high=ceiling)
        if not any(r['inFrame'] and (not focus.get('center') or all(.3 <= v <= .7 for v in r['xy'])) for r in clear):
            blockers = sorted({r['blockedBy'] for r in rays if r['inFrame'] and r['blockedBy']})
            count = sum(1 for r in rays if r['inFrame'])
            xy = [round(v, 5) for v in rays[0]['xy']] if rays else None
            check.fail('visibility', subject+' is not visible. Check the crop and blocking'
                       + (' in front of '+', '.join(blockers) if blockers else '')
                       + f'. (inFrame={count}/{len(rays)}, sampleXY={xy}, center={bool(focus.get("center"))}, lensMm={scene.camera.data.lens:.6g})'+guide)

    def observe(self, actors, frame, guides):
        scene = bpy.context.scene
        # A pose switch can move the skull well below the standing gaze marker.
        # Measure the active, evaluated rig on the same frame as the camera.
        points = {aid:head.matrix_world.translation for aid, (_,head) in actors.items()}
        graph = bpy.context.evaluated_depsgraph_get()
        for aid, (rig, bones) in self.rigs.items():
            pose = rig.evaluated_get(graph)
            head = pose.pose.bones[bones['head']]
            points[aid] = pose.matrix_world @ head.head.lerp(head.tail, .5)
        subjects = {name:self.sightline(name, point) for name,point in points.items()}
        for pid, (root, grip, _) in self.props.items():
            meshes = [obj for obj in [root, *root.children_recursive] if obj.type == 'MESH']
            visible = any(not mesh.hide_render for mesh in meshes)
            point = self.sightline(pid, root.matrix_world @ grip)
            point['visible'] = visible
            if not visible:
                point['inFrame'] = False
                point['blockedBy'] = None
                point['surfaceGap'] = None
            subjects[pid] = point
        for aid, (root, _) in actors.items():
            # Use the body transform. A gaze target can turn the head independently.
            facing = root.matrix_world.to_quaternion() @ Vector((0,-1,0))
            toward = scene.camera.matrix_world.translation - points[aid]
            if toward.length and toward.xy.length > .25 * toward.length:
                subjects[aid]['turn'] = round(math.degrees(facing.xy.angle(toward.xy)))
                # Perspective matters off axis. Project a point just ahead of
                # the actor instead of treating camera right as a world axis.
                here = world_to_camera_view(scene, scene.camera, points[aid])
                ahead = world_to_camera_view(scene, scene.camera, points[aid] + facing * .05)
                if ahead.z > 0 and abs(ahead.x - here.x) > 1e-6:
                    subjects[aid]['right'] = ahead.x > here.x
        landmarks = {}
        for name in self.landmarks:
            mesh = bpy.data.objects.get(name)
            if mesh and mesh.type == 'MESH' and not mesh.hide_render:
                landmarks[name] = self.sightline(name, mesh.matrix_world.translation)
        reach = {}
        for target, _, aid, side in self.hands:
            rig, bones = self.rigs[aid]
            wrist = (rig.matrix_world @ rig.pose.bones[bones[side]].matrix).translation
            reach[aid + '.' + side] = round((wrist-target.location).length, 4)
        cam = scene.camera
        camera = {'position':list(cam.matrix_world.translation),
                  'rotationQuaternion':list(cam.matrix_world.to_quaternion()), 'lensMm':cam.data.lens}
        self.samples.append({'frame':frame,'camera':camera,'subjects':subjects,'wristErrorMetres':reach,
                             'landmarks':landmarks, 'guides':guides})

    def fit_portrait(self, actors, policy, trial=None):
        """Measure the animated meshes before rendering any still or clip."""
        scene = bpy.context.scene
        render = scene.render
        cam = scene.camera
        meshes = {a['id']: [o for o in actors[a['id']][0].children_recursive if o.type == 'MESH']
                  for a in policy['actors']}
        margin = policy['margin']
        left_limit = 1 - 2 * policy.get('leftMargin', margin)
        right_limit = 1 - 2 * policy.get('rightMargin', margin)
        top_limit = 1 - 2 * policy.get('topMargin', margin)
        bottom_limit = 1 - 2 * policy.get('bottomMargin', margin)
        limit = 1 - 2 * margin
        scale, lenses, worst = math.inf, [], None
        for frame in range(1, scene.frame_end + 1):
            scene.frame_set(frame)
            if trial and not trial(frame):
                return 0.
            graph = bpy.context.evaluated_depsgraph_get()
            c = cam.evaluated_get(graph)
            lenses.append(c.data.lens)
            matrix = c.calc_matrix_camera(graph, x=render.resolution_x, y=render.resolution_y,
                                          scale_x=render.pixel_aspect_x, scale_y=render.pixel_aspect_y)
            projection = matrix @ c.matrix_world.inverted()
            for actor in policy['actors']:
                aid = actor['id']
                peak, clipped = 0., False
                for obj in meshes[aid]:
                    if obj.hide_render:
                        continue
                    model = obj.evaluated_get(graph)
                    vertices = model.data.vertices
                    if not vertices:
                        continue
                    xyz = np.empty(len(vertices)*3, dtype=np.float32)
                    vertices.foreach_get('co', xyz)
                    transform = np.array(projection @ model.matrix_world)
                    points = xyz.reshape(-1, 3) @ transform[:, :3].T + transform[:, 3]
                    depth = points[:, 3:]
                    if not np.isfinite(points).all() or depth.min() <= c.data.clip_start or depth.max() >= c.data.clip_end:
                        self.check.invalid_geometry = clipped = True
                        self.check.fail('clip', f'{aid} crosses a clipping plane at frame {frame}. '
                                        f'Depth={depth.min():.6g}..{depth.max():.6g}, expected inside {c.data.clip_start:.6g}..{c.data.clip_end:.6g}.',
                                        max(0., float(c.data.clip_start-depth.min()), float(depth.max()-c.data.clip_end)), aid)
                        continue
                    # Keep vertical crops for waist and chest shots, and respect asymmetric edge-pinned margins.
                    ndc = points[:, :2] / depth
                    x_min, x_max = float(ndc[:, 0].min()), float(ndc[:, 0].max())
                    ratios = []
                    if left_limit < 1.0 and x_min < 0:
                        ratios.append(abs(x_min) / left_limit)
                    if right_limit < 1.0 and x_max > 0:
                        ratios.append(abs(x_max) / right_limit)
                    if actor['fullBody']:
                        y_min, y_max = float(ndc[:, 1].min()), float(ndc[:, 1].max())
                        if bottom_limit < 1.0 and y_min < 0:
                            ratios.append(abs(y_min) / bottom_limit)
                        if top_limit < 1.0 and y_max > 0:
                            ratios.append(abs(y_max) / top_limit)
                    peak = max(peak, max(ratios) * limit if ratios else 0.)
                if clipped:
                    continue
                if not peak and left_limit < 1.0 and right_limit < 1.0:
                    self.check.invalid_geometry = True
                    self.check.fail('mesh', f'missing projected mesh for {aid} at frame {frame}.', group=aid)
                    continue
                if peak > 0 and scale * peak > limit:
                    scale = limit / peak
                    worst = {'actor': aid, 'frame': frame, 'extent': peak}
        if self.check.invalid_geometry:
            return 0.
        if trial:
            return scale
        self.portrait_limit = scale
        if scale >= 1:
            scale, worst = 1., None
        if scale < .67 or min(lenses)*scale < 10:
            self.check.fail('portrait', f"{worst['actor']} needs too much widening at frame {worst['frame']}. "
                            f"Recenter the camera or move back. (requiredScale={scale:.8g}, minScale=0.67, "
                            f"minLensMm={min(lenses)*scale:.8g}, floor=10, extent={worst['extent']:.8g}, limit={limit:.2f})")
            return
        # Every frame has a lens key. Changing just the active lens would be
        # undone by the next frame_set. One factor preserves the zoom ratio.
        if scale < 1:
            for frame, lens in enumerate(lenses, 1):
                cam.data.lens = lens * scale
                cam.data.keyframe_insert(data_path='lens', frame=frame)
        self.portrait_fit = {**policy, 'scale': scale, 'limitingSample': worst, 'frames': len(lenses)}

    def report(self, out):
        with open(os.path.join(out,'staging.json'),'w',encoding='utf-8') as stream:
            report = {'contacts':self.contacts, 'samples':self.samples}
            if hasattr(self, 'portrait_fit'):
                report['portraitFit'] = self.portrait_fit
            json.dump(report, stream)
