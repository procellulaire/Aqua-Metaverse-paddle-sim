"""Author the Breakline creature: alien / shark / reptile mix, skinned, 24 fps clips."""

from __future__ import annotations

import math
import os

import bpy
from mathutils import Euler, Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
OUT = os.path.join(ROOT, "public", "models", "creature.glb")
FPS = 24


def reset() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = FPS
    scene.render.fps_base = 1.0
    scene.frame_start = 1
    scene.unit_settings.system = "METRIC"


def mat(name: str, color: tuple[float, float, float], rough: float = 0.45) -> bpy.types.Material:
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = rough
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.35
    return m


def add_uv_sphere(name: str, loc, scale, segments=16, rings=10) -> bpy.types.Object:
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return obj


def add_cone(name: str, loc, scale, rot=(0, 0, 0), verts=12) -> bpy.types.Object:
    bpy.ops.mesh.primitive_cone_add(vertices=verts, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return obj


def add_cyl(name: str, loc, scale, rot=(0, 0, 0), verts=12) -> bpy.types.Object:
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return obj


def join_meshes(name: str, objects: list[bpy.types.Object]) -> bpy.types.Object:
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    body = bpy.context.active_object
    body.name = name
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.remove_doubles(threshold=0.012)
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    bpy.ops.object.shade_smooth()
    return body


def build_body() -> bpy.types.Object:
    # Bind pose: SUP stand, facing +Y in Blender (exported as -Z? glTF is Y-up, Blender Z-up).
    # We author Y-forward in Blender then rotate the exported scene in Three.js if needed.
    # Three.js GLTFLoader converts to Y-up; Blender +Y becomes Three -Z. Board nose is +Z in game,
    # so we author the creature facing -Y in Blender so it faces +Z after load.
    parts: list[bpy.types.Object] = []

    pelvis = add_uv_sphere("pelvis", (0, 0.02, 0.92), (0.17, 0.14, 0.12), 18, 12)
    torso = add_uv_sphere("torso", (0, 0.03, 1.18), (0.18, 0.14, 0.23), 18, 12)
    chest = add_uv_sphere("chest", (0, 0.05, 1.38), (0.19, 0.14, 0.15), 18, 12)
    neck = add_cyl("neck", (0, 0.08, 1.54), (0.06, 0.06, 0.09), verts=12)
    head = add_uv_sphere("head", (0, 0.12, 1.68), (0.14, 0.15, 0.13), 18, 12)
    snout = add_cone("snout", (0, 0.52, 1.62), (0.12, 0.12, 0.36), rot=(math.radians(90), 0, 0), verts=14)
    jaw = add_uv_sphere("jawmesh", (0, 0.34, 1.54), (0.09, 0.18, 0.055), 12, 8)
    brow = add_uv_sphere("brow", (0, 0.16, 1.80), (0.13, 0.10, 0.05), 12, 8)
    parts += [pelvis, torso, chest, neck, head, snout, jaw, brow]

    dorsal = add_cone("dorsal", (0, -0.08, 1.74), (0.07, 0.20, 0.42), rot=(math.radians(-16), 0, 0), verts=8)
    ridge = add_uv_sphere("ridge", (0, -0.08, 1.36), (0.06, 0.12, 0.26), 10, 8)
    fin_l = add_cone("sidefinL", (0.24, -0.02, 1.28), (0.05, 0.12, 0.20), rot=(0, math.radians(72), 0), verts=8)
    fin_r = add_cone("sidefinR", (-0.24, -0.02, 1.28), (0.05, 0.12, 0.20), rot=(0, math.radians(-72), 0), verts=8)
    parts += [dorsal, ridge, fin_l, fin_r]

    tail_pts = [
        ((0, -0.16, 0.88), (0.07, 0.10, 0.07)),
        ((0, -0.30, 0.78), (0.055, 0.10, 0.055)),
        ((0, -0.44, 0.70), (0.04, 0.09, 0.04)),
        ((0, -0.58, 0.64), (0.028, 0.08, 0.03)),
        ((0, -0.78, 0.58), (0.12, 0.05, 0.20)),
    ]
    for i, (loc, scale) in enumerate(tail_pts):
        parts.append(add_uv_sphere(f"tail{i}", loc, scale, 12, 8))

    for side, sx in (("L", 1.0), ("R", -1.0)):
        parts.append(add_uv_sphere(f"shoulder{side}", (sx * 0.20, 0.04, 1.40), (0.07, 0.06, 0.07), 12, 8))
        parts.append(add_cyl(f"uarm{side}", (sx * 0.28, 0.06, 1.22), (0.045, 0.045, 0.14), rot=(0, math.radians(18 * sx), 0)))
        parts.append(add_cyl(f"farm{side}", (sx * 0.34, 0.10, 1.00), (0.038, 0.038, 0.13), rot=(math.radians(12), math.radians(10 * sx), 0)))
        parts.append(add_uv_sphere(f"hand{side}", (sx * 0.36, 0.14, 0.84), (0.045, 0.035, 0.05), 10, 8))
        parts.append(add_cyl(f"thigh{side}", (sx * 0.09, 0.02, 0.68), (0.06, 0.055, 0.16)))
        parts.append(add_cyl(f"shin{side}", (sx * 0.10, 0.03, 0.38), (0.048, 0.045, 0.15)))
        foot = add_uv_sphere(f"foot{side}", (sx * 0.11, 0.10, 0.08), (0.05, 0.11, 0.035), 10, 8)
        parts.append(foot)
        parts.append(add_cone(f"toe{side}", (sx * 0.11, 0.22, 0.07), (0.03, 0.03, 0.05), rot=(math.radians(90), 0, 0), verts=8))

    body = join_meshes("CreatureBody", parts)
    body.data.materials.append(mat("Dorsal", (0.48, 0.78, 0.76), 0.34))
    body.data.materials.append(mat("Belly", (0.94, 0.96, 0.88), 0.40))
    mesh = body.data
    for poly in mesh.polygons:
        c = body.matrix_world @ poly.center
        belly = (c.z < 1.22 and c.y > -0.08) or (c.y > 0.20 and c.z > 1.42)
        poly.material_index = 1 if belly else 0
    return body


def build_eyes() -> list[bpy.types.Object]:
    eyes = []
    glow = mat("EyeGlow", (1.0, 0.86, 0.12), 0.12)
    pupil = mat("Pupil", (0.05, 0.06, 0.07), 0.2)
    for side, sx in (("L", 1.0), ("R", -1.0)):
        eye = add_uv_sphere(f"Eye{side}", (sx * 0.09, 0.24, 1.72), (0.072, 0.060, 0.072), 12, 8)
        eye.data.materials.append(glow)
        p = add_uv_sphere(f"Pupil{side}", (sx * 0.09, 0.285, 1.72), (0.028, 0.018, 0.034), 10, 8)
        p.data.materials.append(pupil)
        eyes += [eye, p]
    return eyes


def build_paddle() -> bpy.types.Object:
    shaft = add_cyl("shaft", (0.28, 0.16, 1.05), (0.014, 0.014, 0.85), verts=10)
    grip = add_uv_sphere("tgrip", (0.28, 0.16, 1.90), (0.035, 0.02, 0.025), 10, 8)
    blade = add_uv_sphere("blade", (0.28, 0.16, 0.22), (0.07, 0.018, 0.16), 12, 8)
    paddle = join_meshes("Paddle", [shaft, grip, blade])
    paddle.data.materials.append(mat("PaddleMat", (0.18, 0.22, 0.24), 0.35))
    paddle.data.materials.append(mat("BladeMat", (0.22, 0.62, 0.58), 0.3))
    for poly in paddle.data.polygons:
        c = paddle.matrix_world @ poly.center
        poly.material_index = 1 if c.z < 0.40 else 0
    return paddle


def bone(arm, name, head, tail, parent=None):
    b = arm.edit_bones.new(name)
    b.head = Vector(head)
    b.tail = Vector(tail)
    if parent:
        b.parent = arm.edit_bones[parent]
        b.use_connect = False
    return b


def build_armature() -> bpy.types.Object:
    arm_data = bpy.data.armatures.new("CreatureRig")
    arm_obj = bpy.data.objects.new("CreatureRig", arm_data)
    bpy.context.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")
    bone(arm_data, "root", (0, 0, 0.0), (0, 0, 0.12))
    bone(arm_data, "pelvis", (0, 0.02, 0.88), (0, 0.02, 1.02), "root")
    bone(arm_data, "spine", (0, 0.03, 1.02), (0, 0.04, 1.22), "pelvis")
    bone(arm_data, "chest", (0, 0.04, 1.22), (0, 0.05, 1.42), "spine")
    bone(arm_data, "neck", (0, 0.07, 1.48), (0, 0.09, 1.58), "chest")
    bone(arm_data, "head", (0, 0.10, 1.58), (0, 0.22, 1.70), "neck")
    bone(arm_data, "jaw", (0, 0.16, 1.58), (0, 0.30, 1.56), "head")
    bone(arm_data, "dorsal", (0, -0.02, 1.42), (0, -0.04, 1.66), "chest")
    bone(arm_data, "tail_01", (0, -0.10, 0.90), (0, -0.26, 0.80), "pelvis")
    bone(arm_data, "tail_02", (0, -0.26, 0.80), (0, -0.42, 0.72), "tail_01")
    bone(arm_data, "tail_03", (0, -0.42, 0.72), (0, -0.58, 0.64), "tail_02")
    bone(arm_data, "tail_04", (0, -0.58, 0.64), (0, -0.76, 0.58), "tail_03")
    for side, sx in (("L", 1.0), ("R", -1.0)):
        bone(arm_data, f"clavicle.{side}", (sx * 0.06, 0.04, 1.40), (sx * 0.18, 0.04, 1.40), "chest")
        bone(arm_data, f"upperArm.{side}", (sx * 0.18, 0.04, 1.40), (sx * 0.30, 0.07, 1.16), f"clavicle.{side}")
        bone(arm_data, f"foreArm.{side}", (sx * 0.30, 0.07, 1.16), (sx * 0.35, 0.12, 0.94), f"upperArm.{side}")
        bone(arm_data, f"hand.{side}", (sx * 0.35, 0.12, 0.94), (sx * 0.37, 0.16, 0.80), f"foreArm.{side}")
        bone(arm_data, f"thigh.{side}", (sx * 0.09, 0.02, 0.88), (sx * 0.10, 0.02, 0.54), "pelvis")
        bone(arm_data, f"shin.{side}", (sx * 0.10, 0.02, 0.54), (sx * 0.10, 0.04, 0.16), f"thigh.{side}")
        bone(arm_data, f"foot.{side}", (sx * 0.10, 0.04, 0.16), (sx * 0.11, 0.20, 0.06), f"shin.{side}")
    bone(arm_data, "paddle", (0.28, 0.16, 1.88), (0.28, 0.16, 0.18), "hand.R")
    bpy.ops.object.mode_set(mode="OBJECT")
    return arm_obj


def bind(mesh: bpy.types.Object, arm: bpy.types.Object) -> None:
    bpy.ops.object.select_all(action="DESELECT")
    mesh.select_set(True)
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")
    # Cap influences at 4.
    bpy.context.view_layer.objects.active = mesh
    bpy.ops.object.mode_set(mode="WEIGHT_PAINT")
    bpy.ops.object.vertex_group_limit_total(limit=4)
    bpy.ops.object.vertex_group_normalize_all(lock_active=False)
    bpy.ops.object.mode_set(mode="OBJECT")


def parent_keep(obj: bpy.types.Object, arm: bpy.types.Object, bone_name: str) -> None:
    mw = obj.matrix_world.copy()
    obj.parent = arm
    obj.parent_type = "BONE"
    obj.parent_bone = bone_name
    obj.matrix_world = mw


def ensure_action(arm: bpy.types.Object, name: str) -> bpy.types.Action:
    action = bpy.data.actions.new(name)
    if arm.animation_data is None:
        arm.animation_data_create()
    arm.animation_data.action = action
    return action


def key_bone(arm, name: str, frame: int, rot=None, loc=None) -> None:
    pb = arm.pose.bones[name]
    pb.rotation_mode = "XYZ"
    bpy.context.scene.frame_set(frame)
    if rot is not None:
        pb.rotation_euler = Euler(rot)
        pb.keyframe_insert(data_path="rotation_euler", frame=frame)
    if loc is not None:
        pb.location = Vector(loc)
        pb.keyframe_insert(data_path="location", frame=frame)


def reset_pose(arm) -> None:
    for pb in arm.pose.bones:
        pb.rotation_mode = "XYZ"
        pb.rotation_euler = Euler((0, 0, 0))
        pb.location = Vector((0, 0, 0))


def stash(arm, action, start, end) -> None:
    track = arm.animation_data.nla_tracks.new()
    track.name = action.name
    strip = track.strips.new(action.name, start, action)
    strip.frame_end = end
    arm.animation_data.action = None


def animate(arm: bpy.types.Object) -> None:
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="POSE")

    # idle_balance — 48 frames
    reset_pose(arm)
    idle = ensure_action(arm, "idle_balance")
    for f, sway, look in ((1, 0.0, 0.0), (12, 0.04, 0.06), (24, 0.0, 0.0), (36, -0.04, -0.05), (48, 0.0, 0.0)):
        key_bone(arm, "pelvis", f, rot=(0.04, 0, sway))
        key_bone(arm, "spine", f, rot=(0.03, 0, sway * 0.6))
        key_bone(arm, "chest", f, rot=(0.02, look * 0.4, sway * 0.4))
        key_bone(arm, "head", f, rot=(-0.04, look, 0))
        key_bone(arm, "tail_01", f, rot=(0.08, 0, -sway * 1.4))
        key_bone(arm, "tail_03", f, rot=(0.1, 0, -sway * 1.8))
        key_bone(arm, "dorsal", f, rot=(0.05, 0, sway))
        key_bone(arm, "thigh.L", f, rot=(0.12, 0, 0.04))
        key_bone(arm, "thigh.R", f, rot=(0.12, 0, -0.04))
        key_bone(arm, "shin.L", f, rot=(-0.18, 0, 0))
        key_bone(arm, "shin.R", f, rot=(-0.18, 0, 0))
        key_bone(arm, "upperArm.R", f, rot=(0.35, 0.1, -0.25))
        key_bone(arm, "foreArm.R", f, rot=(0.45, 0, 0))
        key_bone(arm, "upperArm.L", f, rot=(0.55, -0.15, 0.35))
        key_bone(arm, "foreArm.L", f, rot=(0.7, 0, 0))
        key_bone(arm, "paddle", f, rot=(0.05, 0, 0.08))
    stash(arm, idle, 1, 48)

    def stroke(name: str, side: float) -> None:
        reset_pose(arm)
        act = ensure_action(arm, name)
        # Frames: 1 reach, 6 catch, 12-18 power, 22 exit, 28-32 recovery. 32 frames.
        keys = [
            # f, torso yaw, reach, dip, knee
            (1, 0.18 * side, 0.15, 0.0, 0.12),
            (6, 0.32 * side, 0.55, 0.22, 0.16),
            (12, 0.08 * side, 0.35, 0.28, 0.18),
            (18, -0.22 * side, 0.05, 0.18, 0.14),
            (22, -0.28 * side, -0.15, 0.04, 0.12),
            (28, -0.05 * side, 0.25, 0.0, 0.12),
            (32, 0.18 * side, 0.15, 0.0, 0.12),
        ]
        for f, yaw, reach, dip, knee in keys:
            key_bone(arm, "pelvis", f, rot=(0.06, 0, yaw * 0.45))
            key_bone(arm, "spine", f, rot=(0.08 + dip * 0.2, 0, yaw * 0.7))
            key_bone(arm, "chest", f, rot=(0.06, 0, yaw))
            key_bone(arm, "head", f, rot=(-0.05, -yaw * 0.25, 0))
            key_bone(arm, "tail_01", f, rot=(0.1, 0, -yaw * 0.8))
            key_bone(arm, "tail_02", f, rot=(0.12, 0, -yaw))
            key_bone(arm, "dorsal", f, rot=(0.04, 0, yaw * 0.3))
            # Right-side default; mirror by swapping arm signs when side < 0.
            top = "upperArm.L" if side > 0 else "upperArm.R"
            bot = "upperArm.R" if side > 0 else "upperArm.L"
            topf = "foreArm.L" if side > 0 else "foreArm.R"
            botf = "foreArm.R" if side > 0 else "foreArm.L"
            key_bone(arm, top, f, rot=(0.9 + reach * 0.4, -0.2 * side, 0.45 * side))
            key_bone(arm, topf, f, rot=(0.35, 0, 0))
            key_bone(arm, bot, f, rot=(0.25 + reach, 0.15 * side, -0.55 * side))
            key_bone(arm, botf, f, rot=(0.2 + dip, 0, 0))
            key_bone(arm, "paddle", f, rot=(dip * 0.8, 0, 0.12 * side))
            key_bone(arm, "thigh.L", f, rot=(knee, 0, 0.05))
            key_bone(arm, "thigh.R", f, rot=(knee, 0, -0.05))
            key_bone(arm, "shin.L", f, rot=(-knee * 1.4, 0, 0))
            key_bone(arm, "shin.R", f, rot=(-knee * 1.4, 0, 0))
        stash(arm, act, 1, 32)

    stroke("paddle_right", 1.0)
    stroke("paddle_left", -1.0)

    # brace_ride — staggered surf stance, paddle across body
    reset_pose(arm)
    brace = ensure_action(arm, "brace_ride")
    for f, lean in ((1, 0.0), (8, 0.05), (16, 0.0), (24, -0.04)):
        key_bone(arm, "pelvis", f, rot=(0.18, 0, 0.12 + lean))
        key_bone(arm, "spine", f, rot=(0.16, 0, 0.08))
        key_bone(arm, "chest", f, rot=(0.1, 0, 0.06))
        key_bone(arm, "head", f, rot=(-0.12, 0.08, 0))
        key_bone(arm, "thigh.L", f, rot=(0.42, 0, 0.08))
        key_bone(arm, "thigh.R", f, rot=(0.22, 0, -0.1))
        key_bone(arm, "shin.L", f, rot=(-0.55, 0, 0))
        key_bone(arm, "shin.R", f, rot=(-0.38, 0, 0))
        key_bone(arm, "upperArm.L", f, rot=(0.7, -0.4, 0.5))
        key_bone(arm, "upperArm.R", f, rot=(0.55, 0.35, -0.45))
        key_bone(arm, "foreArm.L", f, rot=(0.8, 0, 0))
        key_bone(arm, "foreArm.R", f, rot=(0.7, 0, 0))
        key_bone(arm, "paddle", f, rot=(1.15, 0.2, 0.4))
        key_bone(arm, "tail_01", f, rot=(0.18, 0, -0.1))
        key_bone(arm, "tail_03", f, rot=(0.2, 0, -0.16))
    stash(arm, brace, 1, 24)

    reset_pose(arm)
    wipe = ensure_action(arm, "wipeout")
    for f, twist, drop in ((1, 0.0, 0.0), (6, 0.3, 0.2), (14, 0.9, 0.7), (24, 1.2, 1.0)):
        key_bone(arm, "root", f, rot=(drop, 0, twist * 0.4), loc=(0.05 * twist, 0, -0.15 * drop))
        key_bone(arm, "pelvis", f, rot=(0.4 * drop, 0, twist))
        key_bone(arm, "chest", f, rot=(0.3 * drop, 0, twist * 0.6))
        key_bone(arm, "head", f, rot=(0.2, twist * 0.3, 0))
        key_bone(arm, "upperArm.L", f, rot=(1.1, -0.4, 0.8))
        key_bone(arm, "upperArm.R", f, rot=(1.0, 0.5, -0.7))
        key_bone(arm, "tail_02", f, rot=(0.4, 0, twist))
    stash(arm, wipe, 1, 24)

    bpy.ops.object.mode_set(mode="OBJECT")


def export() -> None:
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    bpy.ops.object.select_all(action="SELECT")
    kwargs = dict(
        filepath=OUT,
        export_format="GLB",
        export_animations=True,
        export_skins=True,
        export_def_bones=True,
        export_apply=False,
        export_yup=True,
        export_nla_strips=True,
        export_force_sampling=True,
        export_frame_range=False,
        export_anim_single_armature=True,
        export_materials="EXPORT",
    )
    # Blender 5 renamed some flags; drop unknown keys.
    rna = bpy.ops.export_scene.gltf.get_rna_type().properties.keys()
    kwargs = {k: v for k, v in kwargs.items() if k == "filepath" or k in rna}
    bpy.ops.export_scene.gltf(**kwargs)
    print("WROTE", OUT, "bytes", os.path.getsize(OUT))


def main() -> None:
    reset()
    body = build_body()
    eyes = build_eyes()
    paddle = build_paddle()
    arm = build_armature()
    bind(body, arm)
    for eye in eyes:
        parent_keep(eye, arm, "head")
    parent_keep(paddle, arm, "paddle")
    animate(arm)
    export()
    bones = [b.name for b in arm.data.bones]
    print("BONES", len(bones), bones)
    print("TRIS", sum(len(p.vertices) - 2 for p in body.data.polygons))


if __name__ == "__main__":
    main()
