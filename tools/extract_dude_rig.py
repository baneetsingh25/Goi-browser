"""
Exports the original Getting Over It v1.7 Diogenes skinned rig (Mixamo skeleton, 34 bones)
plus the exact hammer chain geometry used by the browser physics:

  public/extracted/dude_rig.json
    - body / eyes : skinned geometry (positions, normals, uvs, indices, skinIndex, skinWeight)
                    in three.js right-handed space (Unity z negated, winding flipped)
    - bones       : [{name, parent, position, quaternion, scale}] local rest transforms of the
                    'dude' hierarchy (converted to right-handed space)
    - bindPoses   : per-mesh array of 4x4 column-major inverse bind matrices (right-handed)
    - boneOrder   : per-mesh array of bone names matching skinIndex
  public/extracted/hammer_rig.json
    - tip polygon in handle-local frame (x along the pole), grip offsets, slider limits, masses
"""

import os
import json
import math
import UnityPy
from UnityPy.helpers.MeshHelper import MeshHandler

DATA_DIR = os.path.join("Getting.Over.It.with.Bennett.Foddy.v1.7", "GettingOverIt_Data")
OUT_DIR = os.path.join("public", "extracted")

env_l1 = UnityPy.load(os.path.join(DATA_DIR, "level1"))
env_sa1 = UnityPy.load(os.path.join(DATA_DIR, "sharedassets1.assets"))

objs = {o.path_id: o for o in env_l1.objects}
transforms = {o.path_id: o.read() for o in env_l1.objects if o.type.name == "Transform"}
gos = {o.path_id: o.read() for o in env_l1.objects if o.type.name == "GameObject"}
meshes_sa1 = {o.path_id: o for o in env_sa1.objects if o.type.name == "Mesh"}
meshes_l1 = {o.path_id: o for o in env_l1.objects if o.type.name == "Mesh"}


def name_of(tid):
    return gos[transforms[tid].m_GameObject.path_id].m_Name


def find_child(tid, name):
    for c in transforms[tid].m_Children:
        if c.path_id in transforms and name_of(c.path_id) == name:
            return c.path_id
    return None


player_root = next(
    t for t, tr in transforms.items() if tr.m_Father.path_id == 0 and name_of(t) == "Player"
)
dude_tid = find_child(player_root, "dude")
assert dude_tid, "Player/dude not found"

# ----------------------------------------------------------------------------------------
# 1. Bone hierarchy under Player/dude (rest pose), converted to right-handed (negate z)
# ----------------------------------------------------------------------------------------
bones = []
bone_index = {}


def add_bones(tid, parent_idx):
    tr = transforms[tid]
    idx = len(bones)
    p, q, s = tr.m_LocalPosition, tr.m_LocalRotation, tr.m_LocalScale
    bones.append({
        "name": name_of(tid),
        "parent": parent_idx,
        "position": [round(p.x, 6), round(p.y, 6), round(-p.z, 6)],
        "quaternion": [round(-q.x, 6), round(-q.y, 6), round(q.z, 6), round(q.w, 6)],
        "scale": [round(s.x, 6), round(s.y, 6), round(s.z, 6)],
    })
    bone_index[tid] = idx
    for c in tr.m_Children:
        if c.path_id in transforms:
            add_bones(c.path_id, idx)


hips = find_child(dude_tid, "mixamorig:Hips")
for extra in ("leftCenter", "rightCenter"):
    pass
add_bones(hips, -1)


# ----------------------------------------------------------------------------------------
# 2. Skinned meshes (Body, Eyes)
# ----------------------------------------------------------------------------------------
def convert_matrix(m):
    """Unity Matrix4x4f (row/col fields eRC) -> right-handed column-major list."""
    rows = [[getattr(m, f"e{r}{c}") for c in range(4)] for r in range(4)]
    # S * M * S with S = diag(1, 1, -1, 1)
    sgn = [1, 1, -1, 1]
    rows = [[rows[r][c] * sgn[r] * sgn[c] for c in range(4)] for r in range(4)]
    return [round(rows[r][c], 7) for c in range(4) for r in range(4)]


def export_skinned(go_name):
    smr_tid = find_child(dude_tid, go_name)
    if not smr_tid:
        return None
    g = gos[transforms[smr_tid].m_GameObject.path_id]
    smr = None
    for comp in g.m_Component:
        co = objs.get(comp.component.path_id)
        if co and co.type.name == "SkinnedMeshRenderer":
            smr = co.read()
    if smr is None:
        return None
    mesh_pid = smr.m_Mesh.path_id
    m_obj = meshes_sa1.get(mesh_pid) or meshes_l1.get(mesh_pid)
    mesh = m_obj.read()
    h = MeshHandler(mesh)
    h.process()

    pos, nrm, uvs, sidx, swt = [], [], [], [], []
    bw = h.m_BoneWeights or []
    for i in range(h.m_VertexCount):
        x, y, z = h.m_Vertices[i][:3]
        pos += [round(x, 5), round(y, 5), round(-z, 5)]
        if h.m_Normals:
            nx, ny, nz = h.m_Normals[i][:3]
            nrm += [round(nx, 4), round(ny, 4), round(-nz, 4)]
        else:
            nrm += [0, 1, 0]
        if h.m_UV0:
            u, v = h.m_UV0[i][:2]
            uvs += [round(u, 5), round(v, 5)]
        else:
            uvs += [0, 0]
        if h.m_BoneWeights and i < len(h.m_BoneWeights):
            idxs = h.m_BoneIndices[i]
            wts = h.m_BoneWeights[i]
        else:
            idxs, wts = [0, 0, 0, 0], [1, 0, 0, 0]
        sidx += [int(v) for v in idxs]
        swt += [round(float(v), 5) for v in wts]

    idx = []
    for sm in h.get_triangles():
        for a, b, c in sm:
            idx += [int(a), int(c), int(b)]

    bone_names = []
    for bp in smr.m_Bones:
        bone_names.append(name_of(bp.path_id) if bp.path_id in transforms else None)

    bind_poses = [convert_matrix(m) for m in mesh.m_BindPose]
    print(f"   {go_name}: {h.m_VertexCount} verts, {len(idx)//3} tris, {len(bone_names)} bones")
    return {
        "vertexCount": h.m_VertexCount,
        "positions": pos,
        "normals": nrm,
        "uvs": uvs,
        "indices": idx,
        "skinIndex": sidx,
        "skinWeight": swt,
        "boneOrder": bone_names,
        "bindPoses": bind_poses,
    }


rig = {
    "bones": bones,
    "body": export_skinned("Body"),
    "eyes": export_skinned("Eyes"),
}

# Grip centres relative to the hand bones (for exact hand placement on the handle)
for side in ("Left", "Right"):
    hand = next((t for t in transforms if name_of(t) == f"mixamorig:{side}Hand"), None)
    gc = find_child(hand, f"{side}HandGripCenter") if hand else None
    if gc:
        p = transforms[gc].m_LocalPosition
        rig[f"{side.lower()}GripLocal"] = [round(p.x, 5), round(p.y, 5), round(-p.z, 5)]

with open(os.path.join(OUT_DIR, "dude_rig.json"), "w", encoding="utf-8") as f:
    json.dump(rig, f, separators=(",", ":"))
print("Saved public/extracted/dude_rig.json")


# ----------------------------------------------------------------------------------------
# 3. Hammer chain geometry in the Hub/slider frame
# ----------------------------------------------------------------------------------------
def quat_rotate_vec(q, v):
    vx, vy, vz = v
    qx, qy, qz, qw = q.x, q.y, q.z, q.w
    tx = 2.0 * (qy * vz - qz * vy)
    ty = 2.0 * (qz * vx - qx * vz)
    tz = 2.0 * (qx * vy - qy * vx)
    return (vx + qw * tx + (qy * tz - qz * ty),
            vy + qw * ty + (qz * tx - qx * tz),
            vz + qw * tz + (qx * ty - qy * tx))


def to_world(tid, p=(0.0, 0.0, 0.0)):
    cur = tid
    x, y, z = p
    while cur and cur in transforms:
        tr = transforms[cur]
        s = tr.m_LocalScale
        x, y, z = x * s.x, y * s.y, z * s.z
        x, y, z = quat_rotate_vec(tr.m_LocalRotation, (x, y, z))
        q = tr.m_LocalPosition
        x, y, z = x + q.x, y + q.y, z + q.z
        cur = tr.m_Father.path_id
    return (x, y, z)


def find_desc(tid, name):
    if name_of(tid) == name:
        return tid
    for c in transforms[tid].m_Children:
        if c.path_id in transforms:
            r = find_desc(c.path_id, name)
            if r:
                return r
    return None


hub = find_desc(player_root, "Hub")
handle = find_desc(player_root, "Handle")
tip = find_desc(player_root, "Tip")
hub_w = to_world(hub)
tip_w = to_world(tip)
handle_w = to_world(handle)
ang = math.atan2(tip_w[1] - hub_w[1], tip_w[0] - hub_w[0])
ax, ay = math.cos(ang), math.sin(ang)


def to_frame(p, origin):
    dx, dy = p[0] - origin[0], p[1] - origin[1]
    return [round(dx * ax + dy * ay, 4), round(-dx * ay + dy * ax, 4)]


tip_poly = None
for o in env_l1.objects:
    if o.type.name == "PolygonCollider2D":
        tt = o.read_typetree()
        if tt["m_GameObject"]["m_PathID"] == transforms[tip].m_GameObject.path_id:
            pts = tt["m_Points"]["m_Paths"][0]
            tip_poly = [to_frame(to_world(tip, (pt["x"], pt["y"], 0.0)), handle_w) for pt in pts]

grips = {}
for gname in ("GripCenterRight", "GripCenterLeft"):
    g_tid = find_desc(player_root, gname)
    if g_tid:
        grips[gname] = to_frame(to_world(g_tid), handle_w)

hammer = {
    "hubOffset": [round(hub_w[0] - (-44.28), 4), round(hub_w[1] - (-2.42), 4)],
    "handleToTip": to_frame(tip_w, handle_w),
    "initialTranslation": to_frame(handle_w, hub_w)[0],
    "tipPolygon": tip_poly,
    "grips": grips,
}
with open(os.path.join(OUT_DIR, "hammer_rig.json"), "w", encoding="utf-8") as f:
    json.dump(hammer, f, indent=1)
print("Saved public/extracted/hammer_rig.json:", json.dumps(hammer))
