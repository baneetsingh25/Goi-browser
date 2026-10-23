"""
Inspects the exact Transform chain and Materials/Textures of:
- Player (root at -44.28, -2.42, 0)
- Player/Pot/Mesh (Mesh[2330])
- Player/dude/Body (Mesh[2364])
- Player/dude/Eyes (Mesh[2354])
- Player/Hub/Slider/Handle/PoleMiddle/climbinghammer_remap/RetopoGroup1 (Mesh[2310])
- Player/handle/Mesh (Mesh[2304])
"""

import os
import UnityPy
from UnityPy.helpers.MeshHelper import MeshHandler

DATA_DIR = os.path.join("Getting.Over.It.with.Bennett.Foddy.v1.7", "GettingOverIt_Data")
env_l1 = UnityPy.load(os.path.join(DATA_DIR, "level1"))
env_all = UnityPy.load(
    os.path.join(DATA_DIR, "level1"),
    os.path.join(DATA_DIR, "sharedassets1.assets"),
    os.path.join(DATA_DIR, "resources.assets")
)

objs_l1 = {o.path_id: o for o in env_l1.objects}
transforms = {o.path_id: o.read() for o in env_l1.objects if o.type.name == "Transform"}
gos = {o.path_id: o.read() for o in env_l1.objects if o.type.name == "GameObject"}
meshes = {o.path_id: o for o in env_all.objects if o.type.name == "Mesh"}
materials = {o.path_id: o for o in env_all.objects if o.type.name == "Material"}
textures = {o.path_id: o for o in env_all.objects if o.type.name == "Texture2D"}

def get_path(tid):
    names = []
    cur = tid
    while cur and cur in transforms:
        tr = transforms[cur]
        names.append(gos[tr.m_GameObject.path_id].m_Name)
        cur = tr.m_Father.path_id
    return "/".join(reversed(names))

def quat_rotate_vec(q, v):
    vx, vy, vz = v
    qx, qy, qz, qw = q.x, q.y, q.z, q.w
    tx = 2.0 * (qy * vz - qz * vy)
    ty = 2.0 * (qz * vx - qx * vz)
    tz = 2.0 * (qx * vy - qy * vx)
    rx = vx + qw * tx + (qy * tz - qz * ty)
    ry = vy + qw * ty + (qz * tx - qx * tz)
    rz = vz + qw * tz + (qx * ty - qy * tx)
    return (rx, ry, rz)

def transform_point_to_world(tid, px=0.0, py=0.0, pz=0.0):
    cur = tid
    x, y, z = px, py, pz
    while cur and cur in transforms:
        tr = transforms[cur]
        s = tr.m_LocalScale
        x *= s.x
        y *= s.y
        z *= s.z
        x, y, z = quat_rotate_vec(tr.m_LocalRotation, (x, y, z))
        p = tr.m_LocalPosition
        x += p.x
        y += p.y
        z += p.z
        cur = tr.m_Father.path_id
    return (x, y, z)

for tid, tr in transforms.items():
    path = get_path(tid)
    if path in (
        "Player",
        "Player/Pot",
        "Player/Pot/Mesh",
        "Player/dude",
        "Player/dude/Body",
        "Player/dude/Eyes",
        "Player/Hub",
        "Player/Hub/Slider",
        "Player/Hub/Slider/Handle",
        "Player/Hub/Slider/Handle/PoleMiddle",
        "Player/Hub/Slider/Handle/PoleMiddle/Tip",
        "Player/Hub/Slider/Handle/PoleMiddle/climbinghammer_remap",
        "Player/Hub/Slider/Handle/PoleMiddle/climbinghammer_remap/RetopoGroup1",
        "Player/handle/Mesh"
    ):
        wx, wy, wz = transform_point_to_world(tid)
        print(f"{path:72s} world=({wx:.3f}, {wy:.3f}, {wz:.3f}) localPos=({tr.m_LocalPosition.x:.3f}, {tr.m_LocalPosition.y:.3f}, {tr.m_LocalPosition.z:.3f}) scale=({tr.m_LocalScale.x:.3f}, {tr.m_LocalScale.y:.3f}, {tr.m_LocalScale.z:.3f})")
        g = gos[tr.m_GameObject.path_id]
        for comp in g.m_Component:
            co = objs_l1.get(comp.component.path_id)
            if co and co.type.name in ("MeshRenderer", "SkinnedMeshRenderer"):
                tt = co.read_typetree()
                mats = tt.get("m_Materials", [])
                for mref in mats:
                    mpid = mref["m_PathID"]
                    if mpid in materials:
                        mtt = materials[mpid].read_typetree()
                        print(f"    Mat[{mpid}] = {mtt.get('m_Name')}")
                        tex_envs = mtt.get("m_SavedProperties", {}).get("m_TexEnvs", [])
                        for te in tex_envs:
                            tname = te[0]
                            tpid = te[1]["m_Texture"]["m_PathID"]
                            if tpid in textures:
                                to = textures[tpid].read()
                                print(f"       Tex {tname} -> [{tpid}] {to.m_Name} ({to.m_Width}x{to.m_Height})")
