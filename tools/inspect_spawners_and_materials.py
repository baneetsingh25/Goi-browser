"""
Inspects:
1. All 23 DebugSpawners in level1 (names and exact world coordinates)
2. Player/Pot, Player/dude, Player/Hammer local transforms, meshes, and textures
3. SoundMaterial enum values from Assembly-CSharp.dll or GroundCol components
"""

import os
import UnityPy

DATA_DIR = os.path.join("Getting.Over.It.with.Bennett.Foddy.v1.7", "GettingOverIt_Data")
env = UnityPy.load(
    os.path.join(DATA_DIR, "level1"),
    os.path.join(DATA_DIR, "sharedassets1.assets")
)

objs = {o.path_id: o for o in env.objects}
transforms = {o.path_id: o.read() for o in env.objects if o.type.name == "Transform"}
gos = {o.path_id: o.read() for o in env.objects if o.type.name == "GameObject"}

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

print("=== 23 DebugSpawners in level1 ===")
spawner_root = next(tid for tid, tr in transforms.items() if tr.m_Father.path_id == 0 and gos[tr.m_GameObject.path_id].m_Name == "DebugSpawners")
spawners = []
for c in transforms[spawner_root].m_Children:
    tid = c.path_id
    name = gos[transforms[tid].m_GameObject.path_id].m_Name
    wx, wy, wz = transform_point_to_world(tid)
    spawners.append((wy, wx, wz, name))

for wy, wx, wz, name in sorted(spawners):
    print(f"  {name:24s} -> pos=({wx:7.2f}, {wy:7.2f}, {wz:6.2f})")

print("\n=== LevelSpline Control Points (first 10 & last 5) ===")
spline_root = next(tid for tid, tr in transforms.items() if tr.m_Father.path_id == 0 and gos[tr.m_GameObject.path_id].m_Name == "LevelSpline")
pts = []
for c in transforms[spline_root].m_Children:
    tid = c.path_id
    name = gos[transforms[tid].m_GameObject.path_id].m_Name
    wx, wy, wz = transform_point_to_world(tid)
    pts.append((name, wx, wy, wz))
for p in pts[:10]:
    print(" ", p)
print("  ...")
for p in pts[-5:]:
    print(" ", p)
