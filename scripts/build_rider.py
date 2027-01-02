"""Bake a complete rider, wooden paddle, and SUP board for the play scene.

The Mint surfer scan cannot be cut free of its carried board without a hole
in the back or a missing forearm, so the rider is a complete CC0 athlete mesh
posed into a wetsuit paddle stance and a standing ride stance.
"""

from __future__ import annotations

import math
import os

import bpy
from mathutils import Matrix, Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
OUT_RIDER = os.path.join(ROOT, "public", "models", "creature.glb")
OUT_BOARD = os.path.join(ROOT, "public", "models", "board.glb")
SRC_RIDER = os.path.join(ROOT, "scripts", "assets", "athlete.glb")
SRC_PADDLE = os.path.join(ROOT, "scripts", "assets", "mint-paddle.glb")
SRC_BOARD = os.path.join(ROOT, "scripts", "assets", "mint-sup.glb")
PREVIEW = "/tmp/rider-src/complete-final"


def reset() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)


def apply_transforms(obj) -> None:
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)


def import_mesh(path: str, name: str):
    before = set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    meshes = [o for o in bpy.context.scene.objects if o not in before and o.type == "MESH"]
    obj = meshes[0]
    obj.name = name
    apply_transforms(obj)
    return obj


def centroid(obj, pred):
    pts = [v.co.copy() for v in obj.data.vertices if pred(v.co)]
    if not pts:
        return None
    return Vector(
        (
            sum(p.x for p in pts) / len(pts),
            sum(p.y for p in pts) / len(pts),
            sum(p.z for p in pts) / len(pts),
        )
    )


def principled(name, color, roughness, metallic=0.02):
    mat = bpy.data.materials.get(name)
    if mat is None:
        mat = bpy.data.materials.new(name)
        mat.use_nodes = True
        bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        bsdf.inputs["Base Color"].default_value = (*color, 1.0)
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
    return mat


def sample_setup(obj):
    mat = obj.active_material
    img = next(
        n.image
        for n in mat.node_tree.nodes
        if n.type == "TEX_IMAGE" and n.image and "diffuse" in n.image.name.lower()
    )
    img.pixels[0]
    pixels = list(img.pixels)
    w, h = img.size

    def sample(u, v):
        x = min(w - 1, max(0, int((u % 1.0) * w)))
        y = min(h - 1, max(0, int((v % 1.0) * h)))
        i = (y * w + x) * 4
        return pixels[i], pixels[i + 1], pixels[i + 2]

    return sample


def dress_wetsuit(obj) -> None:
    sample = sample_setup(obj)
    suit = principled("Suit", (0.035, 0.055, 0.07), 0.46, 0.04)
    skin = principled("Skin", (0.72, 0.52, 0.40), 0.48)
    hair = principled("Hair", (0.08, 0.05, 0.04), 0.78)
    boot = principled("Boot", (0.04, 0.045, 0.05), 0.58)
    obj.data.materials.clear()
    for mat in (suit, skin, hair, boot):
        obj.data.materials.append(mat)
    uv_layer = obj.data.uv_layers.active
    zs = [v.co.z for v in obj.data.vertices]
    zmin, zmax = min(zs), max(zs)
    height = max(zmax - zmin, 0.01)
    for poly in obj.data.polygons:
        if uv_layer:
            cs = [sample(*uv_layer.data[i].uv) for i in poly.loop_indices]
        else:
            cs = [(0.2, 0.2, 0.2)]
        n = max(len(cs), 1)
        r = sum(c[0] for c in cs) / n
        g = sum(c[1] for c in cs) / n
        b = sum(c[2] for c in cs) / n
        lum = (r + g + b) / 3
        sat = max(r, g, b) - min(r, g, b)
        center = poly.center
        rel = (center.z - zmin) / height
        skinish = r > 0.38 and g > 0.24 and b > 0.16 and r > g and sat > 0.08
        hairish = rel > 0.88 and lum < 0.22 and sat < 0.18
        shoe = rel < 0.08
        if hairish:
            poly.material_index = 2
        elif skinish and rel > 0.78:
            poly.material_index = 1
        elif skinish and rel > 0.42 and abs(center.x) > 0.18:
            poly.material_index = 1
        elif shoe:
            poly.material_index = 3
        else:
            poly.material_index = 0
    print("dressed suit faces", sum(1 for p in obj.data.polygons if p.material_index == 0))


def normalize_rider(obj) -> None:
    min_z = min(v.co.z for v in obj.data.vertices)
    obj.location.z -= min_z
    apply_transforms(obj)
    height = max(v.co.z for v in obj.data.vertices)
    obj.scale = (1.74 / max(height, 0.01),) * 3
    apply_transforms(obj)
    feet = [v.co for v in obj.data.vertices if v.co.z < 0.08]
    cx = sum(v.x for v in feet) / max(len(feet), 1)
    cy = sum(v.y for v in feet) / max(len(feet), 1)
    obj.location.x -= cx
    obj.location.y -= cy
    apply_transforms(obj)
    zmax = max(v.co.z for v in obj.data.vertices)
    face = [v.co for v in obj.data.vertices if v.co.z > zmax - 0.18 and abs(v.co.x) < 0.07]
    if face:
        nose = min(face, key=lambda c: abs(c.x) + abs(c.z - (zmax - 0.10)))
        print("nose", tuple(round(v, 3) for v in nose))
        if nose.y > 0.0:
            for v in obj.data.vertices:
                v.co.x *= -1.0
                v.co.y *= -1.0
            obj.data.update()
            bpy.ops.object.select_all(action="DESELECT")
            obj.select_set(True)
            bpy.context.view_layer.objects.active = obj
            bpy.ops.object.mode_set(mode="EDIT")
            bpy.ops.mesh.select_all(action="SELECT")
            bpy.ops.mesh.flip_normals()
            bpy.ops.object.mode_set(mode="OBJECT")
            print("flipped to face -Y")
    print("rider", tuple(round(v, 3) for v in obj.dimensions))


def landmarks(obj):
    h = max(v.co.z for v in obj.data.vertices)
    chest_z = 0.74 * h
    torso = [v.co for v in obj.data.vertices if abs(v.co.z - chest_z) < 0.04 and abs(v.co.x) < 0.22]
    half = max((abs(c.x) for c in torso), default=0.16)
    marks = {
        "hips": centroid(obj, lambda c: abs(c.x) < 0.07 and 0.50 * h < c.z < 0.56 * h) or Vector((0, 0, 0.53 * h)),
        "chest": centroid(obj, lambda c: abs(c.x) < 0.07 and 0.70 * h < c.z < 0.78 * h) or Vector((0, 0, 0.74 * h)),
        "neck": centroid(obj, lambda c: abs(c.x) < 0.05 and 0.84 * h < c.z < 0.89 * h) or Vector((0, 0, 0.86 * h)),
        "head": centroid(obj, lambda c: abs(c.x) < 0.07 and c.z > 0.91 * h) or Vector((0, 0, 0.95 * h)),
    }
    for sign, side in ((1.0, "L"), (-1.0, "R")):
        arm = [v.co for v in obj.data.vertices if v.co.x * sign > half * 0.85 and 0.62 * h < v.co.z < 0.86 * h]
        if not arm:
            arm = [v.co for v in obj.data.vertices if v.co.x * sign > 0.14]
        xs = sorted(c.x * sign for c in arm)
        shoulder_x = (half + 0.02) * sign
        elbow_x = ((xs[len(xs) // 2] if xs else 0.32)) * sign
        wrist_x = ((xs[int(len(xs) * 0.88)] if xs else 0.38)) * sign
        hand_x = ((xs[-1] if xs else 0.42) - 0.02) * sign

        def band(x0, x1, z0, z1, s=sign):
            return centroid(obj, lambda c: x0 * s < c.x * s < x1 * s and z0 < c.z < z1)

        marks[f"shoulder{side}"] = band(half * 0.7, half + 0.10, 0.76 * h, 0.86 * h) or Vector((shoulder_x, -0.02, 0.81 * h))
        marks[f"elbow{side}"] = band(abs(elbow_x) - 0.06, abs(elbow_x) + 0.06, 0.58 * h, 0.72 * h) or Vector((elbow_x, -0.02, 0.64 * h))
        marks[f"wrist{side}"] = band(abs(wrist_x) - 0.05, abs(wrist_x) + 0.05, 0.46 * h, 0.60 * h) or Vector((wrist_x, -0.02, 0.52 * h))
        marks[f"hand{side}"] = band(abs(hand_x) - 0.06, abs(hand_x) + 0.08, 0.40 * h, 0.54 * h) or Vector((hand_x, -0.02, 0.48 * h))
        marks[f"hip{side}"] = centroid(obj, lambda c, s=sign: 0.03 < c.x * s < 0.12 and 0.50 * h < c.z < 0.56 * h) or Vector((0.08 * sign, 0, 0.53 * h))
        marks[f"knee{side}"] = centroid(obj, lambda c, s=sign: c.x * s > 0.02 and 0.27 * h < c.z < 0.33 * h) or Vector((0.09 * sign, 0, 0.30 * h))
        marks[f"ankle{side}"] = centroid(obj, lambda c, s=sign: c.x * s > 0.02 and 0.05 * h < c.z < 0.10 * h) or Vector((0.09 * sign, 0, 0.07 * h))
        marks[f"toe{side}"] = centroid(obj, lambda c, s=sign: c.x * s > 0.02 and c.z < 0.04 * h and c.y < 0.0) or Vector((0.09 * sign, -0.10, 0.02))
    for key, val in marks.items():
        print("mark", key, tuple(round(v, 3) for v in val))
    return marks


def add_bone(arm, name, head, tail, parent=None, roll_axis=None):
    bone = arm.edit_bones.new(name)
    bone.head = head
    bone.tail = tail if (tail - head).length > 0.03 else head + Vector((0, 0, 0.05))
    if parent:
        bone.parent = arm.edit_bones[parent]
        bone.use_connect = False
    if roll_axis is not None:
        bone.align_roll(roll_axis)
    return bone


def build_rig(marks):
    arm_data = bpy.data.armatures.new("Rig")
    arm = bpy.data.objects.new("Rig", arm_data)
    bpy.context.scene.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    hips = marks["hips"]
    add_bone(arm_data, "Hips", hips, hips + Vector((0, 0, 0.10)), roll_axis=Vector((0, -1, 0)))
    add_bone(arm_data, "Spine", marks["hips"] + Vector((0, 0, 0.08)), marks["chest"], "Hips", Vector((0, -1, 0)))
    add_bone(arm_data, "Chest", marks["chest"], marks["neck"], "Spine", Vector((0, -1, 0)))
    add_bone(arm_data, "Neck", marks["neck"], marks["head"], "Chest", Vector((0, -1, 0)))
    add_bone(arm_data, "Head", marks["head"], marks["head"] + Vector((0, 0, 0.12)), "Neck", Vector((0, -1, 0)))
    for side in ("L", "R"):
        add_bone(arm_data, f"UpperArm{side}", marks[f"shoulder{side}"], marks[f"elbow{side}"], "Chest", Vector((0, 0, 1)))
        add_bone(arm_data, f"Forearm{side}", marks[f"elbow{side}"], marks[f"wrist{side}"], f"UpperArm{side}", Vector((0, 0, 1)))
        add_bone(arm_data, f"Hand{side}", marks[f"wrist{side}"], marks[f"hand{side}"], f"Forearm{side}", Vector((0, 0, 1)))
        add_bone(arm_data, f"Thigh{side}", marks[f"hip{side}"], marks[f"knee{side}"], "Hips", Vector((0, -1, 0)))
        add_bone(arm_data, f"Shin{side}", marks[f"knee{side}"], marks[f"ankle{side}"], f"Thigh{side}", Vector((0, -1, 0)))
        add_bone(arm_data, f"Foot{side}", marks[f"ankle{side}"], marks[f"toe{side}"], f"Shin{side}", Vector((0, 0, 1)))
    bpy.ops.object.mode_set(mode="OBJECT")
    return arm


def bind(mesh, arm) -> None:
    bpy.ops.object.select_all(action="DESELECT")
    mesh.select_set(True)
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")
    print("groups", [g.name for g in mesh.vertex_groups])


def empty(name, loc):
    obj = bpy.data.objects.new(name, None)
    obj.empty_display_size = 0.05
    obj.location = loc
    bpy.context.scene.collection.objects.link(obj)
    return obj


def add_ik(arm, bone, target, chain, pole=None):
    pb = arm.pose.bones[bone]
    ik = pb.constraints.new("IK")
    ik.target = target
    ik.chain_count = chain
    ik.use_stretch = False
    if pole is not None:
        ik.pole_target = pole
        ik.pole_angle = 0
    return ik


def boundary_count(obj) -> int:
    import bmesh

    bm = bmesh.new()
    bm.from_mesh(obj.data)
    n = sum(1 for e in bm.edges if e.is_boundary)
    bm.free()
    return n


def apply_pose_mesh(mesh, arm, name):
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    eval_mesh = mesh.evaluated_get(deps)
    baked = bpy.data.meshes.new_from_object(eval_mesh)
    obj = bpy.data.objects.new(name, baked)
    bpy.context.scene.collection.objects.link(obj)
    obj.matrix_world = mesh.matrix_world.copy()
    print(name, "boundary", boundary_count(obj), "verts", len(baked.vertices))
    return obj


def world_bounds(obj):
    pts = [obj.matrix_world @ v.co for v in obj.data.vertices]
    xs = [p.x for p in pts]
    ys = [p.y for p in pts]
    zs = [p.z for p in pts]
    return min(xs), max(xs), min(ys), max(ys), min(zs), max(zs)


def place_paddle(paddle, top_hand: Vector, low_hand: Vector) -> None:
    apply_transforms(paddle)
    min_z = min(v.co.z for v in paddle.data.vertices)
    max_z = max(v.co.z for v in paddle.data.vertices)
    height = max(max_z - min_z, 0.01)
    scale = 1.92 / height
    paddle.scale = (scale, scale, scale)
    apply_transforms(paddle)
    # Scan blade is the wide end at local -Z; the T-grip is at local +Z.
    up = top_hand - low_hand
    if up.length < 0.08:
        top_hand = Vector((0.02, -0.52, 1.29))
        low_hand = Vector((0.02, -0.44, 1.06))
        up = top_hand - low_hand
    z_axis = up.normalized()
    ref = Vector((0.0, 0.0, 1.0))
    if abs(z_axis.dot(ref)) > 0.92:
        ref = Vector((1.0, 0.0, 0.0))
    x_axis = z_axis.cross(ref)
    if x_axis.length < 1e-4:
        x_axis = Vector((1.0, 0.0, 0.0))
    x_axis.normalize()
    y_axis = z_axis.cross(x_axis).normalized()
    rot = Matrix((x_axis, y_axis, z_axis)).transposed().to_4x4()
    paddle.matrix_world = rot
    apply_transforms(paddle)
    grip = max(v.co.z for v in paddle.data.vertices)
    paddle.location = top_hand - z_axis * (grip - 0.06)
    apply_transforms(paddle)
    print("paddle hands", tuple(round(v, 3) for v in top_hand), tuple(round(v, 3) for v in low_hand))
    print("paddle bounds", tuple(round(v, 3) for v in world_bounds(paddle)))


def pca_axes(obj):
    pts = [v.co.copy() for v in obj.data.vertices]
    cx = sum(p.x for p in pts) / len(pts)
    cy = sum(p.y for p in pts) / len(pts)
    cz = sum(p.z for p in pts) / len(pts)
    center = Vector((cx, cy, cz))
    cov = Matrix(((0, 0, 0), (0, 0, 0), (0, 0, 0)))
    for p in pts:
        d = p - center
        for i in range(3):
            for j in range(3):
                cov[i][j] += d[i] * d[j]

    def principal(mat, skip=()):
        v = Vector((0.4, 0.7, 0.2))
        for _ in range(28):
            v = mat @ v
            for s in skip:
                v = v - s * v.dot(s)
            if v.length < 1e-8:
                v = Vector((0.2, 0.1, 0.9))
            v.normalize()
        return v

    long_axis = principal(cov)
    mid_axis = principal(cov, (long_axis,))
    thin_axis = long_axis.cross(mid_axis).normalized()
    return center, long_axis, mid_axis, thin_axis


def align_board(obj) -> None:
    apply_transforms(obj)
    center, long_axis, mid_axis, thin_axis = pca_axes(obj)
    up_score = 0.0
    down_score = 0.0
    for v in obj.data.vertices:
        d = (v.co - center).dot(thin_axis)
        if d > 0:
            up_score += d
        else:
            down_score -= d
    if down_score > up_score:
        thin_axis = -thin_axis
    pos = []
    neg = []
    for v in obj.data.vertices:
        t = (v.co - center).dot(long_axis)
        w = abs((v.co - center).dot(mid_axis))
        (pos if t > 0 else neg).append(w)
    pos_w = sum(sorted(pos)[-max(1, len(pos) // 8) :]) / max(1, len(pos) // 8)
    neg_w = sum(sorted(neg)[-max(1, len(neg) // 8) :]) / max(1, len(neg) // 8)
    if pos_w > neg_w:
        long_axis = -long_axis
    z_axis = thin_axis.normalized()
    y_axis = (-long_axis).normalized()
    x_axis = y_axis.cross(z_axis).normalized()
    y_axis = z_axis.cross(x_axis).normalized()
    for v in obj.data.vertices:
        d = v.co - center
        v.co = Vector((d.dot(x_axis), d.dot(y_axis), d.dot(z_axis)))
    obj.data.update()
    min_z = min(v.co.z for v in obj.data.vertices)
    for v in obj.data.vertices:
        v.co.z -= min_z
    obj.data.update()
    length = max(v.co.y for v in obj.data.vertices) - min(v.co.y for v in obj.data.vertices)
    scale = 3.12 / max(length, 0.01)
    for v in obj.data.vertices:
        v.co *= scale
    obj.data.update()
    cx = sum(v.co.x for v in obj.data.vertices) / len(obj.data.vertices)
    cy = sum(v.co.y for v in obj.data.vertices) / len(obj.data.vertices)
    for v in obj.data.vertices:
        v.co.x -= cx
        v.co.y -= cy
    obj.data.update()
    print("board", tuple(round(v, 3) for v in obj.dimensions))


def preview(label, show):
    for obj in bpy.context.scene.objects:
        if obj.type == "MESH":
            obj.hide_render = obj not in show
    scene = bpy.context.scene
    cam = bpy.data.objects.get("cam")
    if cam is None:
        cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
        scene.collection.objects.link(cam)
        scene.camera = cam
        sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
        sun.data.energy = 3.8
        scene.collection.objects.link(sun)
        sun.rotation_euler = (math.radians(48), 0, math.radians(30))
        scene.render.engine = "BLENDER_WORKBENCH"
        scene.display.shading.light = "STUDIO"
        scene.display.shading.color_type = "MATERIAL"
        scene.render.resolution_x = 720
        scene.render.resolution_y = 900
        world = bpy.data.worlds.new("w")
        scene.world = world
        world.color = (0.18, 0.22, 0.24)
    views = (
        ("34", (2.6, -3.4, 1.28), (math.radians(76), 0, math.radians(36))),
        ("side", (3.6, -0.1, 1.05), (math.radians(86), 0, math.radians(90))),
        ("game", (-2.2, 3.6, 1.48), (math.radians(74), 0, math.radians(210))),
        ("back", (0.15, 3.4, 1.15), (math.radians(84), 0, math.radians(180))),
        ("front", (0.1, -3.4, 1.15), (math.radians(84), 0, 0)),
    )
    for name, loc, rot in views:
        cam.location = loc
        cam.rotation_euler = rot
        scene.render.filepath = f"{PREVIEW}-{label}-{name}.png"
        bpy.ops.render.render(write_still=True)


def export_selected(path, objects) -> None:
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
        obj.hide_viewport = False
        obj.hide_render = False
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_animations=False,
        export_skins=False,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_image_format="AUTO",
    )
    print("exported", path, os.path.getsize(path))


def bake_board() -> None:
    reset()
    board = import_mesh(SRC_BOARD, "Board")
    align_board(board)
    preview("board", [board])
    export_selected(OUT_BOARD, [board])


def build_fk_rig():
    arm_data = bpy.data.armatures.new("Rig")
    arm = bpy.data.objects.new("Rig", arm_data)
    bpy.context.scene.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")

    def bone(name, head, tail, parent=None):
        b = arm_data.edit_bones.new(name)
        b.head = head
        b.tail = tail
        if parent:
            b.parent = arm_data.edit_bones[parent]
        return b

    bone("Hips", (0, 0.02, 0.92), (0, 0.02, 1.04))
    bone("Spine", (0, 0.02, 1.04), (0, 0.02, 1.22), "Hips")
    bone("Chest", (0, 0.02, 1.22), (0, 0.01, 1.38), "Spine")
    bone("Neck", (0, 0.01, 1.38), (0, 0.00, 1.50), "Chest")
    bone("Head", (0, 0.00, 1.50), (0, -0.02, 1.68), "Neck")
    bone("UpperArmL", (0.185, 0.045, 1.385), (0.232, 0.05, 1.10), "Chest")
    bone("ForearmL", (0.232, 0.05, 1.10), (0.285, 0.01, 0.90), "UpperArmL")
    bone("HandL", (0.285, 0.01, 0.90), (0.33, -0.02, 0.84), "ForearmL")
    bone("UpperArmR", (-0.185, 0.045, 1.385), (-0.232, 0.05, 1.10), "Chest")
    bone("ForearmR", (-0.232, 0.05, 1.10), (-0.285, 0.01, 0.90), "UpperArmR")
    bone("HandR", (-0.285, 0.01, 0.90), (-0.33, -0.02, 0.84), "ForearmR")
    bone("ThighL", (0.09, 0.03, 0.92), (0.10, 0.04, 0.50), "Hips")
    bone("ShinL", (0.10, 0.04, 0.50), (0.11, 0.02, 0.08), "ThighL")
    bone("FootL", (0.11, 0.02, 0.08), (0.11, -0.12, 0.03), "ShinL")
    bone("ThighR", (-0.09, 0.03, 0.92), (-0.10, 0.04, 0.50), "Hips")
    bone("ShinR", (-0.10, 0.04, 0.50), (-0.11, 0.02, 0.08), "ThighR")
    bone("FootR", (-0.11, 0.02, 0.08), (-0.11, -0.12, 0.03), "ShinR")
    bpy.ops.object.mode_set(mode="OBJECT")
    return arm


def set_fk_pose(arm, rots, locs=None) -> None:
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="POSE")
    for pb in arm.pose.bones:
        pb.rotation_mode = "XYZ"
        pb.rotation_euler = (0, 0, 0)
        pb.location = (0, 0, 0)
        for constraint in list(pb.constraints):
            pb.constraints.remove(constraint)
    for name, rot in rots.items():
        arm.pose.bones[name].rotation_euler = tuple(math.radians(a) for a in rot)
    if locs:
        for name, loc in locs.items():
            arm.pose.bones[name].location = loc
    bpy.context.view_layer.update()
    bpy.ops.object.mode_set(mode="OBJECT")


def hand_world(arm, name) -> Vector:
    pb = arm.pose.bones[name]
    return (arm.matrix_world @ pb.tail).copy()


PADDLE_POSE = {
    "UpperArmL": (-50, 8, 16),
    "ForearmL": (-32, 0, 12),
    "UpperArmR": (-68, -6, -14),
    "ForearmR": (-48, 0, -4),
    "Spine": (12, 0, -14),
    "Chest": (6, 0, -8),
    "Head": (-8, 0, 8),
    "ThighL": (8, 0, 4),
    "ThighR": (8, 0, -4),
    "ShinL": (-12, 0, 0),
    "ShinR": (-12, 0, 0),
}

RIDE_POSE = {
    "UpperArmL": (-8, 0, -42),
    "ForearmL": (-16, 0, 0),
    "UpperArmR": (-8, 0, 42),
    "ForearmR": (-16, 0, 0),
    "ThighL": (22, 0, 6),
    "ThighR": (22, 0, -6),
    "ShinL": (-34, 0, 0),
    "ShinR": (-34, 0, 0),
    "FootL": (14, 0, 0),
    "FootR": (14, 0, 0),
    "Spine": (14, 0, 0),
    "Chest": (6, 0, 0),
    "Head": (-8, 0, 0),
}


def bake_rider() -> None:
    reset()
    body = import_mesh(SRC_RIDER, "Body")
    normalize_rider(body)
    dress_wetsuit(body)
    print("rest boundary", boundary_count(body))
    arm = build_fk_rig()
    bind(body, arm)
    preview("rest", [body])

    set_fk_pose(arm, PADDLE_POSE)
    paddle_body = apply_pose_mesh(body, arm, "RiderPaddle")
    hand_l = hand_world(arm, "HandL")
    hand_r = hand_world(arm, "HandR")
    top_hand, low_hand = (hand_r, hand_l) if hand_r.z >= hand_l.z else (hand_l, hand_r)
    print("paddle pose hands L", tuple(round(v, 3) for v in hand_l), "R", tuple(round(v, 3) for v in hand_r))
    paddle = import_mesh(SRC_PADDLE, "Paddle")
    place_paddle(paddle, top_hand, low_hand)
    paddle.parent = paddle_body
    preview("paddle", [paddle_body, paddle])

    set_fk_pose(arm, RIDE_POSE, {"Hips": (0, 0.01, -0.10)})
    ride = apply_pose_mesh(body, arm, "RiderRide")
    min_z = min(v.co.z for v in ride.data.vertices)
    if abs(min_z) > 0.002:
        for vert in ride.data.vertices:
            vert.co.z -= min_z
        ride.data.update()
    preview("ride", [ride])

    body.hide_render = True
    body.hide_viewport = True
    arm.hide_render = True
    arm.hide_viewport = True
    export_selected(OUT_RIDER, [paddle_body, ride, paddle])


def main() -> None:
    if os.environ.get("BAKE_BOARD", "1") != "0":
        bake_board()
    bake_rider()


if __name__ == "__main__":
    main()
