"""
Inspects all 327 2D Colliders in level1:
- World-space bounds (minX, maxX, minY, maxY)
- GameObject names & parent hierarchies
- Attached GroundCol (color + SoundMaterial)
"""

import os
import math
import UnityPy

DATA_DIR = os.path.join("Getting.Over.It.with.Bennett.Foddy.v1.7", "GettingOverIt_Data")
env = UnityPy.load(
    os.path.join(DATA_DIR, "level1"),
    os.path.join(DATA_DIR, "sharedassets1.assets")
)

transforms = {}
game_objects = {}
phys_mats = {}

for obj in env.objects:
    t = obj.type.name
    if t == "Transform":
        transforms[obj.path_id] = obj.read()
    elif t == "GameObject":
        game_objects[obj.path_id] = obj.read()
    elif t == "PhysicsMaterial2D":
        phys_mats[obj.path_id] = obj.read_typetree()

go_to_transform = {tr.m_GameObject.path_id: tid for tid, tr in transforms.items()}

def get_go_active(go_id):
    cur = go_to_transform.get(go_id)
    while cur and cur in transforms:
        tr = transforms[cur]
        go = game_objects.get(tr.m_GameObject.path_id)
        if go and not getattr(go, "m_IsActive", 1):
            return False
        cur = tr.m_Father.path_id
    return True

def get_path(go_id):
    tid = go_to_transform.get(go_id)
    names = []
    cur = tid
    while cur and cur in transforms:
        tr = transforms[cur]
        go = game_objects.get(tr.m_GameObject.path_id)
        names.append(go.m_Name if go else "?")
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

def transform_point_to_world(tid, px, py, pz=0.0):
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

min_x, max_x = 1e9, -1e9
min_y, max_y = 1e9, -1e9
active_colliders = []

for obj in env.objects:
    if obj.type.name in ("PolygonCollider2D", "CircleCollider2D", "BoxCollider2D", "EdgeCollider2D"):
        tree = obj.read_typetree()
        if not tree.get("m_Enabled", 1):
            continue
        go_id = tree["m_GameObject"]["m_PathID"]
        if not get_go_active(go_id):
            continue
        path = get_path(go_id)
        tid = go_to_transform.get(go_id)
        wx, wy, wz = transform_point_to_world(tid, 0, 0, 0)
        if not path.startswith("Player") and not path.startswith("Cursor"):
            min_x = min(min_x, wx)
            max_x = max(max_x, wx)
            min_y = min(min_y, wy)
            max_y = max(max_y, wy)
        active_colliders.append((wy, wx, obj.type.name, path, tree.get("m_IsTrigger", 0)))

active_colliders.sort()
print(f"Total active enabled 2D colliders: {len(active_colliders)}")
print(f"World X range: [{min_x:.2f}, {max_x:.2f}]")
print(f"World Y range: [{min_y:.2f}, {max_y:.2f}]")

print("\n=== Sample Colliders from Bottom to Top of the Mountain ===")
step = max(1, len(active_colliders) // 45)
for i in range(0, len(active_colliders), step):
    wy, wx, tname, path, trig = active_colliders[i]
    print(f"  Y={wy:7.2f}  X={wx:7.2f}  {tname:18s} trig={trig}  {path}")
