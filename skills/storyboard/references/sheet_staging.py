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


class SheetStage:
    def __init__(self, job, actors):
        self.plan = job.get('staging') or {}
        self.rigs = {}
        self.hands = []
        self.props = {}
        self.contacts = []
        self.samples = []
        self.landmarks = job.get('landmarks', [])
        self.previous_keys = {}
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
                variants[version] = (rig, model['bones'], [o for o in objects if o.type == 'MESH'])
            if len(variants) > 1:
                self.poses[aid] = (marks, variants)
            self.rigs[aid] = variants[actor['version']][:2]
            for hand in actor.get('hands', []):
                target = bpy.data.objects.new(aid + '-' + hand['side'] + '-wrist-target', None)
                bpy.context.scene.collection.objects.link(target)
                for rig, bones, _ in variants.values():
                    wrist = rig.pose.bones[bones[hand['side']]]
                    ik = wrist.parent.constraints.new('IK')
                    ik.target, ik.chain_count, ik.use_stretch = target, 2, False
                self.hands.append((target, hand['keys'], aid, hand['side']))
        for prop in self.plan.get('props', []):
            model = models[('prop', prop['id'], prop['version'])]
            root = load_model(model)
            root.name = 'sheet-prop-' + prop['id']
            self.props[prop['id']] = (root, Vector(model['recipe']['grip']), prop['keys'])

    def select_pose(self, t, frame=None):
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
        self.select_pose(t, frame)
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

    def sightline(self, name, point):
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
        return {'blockedBy':blocker, 'surfaceGap':surface_gap, 'xy':[round(screen.x,3), round(screen.y,3)],
                'depth':round(screen.z, 3),
                'inFrame':screen.z > 0 and 0 <= screen.x <= 1 and 0 <= screen.y <= 1}

    def check_subject(self, focus, actors, job, moment):
        name = focus['id']
        camera = bpy.context.scene.camera.matrix_world.to_quaternion()
        right, up = camera @ Vector((1,0,0)), camera @ Vector((0,1,0))
        if focus.get('region'):
            root, head = actors[name]
            height = next(a['height'] for a in job['blocking']['actors'] if a['id']==name)
            region = focus['region']
            if region in ('head', 'face', 'eyes', 'mouth'):
                # The head marker carries both the pupil height and the performed gaze.
                level = {'head':0, 'face':-.015, 'eyes':.015, 'mouth':-.048}[region]
                depth = 0 if region=='head' else -.067
                marks = [head.matrix_world @ (height*Vector((x, depth, level+z)))
                         for x in (-.031, 0, .031) for z in (-.01, .01)]
                facing = head.matrix_world.to_quaternion() @ Vector((0,-1,0))
                to_camera = (bpy.context.scene.camera.location-head.matrix_world.translation).normalized()
                if region!='head' and facing.dot(to_camera)<-.45:
                    marks = []
            else:
                level, width = (.63, .095) if region=='chest' else (.045, .105)
                marks = [root.matrix_world @ (height*Vector((x, -.05, level+z)))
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
            low, high = focus.get('bodySpan', [0,1])
            low, high = max(.05,low), min(.98,high)
            foot = actors[name][0].matrix_world.translation
            if focus.get('fullBody'):
                for fraction in (.025,.98):
                    point = foot + Vector((0,0,height*fraction))
                    screen = world_to_camera_view(bpy.context.scene, bpy.context.scene.camera, point)
                    if screen.z <= 0 or not (-.01 <= screen.x <= 1.01 and -.01 <= screen.y <= 1.01):
                        raise ValueError('blender_camera_direction: full shot crops '+name+' at the '+moment+'.')
            marks = [foot + Vector((0,0,height*(low+t*(high-low)))) + x*height*right
                     for t in (.18,.5,.82) for x in (-.04,0,.04)]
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
            scene = bpy.context.scene
            def project(point):
                return world_to_camera_view(scene, scene.camera, point)
            if name in actors:
                lo, hi = crop['bodySpan']
                center = foot + Vector((0,0,height*min(.98,(lo+hi)/2)))
                span = up * (height*(hi-lo))
                apparent = abs(project(center+span/2).y-project(center-span/2).y)
                fits = (.40 if crop['size']=='choker' else .52) <= apparent <= 1.85
            else:
                points = [project(p) for p in marks]
                apparent = max((max(v[i] for v in points)-min(v[i] for v in points)
                               for i in (0,1)), default=0) if points else 0
                minimum, maximum = {'els':(.005,.23),'ls':(.02,.45),'ws':(.02,.45),'fs':(.35,1.25),
                    'mfs':(.35,1.65),'ms':(.35,2),'mcu':(.42,2.5),'cu':(.50,4),'choker':(.65,6),'ecu':(.75,100)}[crop['size']]
                fits = minimum <= apparent <= maximum
                center = sum(marks,Vector())/len(marks) if marks else scene.camera.location
            if not fits:
                raise ValueError('blender_camera_direction: '+moment+' subject '+name+' does not match the '+crop['size']+' crop.')
            if crop.get('position'):
                left, right = {'left':(0,.44),'center':(.30,.70),'right':(.56,1)}[crop['position']]
                if not left <= project(center).x <= right:
                    raise ValueError('blender_camera_direction: '+moment+' subject '+name+' misses the '+crop['position']+' of the frame.')
        rays = [self.sightline(name, point) for point in marks]
        # Two wrists and the held prop can cover each other at the shared grip.
        contacts = focus.get('contact', [])
        if focus.get('center'):
            rays = [ray for ray in rays if all(.3 <= v <= .7 for v in ray['xy'])]
        if not any(ray['inFrame'] and (ray['blockedBy'] is None or
                   (ray['blockedBy'] in contacts and ray['surfaceGap'] <= .09)) for ray in rays):
            blockers = sorted({r['blockedBy'] for r in rays if r['inFrame'] and r['blockedBy']})
            label = name + (' '+focus['hand']+' hand' if focus.get('hand') else '') + (' '+focus['region'] if focus.get('region') else '')
            raise ValueError('blender_camera_direction: '+moment+' subject '+label+' is not visible. Check the crop and blocking'
                             + (' in front of '+', '.join(blockers) if blockers else '')+'.')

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
        points.update({pid:root.matrix_world @ grip for pid,(root,grip,_) in self.props.items()})
        subjects = {name:self.sightline(name, point) for name,point in points.items()}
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

    def fit_portrait(self, actors, policy):
        """Measure the animated meshes before rendering any still or clip."""
        scene = bpy.context.scene
        render = scene.render
        cam = scene.camera
        meshes = {a['id']: [o for o in actors[a['id']][0].children_recursive if o.type == 'MESH']
                  for a in policy['actors']}
        limit = 1 - 2 * policy['margin']
        scale, lenses, worst = 1., [], None
        for frame in range(1, scene.frame_end + 1):
            scene.frame_set(frame)
            graph = bpy.context.evaluated_depsgraph_get()
            c = cam.evaluated_get(graph)
            lenses.append(c.data.lens)
            matrix = c.calc_matrix_camera(graph, x=render.resolution_x, y=render.resolution_y,
                                          scale_x=render.pixel_aspect_x, scale_y=render.pixel_aspect_y)
            projection = matrix @ c.matrix_world.inverted()
            for actor in policy['actors']:
                aid = actor['id']
                peak = 0.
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
                        raise ValueError(f'blender_camera_direction: {aid} crosses a clipping plane at frame {frame}. Move the camera or restage the actor.')
                    # Keep vertical crops for waist and chest shots. A wider
                    # lens can reveal more of the body, so include its full width.
                    extent = np.abs(points[:, :2 if actor['fullBody'] else 1] / depth)
                    peak = max(peak, float(extent.max()))
                if not peak:
                    raise ValueError(f'blender_camera_direction: missing projected mesh for {aid} at frame {frame}.')
                if scale * peak > limit:
                    scale = limit / peak
                    worst = {'actor': aid, 'frame': frame, 'extent': peak}
        if scale < .67 or min(lenses)*scale < 10:
            raise ValueError(f"blender_camera_direction: {worst['actor']} needs too much widening at frame {worst['frame']}. Recenter the camera, move back or mark a deliberate sideCropReason.")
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
