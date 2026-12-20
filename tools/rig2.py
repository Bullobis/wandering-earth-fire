import bpy, bmesh, math, sys
import numpy as np
from mathutils import Vector, Matrix
argv = sys.argv[sys.argv.index('--') + 1:]
src, out = argv[0], argv[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
objs = [o for o in bpy.data.objects if o.type == 'MESH']
def wco(o):
    n = len(o.data.vertices); co = np.empty(n * 3, np.float32); o.data.vertices.foreach_get('co', co); co = co.reshape(n, 3).astype(np.float64)
    M = np.array(o.matrix_world); return co @ M[:3, :3].T + M[:3, 3]
P = np.vstack([wco(o) for o in objs]); c0 = P.mean(0)
C = np.cov((P[:, :2] - c0[:2]).T); w, v = np.linalg.eigh(C); major = v[:, np.argmax(w)]; phi = math.atan2(major[1], major[0])
ang = math.pi / 2 - phi
R = np.array([[math.cos(ang), -math.sin(ang), 0], [math.sin(ang), math.cos(ang), 0], [0, 0, 1]])
M4 = np.eye(4); M4[:3, :3] = R; M4[:3, 3] = -R @ c0
MT = Matrix(M4.tolist())
for o in objs:
    o.data.transform(MT @ o.matrix_world); o.parent = None; o.matrix_world = Matrix.Identity(4); o.data.update()
ch = [o for o in objs if '底盘' in o.name][0]; body = [o for o in objs if '车体' in o.name][0]
mat = list(ch.data.materials)

def bm_islands(bm):
    bm.faces.ensure_lookup_table(); bm.faces.index_update()
    seen = set(); out = []
    for f in bm.faces:
        if f.index in seen: continue
        stack = [f]; seen.add(f.index); faces = []
        while stack:
            g = stack.pop(); faces.append(g)
            for e in g.edges:
                for h in e.link_faces:
                    if h.index not in seen: seen.add(h.index); stack.append(h)
        out.append(faces)
    return out

def classify_pt(x, y, z):
    if abs(x) >= 0.33 and z <= 0.16 and 0.08 < abs(y) < 0.93:
        return 'Bogie_' + ('P' if y > 0 else 'N') + ('R' if x > 0 else 'L')
    return 'Chassis_Base'

def bm_to_obj(bm, name, mat):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    for m in mat: me.materials.append(m)
    return o

def rotz1(p, th, c):
    cs, sn = math.cos(th), math.sin(th); d = np.array(p) - c
    return np.array([cs * d[0] - sn * d[1] + c[0], sn * d[0] + cs * d[1] + c[1], d[2] + c[2]])

bm0 = bmesh.new(); bm0.from_mesh(ch.data); bmesh.ops.remove_doubles(bm0, verts=bm0.verts, dist=2e-4)
isl0 = bm_islands(bm0)
fclass = {}
for faces in isl0:
    c = np.array([f.calc_center_median()[:] for f in faces]).mean(0)
    cl = classify_pt(c[0], c[1], c[2])
    for f in faces: fclass[f.index] = cl
classes = ['Chassis_Base', 'Bogie_NL', 'Bogie_NR', 'Bogie_PL', 'Bogie_PR']
res = {}; ncl = {}
for name in classes:
    bm = bm0.copy(); bm.faces.ensure_lookup_table(); bm.faces.index_update()
    dele = [f for f in bm.faces if fclass[f.index] != name]; ncl[name] = len(bm.faces) - len(dele)
    bmesh.ops.delete(bm, geom=dele, context='FACES'); res[name] = bm
print('class tris', ncl); bm0.free()
bpy.data.objects.remove(ch, do_unlink=True); body.name = 'TruckBody'
chassis = bm_to_obj(res['Chassis_Base'], 'Chassis_Base', mat)

total_links = 0
for name in classes[1:]:
    bm = res[name]
    isl = bm_islands(bm)
    links = []
    for faces in isl:
        co = np.array([list(v.co)[:] for f in faces for v in f.verts])
        mn = co.min(0); mx = co.max(0); sz = mx - mn
        if 10 <= len(faces) <= 26 and sz.max() < 0.042 and sz.max() / max(sz.min(), 1e-6) < 6:
            links.append((faces, (mn + mx) / 2))
    lc = np.array([c[:2] for _, c in links]) if links else None
    ctr = np.array([f.calc_center_median()[:] for f in bm.faces]).mean(0)
    if lc is not None and len(lc) > 8:
        wm = lc.mean(0); Cw = np.cov((lc - wm).T); ww, vv = np.linalg.eigh(Cw); d = vv[:, np.argmax(ww)]
        th = math.atan2(d[0], d[1]);
        if th > math.pi / 2: th -= math.pi
        if th < -math.pi / 2: th += math.pi
    else: th = 0.0
    # rotate bogie geometry by -th about ctr (align track direction to +Y)
    if abs(th) > 1e-4:
        for v in bm.verts: v.co = Vector(rotz1(list(v.co), -th, ctr).tolist())
    isl = bm_islands(bm)
    specs = []
    for faces in isl:
        co = np.array([list(v.co)[:] for f in faces for v in f.verts]); mn = co.min(0); mx = co.max(0); sz = mx - mn
        if 10 <= len(faces) <= 26 and sz.max() < 0.042 and sz.max() / max(sz.min(), 1e-6) < 6: specs.append((set(f.index for f in faces), (mn + mx) / 2))
    link_fids = set(); [link_fids.update(s[0]) for s in specs]
    bm_b = bm.copy(); bm_b.faces.ensure_lookup_table(); bm_b.faces.index_update()
    bmesh.ops.delete(bm_b, geom=[f for f in bm_b.faces if f.index in link_fids], context='FACES')
    for v in bm_b.verts: v.co = v.co - Vector(ctr.tolist())
    bo = bm_to_obj(bm_b, name, mat); bo.location = Vector(ctr.tolist()); bo.rotation_euler = (0, 0, th)
    for wi, (fids, c) in enumerate(specs):
        bm_w = bm.copy(); bm_w.faces.ensure_lookup_table(); bm_w.faces.index_update()
        bmesh.ops.delete(bm_w, geom=[f for f in bm_w.faces if f.index not in fids], context='FACES')
        for v in bm_w.verts: v.co = v.co - Vector(c.tolist())
        wo = bm_to_obj(bm_w, 'Link_%s_%02d' % (name[6:], wi), mat)
        wo.parent = bo; wo.location = Vector(c.tolist()) - Vector(ctr.tolist()); wo.rotation_euler = (0, 0, 0)
    total_links += len(specs)
    print('BOGIE', name, 'tris', len(bm.faces), 'links', len(specs), 'toe_deg', round(math.degrees(th), 2), 'ctr', ctr.round(3))
    bm.free()
print('total links', total_links)
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True, export_apply=False)
print('EXPORTED', out)
