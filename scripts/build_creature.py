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
        bsdf.inputs["Specular IOR Level"].default_value = 0.28
    return m


def add_uv_sphere(name: str, loc, scale, segments=20, rings=12) -> bpy.types.Object:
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


def add_cyl(name: str, loc, scale, rot=(0, 0, 0), verts=14) -> bpy.types.Object:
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
    return body


def shade_and_subsurf(obj: bpy.types.Object) -> None:
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    sub = obj.modifiers.new("Subsurf", "SUBSURF")
    sub.levels = 1
    sub.render_levels = 1
    bpy.ops.object.modifier_apply(modifier=sub.name)
    bpy.ops.object.shade_smooth()


def paint_body(body: bpy.types.Object) -> None:
    body.data.materials.clear()
    body.data.materials.append(mat("Dorsal", (0.06, 0.28, 0.30), 0.38))
    body.data.materials.append(mat("Belly", (0.86, 0.93, 0.84), 0.44))
    for poly in body.data.polygons:
        c = body.matrix_world @ poly.center
        belly = (
            (c.z < 1.30 and c.y > -0.02 and abs(c.x) < 0.16)
            or (c.y > 0.16 and 1.40 < c.z < 1.66 and abs(c.x) < 0.12)
            or (c.z < 0.18 and abs(c.x) > 0.03)
        )
        poly.material_index = 1 if belly else 0


def build_body() -> bpy.types.Object:
    # Facing -Y in Blender so the glTF Y-up conversion faces the board nose (+Z).
    parts: list[bpy.types.Object] = []
    parts.append(add_uv_sphere("pelvis", (0.0, 0.02, 0.94), (0.20, 0.16, 0.15)))
    parts.append(add_uv_sphere("belly", (0.0, 0.05, 1.12), (0.19, 0.16, 0.19)))
    parts.append(add_uv_sphere("chest", (0.0, 0.05, 1.32), (0.22, 0.16, 0.19)))
    parts.append(add_uv_sphere("neck", (0.0, 0.08, 1.50), (0.10, 0.10, 0.09)))
    parts.append(add_uv_sphere("head", (0.0, 0.11, 1.66), (0.15, 0.15, 0.13)))
    parts.append(add_uv_sphere("brow", (0.0, 0.18, 1.76), (0.14, 0.09, 0.05)))
    parts.append(add_uv_sphere("snout0", (0.0, 0.30, 1.61), (0.12, 0.22, 0.09)))
    parts.append(add_uv_sphere("snout1", (0.0, 0.52, 1.57), (0.09, 0.22, 0.072)))
    parts.append(add_uv_sphere("snout2", (0.0, 0.72, 1.54), (0.058, 0.16, 0.052)))
    parts.append(add_uv_sphere("jaw", (0.0, 0.42, 1.50), (0.078, 0.20, 0.048)))
    parts.append(add_uv_sphere("tail0", (0.0, -0.18, 0.90), (0.13, 0.15, 0.10)))
    parts.append(add_uv_sphere("tail1", (0.0, -0.34, 0.86), (0.11, 0.15, 0.085)))
    parts.append(add_uv_sphere("tail2", (0.0, -0.50, 0.84), (0.086, 0.14, 0.068)))
    parts.append(add_uv_sphere("tail3", (0.0, -0.64, 0.82), (0.064, 0.13, 0.054)))
    parts.append(add_uv_sphere("fluke", (0.0, -0.80, 0.80), (0.22, 0.06, 0.14)))
    parts.append(add_cone("dorsal", (0.0, -0.06, 1.86), (0.06, 0.24, 0.48), rot=(math.radians(-16), 0, 0), verts=10))
    for sx in (1.0, -1.0):
        parts.append(add_uv_sphere(f"shoulder{sx}", (sx * 0.22, 0.04, 1.40), (0.11, 0.09, 0.10)))
        parts.append(add_cyl("uarm", (sx * 0.36, 0.05, 1.22), (0.078, 0.078, 0.24), rot=(0.06, math.radians(18 * sx), 0)))
        parts.append(add_uv_sphere(f"elbow{sx}", (sx * 0.46, 0.07, 1.04), (0.074, 0.07, 0.074)))
        parts.append(add_cyl("farm", (sx * 0.54, 0.10, 0.86), (0.068, 0.068, 0.22), rot=(0.16, math.radians(8 * sx), 0)))
        parts.append(add_uv_sphere(f"hand{sx}", (sx * 0.60, 0.16, 0.72), (0.07, 0.072, 0.058)))
        parts.append(add_uv_sphere(f"hip{sx}", (sx * 0.09, 0.02, 0.86), (0.10, 0.09, 0.10)))
        parts.append(add_cyl("thigh", (sx * 0.10, 0.02, 0.68), (0.088, 0.082, 0.19)))
        parts.append(add_uv_sphere(f"knee{sx}", (sx * 0.105, 0.03, 0.50), (0.076, 0.072, 0.076)))
        parts.append(add_cyl("shin", (sx * 0.11, 0.04, 0.32), (0.072, 0.068, 0.19)))
        parts.append(add_uv_sphere(f"ankle{sx}", (sx * 0.11, 0.05, 0.13), (0.062, 0.062, 0.056)))
        parts.append(add_uv_sphere(f"foot{sx}", (sx * 0.11, 0.13, 0.035), (0.07, 0.16, 0.032)))
        parts.append(
            add_cone(
                f"sidefin{sx}",
                (sx * 0.22, -0.02, 1.28),
                (0.022, 0.09, 0.13),
                rot=(math.radians(12), math.radians(68 * sx), 0),
                verts=8,
            )
        )
    body = join_meshes("CreatureBody", parts)
    bpy.ops.object.select_all(action="DESELECT")
    body.select_set(True)
    bpy.context.view_layer.objects.active = body
    remesh = body.modifiers.new("Voxel", "REMESH")
    remesh.mode = "VOXEL"
    remesh.voxel_size = 0.018
    bpy.ops.object.modifier_apply(modifier=remesh.name)
    smooth = body.modifiers.new("Smooth", "SMOOTH")
    smooth.factor = 0.4
    smooth.iterations = 3
    bpy.ops.object.modifier_apply(modifier=smooth.name)
    bpy.ops.object.shade_smooth()
    paint_body(body)
    return body


def build_eyes() -> list[bpy.types.Object]:
    eyes = []
    glow = mat("EyeGlow", (1.0, 0.86, 0.18), 0.14)
    pupil = mat("Pupil", (0.04, 0.05, 0.06), 0.22)
    for side, sx in (("L", 1.0), ("R", -1.0)):
        eye = add_uv_sphere(f"Eye{side}", (sx * 0.11, 0.24, 1.72), (0.07, 0.055, 0.07), 16, 10)
        eye.data.materials.append(glow)
        p = add_uv_sphere(f"Pupil{side}", (sx * 0.11, 0.285, 1.72), (0.028, 0.016, 0.032), 12, 8)
        p.data.materials.append(pupil)
        eyes += [eye, p]
    return eyes


def add_cyl_mesh(name: str, loc, scale) -> bpy.types.Object:
    bpy.ops.mesh.primitive_cylinder_add(vertices=14, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return obj


def build_paddle() -> bpy.types.Object:
    shaft = add_cyl_mesh("shaft", (0.90, -0.02, 0.96), (0.02, 0.02, 0.92))
    grip = add_uv_sphere("tgrip", (0.90, -0.02, 1.88), (0.05, 0.026, 0.03), 12, 8)
    blade = add_uv_sphere("blade", (0.90, -0.02, 0.08), (0.10, 0.024, 0.20), 14, 8)
    bpy.ops.object.select_all(action="DESELECT")
    for obj in (shaft, grip, blade):
        obj.select_set(True)
    bpy.context.view_layer.objects.active = shaft
    bpy.ops.object.join()
    paddle = bpy.context.active_object
    paddle.name = "Paddle"
    paddle.data.materials.append(mat("PaddleMat", (0.42, 0.24, 0.10), 0.38))
    paddle.data.materials.append(mat("BladeMat", (0.12, 0.42, 0.48), 0.30))
    for poly in paddle.data.polygons:
        c = paddle.matrix_world @ poly.center
        poly.material_index = 1 if c.z < 0.36 else 0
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
    bone(arm_data, "pelvis", (0, 0.02, 0.90), (0, 0.02, 1.04), "root")
    bone(arm_data, "spine", (0, 0.03, 1.04), (0, 0.04, 1.24), "pelvis")
    bone(arm_data, "chest", (0, 0.04, 1.24), (0, 0.05, 1.44), "spine")
    bone(arm_data, "neck", (0, 0.07, 1.50), (0, 0.09, 1.60), "chest")
    bone(arm_data, "head", (0, 0.10, 1.60), (0, 0.28, 1.66), "neck")
    bone(arm_data, "jaw", (0, 0.18, 1.56), (0, 0.42, 1.52), "head")
    bone(arm_data, "dorsal", (0, -0.02, 1.46), (0, -0.10, 1.82), "chest")
    bone(arm_data, "tail_01", (0, -0.10, 0.90), (0, -0.30, 0.86), "pelvis")
    bone(arm_data, "tail_02", (0, -0.30, 0.86), (0, -0.46, 0.84), "tail_01")
    bone(arm_data, "tail_03", (0, -0.46, 0.84), (0, -0.60, 0.82), "tail_02")
    bone(arm_data, "tail_04", (0, -0.60, 0.82), (0, -0.76, 0.80), "tail_03")
    for side, sx in (("L", 1.0), ("R", -1.0)):
        bone(arm_data, f"clavicle.{side}", (sx * 0.06, 0.04, 1.42), (sx * 0.20, 0.04, 1.42), "chest")
        bone(arm_data, f"upperArm.{side}", (sx * 0.20, 0.04, 1.42), (sx * 0.42, 0.06, 1.10), f"clavicle.{side}")
        bone(arm_data, f"foreArm.{side}", (sx * 0.42, 0.06, 1.10), (sx * 0.54, 0.12, 0.84), f"upperArm.{side}")
        bone(arm_data, f"hand.{side}", (sx * 0.54, 0.12, 0.84), (sx * 0.60, 0.18, 0.70), f"foreArm.{side}")
        bone(arm_data, f"thigh.{side}", (sx * 0.08, 0.02, 0.90), (sx * 0.09, 0.02, 0.54), "pelvis")
        bone(arm_data, f"shin.{side}", (sx * 0.09, 0.02, 0.54), (sx * 0.10, 0.04, 0.16), f"thigh.{side}")
        bone(arm_data, f"foot.{side}", (sx * 0.10, 0.04, 0.16), (sx * 0.10, 0.22, 0.05), f"shin.{side}")
    bone(arm_data, "paddle", (0.90, -0.02, 1.88), (0.90, -0.02, 0.06), "root")
    bpy.ops.object.mode_set(mode="OBJECT")
    return arm_obj


def dist_point_segment(p: Vector, a: Vector, b: Vector) -> float:
    ab = b - a
    denom = ab.length_squared
    if denom < 1e-10:
        return (p - a).length
    t = max(0.0, min(1.0, (p - a).dot(ab) / denom))
    return (p - (a + ab * t)).length


def bind(mesh: bpy.types.Object, arm: bpy.types.Object) -> None:
    bpy.ops.object.mode_set(mode="OBJECT")
    bpy.ops.object.select_all(action="DESELECT")
    mesh.select_set(True)
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    try:
        bpy.ops.object.parent_set(type="ARMATURE_AUTO")
    except Exception:
        mesh.parent = arm
        mod = mesh.modifiers.new("Armature", "ARMATURE")
        mod.object = arm
    if "paddle" in mesh.vertex_groups:
        mesh.vertex_groups.remove(mesh.vertex_groups["paddle"])
    if not mesh.vertex_groups:
        deform = [b for b in arm.data.bones if b.name != "paddle"]
        groups = {b.name: mesh.vertex_groups.new(name=b.name) for b in deform}
        heads = {b.name: arm.matrix_world @ b.head_local for b in deform}
        tails = {b.name: arm.matrix_world @ b.tail_local for b in deform}
        for vert in mesh.data.vertices:
            p = mesh.matrix_world @ vert.co
            scored: list[tuple[float, str]] = []
            for b in deform:
                d = dist_point_segment(p, heads[b.name], tails[b.name])
                scored.append((d, b.name))
            scored.sort(key=lambda item: item[0])
            nearest = scored[:3]
            weights = [(name, 1.0 / max(d, 0.02) ** 2) for d, name in nearest]
            total = sum(w for _, w in weights) or 1.0
            for name, w in weights:
                groups[name].add([vert.index], w / total, "REPLACE")
        if not any(mod.type == "ARMATURE" for mod in mesh.modifiers):
            mod = mesh.modifiers.new("Armature", "ARMATURE")
            mod.object = arm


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
        pb.scale = Vector((1, 1, 1))


def stash(arm, action, start, end) -> None:
    track = arm.animation_data.nla_tracks.new()
    track.name = action.name
    strip = track.strips.new(action.name, start, action)
    strip.frame_end = end
    arm.animation_data.action = None


def empty_at(name: str, loc) -> bpy.types.Object:
    obj = bpy.data.objects.new(name, None)
    obj.empty_display_size = 0.06
    obj.location = loc
    bpy.context.collection.objects.link(obj)
    return obj


def add_ik(arm: bpy.types.Object, bone_name: str, target: bpy.types.Object, pole: bpy.types.Object, chain: int) -> None:
    pb = arm.pose.bones[bone_name]
    ik = pb.constraints.new("IK")
    ik.target = target
    ik.pole_target = pole
    ik.chain_count = chain
    ik.pole_angle = math.radians(-90)
    for i in range(chain):
        chain_bone = pb
        for _ in range(i):
            if chain_bone.parent:
                chain_bone = chain_bone.parent
        chain_bone.ik_stretch = 0.28


def bake_action(arm: bpy.types.Object, name: str, start: int, end: int) -> bpy.types.Action:
    bpy.context.view_layer.objects.active = arm
    arm.select_set(True)
    bpy.ops.object.mode_set(mode="POSE")
    bpy.ops.pose.select_all(action="SELECT")
    bpy.ops.nla.bake(
        frame_start=start,
        frame_end=end,
        only_selected=False,
        visual_keying=True,
        clear_constraints=False,
        bake_types={"POSE"},
    )
    action = arm.animation_data.action
    action.name = name
    return action


def clear_pose_constraints(arm: bpy.types.Object) -> None:
    for pb in arm.pose.bones:
        for constraint in list(pb.constraints):
            pb.constraints.remove(constraint)


def key_empty(obj: bpy.types.Object, frame: int, loc) -> None:
    bpy.context.scene.frame_set(frame)
    obj.location = Vector(loc)
    obj.keyframe_insert(data_path="location", frame=frame)


def paddle_grip(arm: bpy.types.Object, along: float) -> Vector:
    pb = arm.pose.bones["paddle"]
    head = arm.matrix_world @ pb.head
    tail = arm.matrix_world @ pb.tail
    direction = tail - head
    if direction.length < 1e-5:
        return head
    return head + direction.normalized() * along


def animate(arm: bpy.types.Object) -> None:
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="POSE")

    foot_l = empty_at("ik_foot_L", (0.10, -0.10, 0.05))
    foot_r = empty_at("ik_foot_R", (-0.10, 0.04, 0.05))
    pole_l = empty_at("pole_knee_L", (0.16, -0.55, 0.52))
    pole_r = empty_at("pole_knee_R", (-0.16, -0.55, 0.52))
    hand_l = empty_at("ik_hand_L", (0.90, -0.04, 1.80))
    hand_r = empty_at("ik_hand_R", (0.90, -0.04, 1.18))
    pole_arm_l = empty_at("pole_elbow_L", (1.18, 0.22, 1.28))
    pole_arm_r = empty_at("pole_elbow_R", (0.58, 0.20, 1.08))

    def setup_ik() -> None:
        clear_pose_constraints(arm)
        add_ik(arm, "shin.L", foot_l, pole_l, 2)
        add_ik(arm, "shin.R", foot_r, pole_r, 2)
        add_ik(arm, "hand.L", hand_l, pole_arm_l, 3)
        add_ik(arm, "hand.R", hand_r, pole_arm_r, 3)

    def bake_clip(name: str, start: int, end: int) -> None:
        action = bake_action(arm, name, start, end)
        clear_pose_constraints(arm)
        stash(arm, action, start, end)
        reset_pose(arm)

    reset_pose(arm)
    setup_ik()
    for f, sway in ((1, 0.0), (12, 0.02), (24, 0.0), (36, -0.02), (48, 0.0)):
        key_bone(arm, "pelvis", f, rot=(0.04, 0, sway), loc=(0, 0.0, -0.03))
        key_bone(arm, "spine", f, rot=(0.04, 0, sway * 0.4))
        key_bone(arm, "chest", f, rot=(0.02, 0, 0))
        key_bone(arm, "head", f, rot=(-0.08, 0, 0))
        key_bone(arm, "tail_01", f, rot=(0.08, 0, -sway * 1.6))
        key_bone(arm, "tail_03", f, rot=(0.06, 0, -sway * 2.0))
        key_bone(arm, "paddle", f, rot=(0.20, 0.0, 0.08), loc=(0.0, 0.04, 0.02))
        bpy.context.view_layer.update()
        dg = bpy.context.evaluated_depsgraph_get()
        arm_eval = arm.evaluated_get(dg)
        top = paddle_grip(arm_eval, 0.08)
        bot = paddle_grip(arm_eval, 0.48)
        key_empty(foot_l, f, (0.11, -0.12, 0.04))
        key_empty(foot_r, f, (-0.11, 0.06, 0.04))
        key_empty(hand_l, f, top)
        key_empty(hand_r, f, bot)
        key_empty(pole_arm_l, f, (1.18, 0.16, 1.30))
        key_empty(pole_arm_r, f, (0.58, 0.20, 1.08))
    bake_clip("idle_balance", 1, 48)

    def stroke(name: str, side: float) -> None:
        reset_pose(arm)
        setup_ik()
        keys = [
            (1, -0.42, 0.08, 1.78, 1.18),
            (6, -0.55, 0.26, 1.70, 1.08),
            (12, -0.18, 0.50, 1.54, 0.92),
            (18, 0.16, 0.44, 1.48, 0.88),
            (22, 0.32, 0.18, 1.60, 1.02),
            (28, -0.10, 0.10, 1.74, 1.14),
            (32, -0.42, 0.08, 1.78, 1.18),
        ]
        shaft_x = 0.90 * side
        for f, y, dip, top_z, bot_z in keys:
            key_bone(arm, "pelvis", f, rot=(0.08, 0, 0.08 * side), loc=(0.02 * side, 0.0, -0.04))
            key_bone(arm, "spine", f, rot=(0.10 + dip * 0.12, 0, 0.10 * side))
            key_bone(arm, "chest", f, rot=(0.06, 0.10 * side, 0.08 * side))
            key_bone(arm, "head", f, rot=(-0.10, -0.06 * side, 0))
            key_bone(arm, "tail_01", f, rot=(0.06, 0, -0.08 * side))
            key_bone(arm, "tail_02", f, rot=(0.04, 0, -0.10 * side))
            key_bone(
                arm,
                "paddle",
                f,
                rot=(0.22 + dip * 0.48, 0.04 * side, 0.08 * side),
                loc=((shaft_x - 0.90), y + 0.10, 0.04 - dip * 0.04),
            )
            bpy.context.view_layer.update()
            dg = bpy.context.evaluated_depsgraph_get()
            arm_eval = arm.evaluated_get(dg)
            top = paddle_grip(arm_eval, 0.08)
            bot = paddle_grip(arm_eval, 0.48)
            key_empty(foot_l, f, (0.12, -0.14, 0.04))
            key_empty(foot_r, f, (-0.12, 0.08, 0.04))
            top_hand = hand_l if side > 0 else hand_r
            bot_hand = hand_r if side > 0 else hand_l
            key_empty(top_hand, f, top)
            key_empty(bot_hand, f, bot)
            if side > 0:
                key_empty(pole_arm_l, f, (1.22, y + 0.16, 1.28))
                key_empty(pole_arm_r, f, (0.62, y + 0.20, 1.02))
            else:
                key_empty(pole_arm_r, f, (-1.22, y + 0.16, 1.28))
                key_empty(pole_arm_l, f, (-0.62, y + 0.20, 1.02))
        bake_clip(name, 1, 32)

    stroke("paddle_right", 1.0)
    stroke("paddle_left", -1.0)

    reset_pose(arm)
    brace = ensure_action(arm, "brace_ride")
    for f, lean, dip in ((1, 0.0, 0.0), (8, 0.05, 0.03), (16, 0.0, 0.0), (24, -0.04, 0.025), (32, 0.0, 0.0)):
        key_bone(arm, "pelvis", f, rot=(0.52 + dip, 0.10, 0.22 + lean), loc=(0.02, 0.06, -0.28 - dip))
        key_bone(arm, "spine", f, rot=(0.32, 0.05, 0.08))
        key_bone(arm, "chest", f, rot=(0.16, 0.10, 0.06))
        key_bone(arm, "head", f, rot=(-0.28, 0.14, 0.04))
        key_bone(arm, "tail_01", f, rot=(0.12, 0, -0.14 - lean))
        key_bone(arm, "tail_03", f, rot=(0.10, 0, -0.12))
        key_bone(arm, "dorsal", f, rot=(0.05, 0, lean))
        key_bone(arm, "thigh.L", f, rot=(0.92, 0.08, 0.18))
        key_bone(arm, "thigh.R", f, rot=(0.64, -0.06, -0.20))
        key_bone(arm, "shin.L", f, rot=(-1.28, 0, 0))
        key_bone(arm, "shin.R", f, rot=(-0.98, 0, 0))
        key_bone(arm, "foot.L", f, rot=(0.34, 0, 0.06))
        key_bone(arm, "foot.R", f, rot=(0.26, 0, -0.05))
        key_bone(arm, "clavicle.L", f, rot=(0.10, 0.08, 0.18))
        key_bone(arm, "clavicle.R", f, rot=(0.08, -0.06, -0.16))
        key_bone(arm, "upperArm.L", f, rot=(0.72, -0.28, 0.48))
        key_bone(arm, "foreArm.L", f, rot=(1.12, 0.10, 0.14))
        key_bone(arm, "hand.L", f, rot=(0.14, 0.04, 0.08))
        key_bone(arm, "upperArm.R", f, rot=(0.58, 0.26, -0.42))
        key_bone(arm, "foreArm.R", f, rot=(1.05, -0.08, -0.12))
        key_bone(arm, "hand.R", f, rot=(0.12, -0.04, -0.06))
        key_bone(arm, "paddle", f, rot=(1.35, 0.15, 0.55), loc=(0.15, 1.05, -2.05))
    stash(arm, brace, 1, 32)

    reset_pose(arm)
    wipe = ensure_action(arm, "wipeout")
    for f, twist, drop in ((1, 0.0, 0.0), (6, 0.3, 0.2), (14, 0.9, 0.7), (24, 1.2, 1.0)):
        key_bone(arm, "root", f, rot=(drop, 0, twist * 0.4), loc=(0.05 * twist, 0, -0.15 * drop))
        key_bone(arm, "pelvis", f, rot=(0.4 * drop, 0, twist))
        key_bone(arm, "chest", f, rot=(0.3 * drop, 0, twist * 0.6))
        key_bone(arm, "head", f, rot=(0.2, twist * 0.3, 0))
        key_bone(arm, "upperArm.L", f, rot=(0.55, -0.3, 0.35))
        key_bone(arm, "upperArm.R", f, rot=(0.5, 0.28, -0.3))
        key_bone(arm, "foreArm.L", f, rot=(0.7, 0, 0))
        key_bone(arm, "foreArm.R", f, rot=(0.65, 0, 0))
        key_bone(arm, "tail_02", f, rot=(0.4, 0, twist))
    stash(arm, wipe, 1, 24)

    bpy.ops.object.mode_set(mode="OBJECT")


def export() -> None:
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    keep = {"idle_balance", "paddle_right", "paddle_left", "brace_ride", "wipeout"}
    for obj in list(bpy.data.objects):
        if obj.type == "EMPTY":
            bpy.data.objects.remove(obj, do_unlink=True)
    for action in list(bpy.data.actions):
        if action.name not in keep:
            bpy.data.actions.remove(action)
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
