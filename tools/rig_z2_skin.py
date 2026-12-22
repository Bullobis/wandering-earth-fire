# Blender 4.2: 给 NASA Z2 Spacesuit 做 5 根骨的蒙皮绑定：
#   - 绑定姿态（arms-down）：原模型双臂前伸约 50°，用“软权重”绕肩部旋转 42° 烘焙成自然下垂姿态（肩部平滑过渡，无破面）
#   - 顶点组：ArmL / ArmR（肩关节）、LegL / LegR（髋关节），躯干不分组
# 用法: blender -b --python rig_z2_skin.py  -> z2_skin.glb
import bpy, math
from mathutils import Vector, Matrix

# 用法: blender -b --python tools/rig_z2_skin.py -- <Z2 Spacesuit.glb 原始文件> <输出 z2_skin.glb>
# （原始文件来自 nasa/NASA-3D-Resources 的 3D Models/Z2 Spacesuit/Z2 Spacesuit.glb）
import sys
_argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
SRC = _argv[0] if len(_argv) > 0 else 'z2.glb'
OUT = _argv[1] if len(_argv) > 1 else 'z2_skin.glb'

ARM_FWD_DEG = 42.0
SH = {1: Vector((0.285, 0.02, 1.52)), -1: Vector((-0.285, 0.02, 1.52))}
HP = {1: Vector((0.15, 0.0, 0.87)), -1: Vector((-0.15, 0.0, 0.87))}
S0 = Vector((0.285, 0.0, 1.47))
AX = Vector((0.081, -0.568, -0.81)).normalized()
MARM = {s: Matrix.Translation(SH[s]) @ Matrix.Rotation(math.radians(ARM_FWD_DEG), 4, 'X') @ Matrix.Translation(-SH[s]) for s in (1, -1)}


def smooth(a, b, x):
    t = (x - a) / (b - a)
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def arm_weight(v):
    """返回 (side, w)：v 在绑定姿态前（原始空间）的坐标"""
    x, y, z = v.x, v.y, v.z
    if z < 0.95 or abs(x) < 0.08:
        return 0, 0.0
    s = 1 if x > 0 else -1
    # 前臂+手套（独立壳体）整体跟随手臂
    if y < -0.26 and z < 1.42:
        return s, 1.0
    if abs(x) < 0.22:
        return 0, 0.0
    rel = Vector((x - S0.x * s, y - S0.y, z - S0.z))
    a = Vector((AX.x * s, AX.y, AX.z))
    t = rel.dot(a)
    rad = (rel - a * t).length
    w = smooth(-0.06, 0.16, t) * smooth(0.23, 0.16, rad) * smooth(0.22, 0.27, abs(x))
    return s, w


def leg_weight(v):
    x, y, z = v.x, v.y, v.z
    wz = smooth(0.90, 0.74, z)
    if wz <= 0:
        return 0, 0.0
    if x > 0:
        return 1, wz * smooth(-0.03, 0.05, x)
    return -1, wz * smooth(0.03, -0.05, x)


bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
o = [x for x in bpy.context.scene.objects if x.type == 'MESH'][0]
o.data.transform(o.matrix_world)
o.matrix_world = Matrix.Identity(4)
me = o.data
co = [v.co.copy() for v in me.vertices]

# 1) 计算权重并把手臂软旋转烘焙进网格（绑定姿态 = 双臂自然下垂）
wA = {}; wL = {}
narm = [0, 0]; nleg = [0, 0]
for i, v in enumerate(co):
    s, w = arm_weight(v)
    if w > 0.001:
        # 用旋转矩阵的线性插值：v' = v + w*(M v - v)  （旋转量 42°，分解混合比直接 lerp 更柔和）
        p = MARM[s] @ v
        wA[i] = (s, w)
        co[i] = v.lerp(p, w)
        narm[0 if s > 0 else 1] += 1
    s, w = leg_weight(v)
    if w > 0.001:
        wL[i] = (s, w)
        nleg[0 if s > 0 else 1] += 1
for i, v in enumerate(co):
    me.vertices[i].co = v
me.update()
print('WEIGHTS armL/R', narm, 'legL/R', nleg)

# 2) 骨架：4 根可动骨（沿 -Z 方向），全部作为 Armature 根骨骼的子骨
arm_data = bpy.data.armatures.new('Z2Rig')
arm_obj = bpy.data.objects.new('Z2Rig', arm_data)
bpy.context.scene.collection.objects.link(arm_obj)
bpy.context.view_layer.objects.active = arm_obj
bpy.ops.object.mode_set(mode='EDIT')
eb = arm_data.edit_bones
root = eb.new('Root'); root.head = (0, 0, 0); root.tail = (0, 0, 0.1)
for name, h, ln in [('ArmL', SH[1], 0.42), ('ArmR', SH[-1], 0.42), ('LegL', HP[1], 0.8), ('LegR', HP[-1], 0.8)]:
    b = eb.new(name); b.head = h; b.tail = h + Vector((0, 0, -ln)); b.roll = 0; b.parent = root
bpy.ops.object.mode_set(mode='OBJECT')

for name, key in [('ArmL', (wA, 1)), ('ArmR', (wA, -1)), ('LegL', (wL, 1)), ('LegR', (wL, -1))]:
    vg = o.vertex_groups.new(name=name)
    d, s = key
    for i, (sd, w) in d.items():
        if sd == s:
            vg.add([i], w, 'REPLACE')

o.parent = arm_obj
mod = o.modifiers.new('Armature', 'ARMATURE'); mod.object = arm_obj
bpy.ops.object.select_all(action='DESELECT')
o.select_set(True); arm_obj.select_set(True)
bpy.context.view_layer.objects.active = arm_obj
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_apply=False, export_yup=True, export_animations=False, export_skins=True, export_def_bones=False)
print('EXPORTED', OUT)