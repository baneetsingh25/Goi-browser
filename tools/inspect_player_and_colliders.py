"""
Inspects the exact Player Rigidbody2D / Joint2D hierarchy and all 327 2D colliders
in GettingOverIt_Data/level1 + sharedassets1.assets.
"""

import os
import math
import UnityPy

DATA_DIR = os.path.join("Getting.Over.It.with.Bennett.Foddy.v1.7", "GettingOverIt_Data")
env = UnityPy.load(
    os.path.join(DATA_DIR, "level1"),
    os.path.join(DATA_DIR, "sharedassets1.assets"),
    os.path.join(DATA_DIR, "resources.assets")
)

objects_by_id = {obj.path_id: obj for obj in env.objects}

# Build Transform hierarchy to compute exact world-space matrices
transforms = {}
game_objects = {}

for obj in env.objects:
    if obj.type.name == "Transform":
        transforms[obj.path_id] = obj.read()
    elif obj.type.name == "GameObject":
        game_objects[obj.path_id] = obj.read()

# Map GameObject path_id -> Transform path_id
go_to_transform = {}
for tid, tr in transforms.items():
    go_id = tr.m_GameObject.path_id
    go_to_transform[go_id] = tid

def get_go_name(go_id):
    go = game_objects.get(go_id)
    return go.m_Name if go else f"GO_{go_id}"

def quat_to_euler_z(q):
    # Z rotation from quaternion in 2D X-Y plane
    siny_cosp = 2.0 * (q.w * q.z + q.x * q.y)
    cosy_cosp = 1.0 - 2.0 * (q.y * q.y + q.z * q.z)
    return math.atan2(siny_cosp, cosy_cosp)

def quat_rotate_vec(q, v):
    # Rotate 3D vector v=(x,y,z) by quaternion q
    vx, vy, vz = v
    qx, qy, qz, qw = q.x, q.y, q.z, q.w
    # t = 2 * cross(q.xyz, v)
    tx = 2.0 * (qy * vz - qz * vy)
    ty = 2.0 * (qz * vx - qx * vz)
    tz = 2.0 * (qx * vy - qy * vx)
    # v' = v + qw * t + cross(q.xyz, t)
    rx = vx + qw * tx + (qy * tz - qz * ty)
    ry = vy + qw * ty + (qz * tx - qx * tz)
    rz = vz + qw * tz + (qx * ty - qy * tx)
    return (rx, ry, rz)

def get_world_path(tid):
    names = []
    cur = tid
    while cur and cur in transforms:
        tr = transforms[cur]
        names.append(get_go_name(tr.m_GameObject.path_id))
        cur = tr.m_Father.path_id
    return "/".join(reversed(names))

def transform_point_to_world(tid, px, py, pz=0.0):
    cur = tid
    x, y, z = px, py, pz
    while cur and cur in transforms:
        tr = transforms[cur]
        # Scale
        s = tr.m_LocalScale
        x *= s.x
        y *= s.y
        z *= s.z
        # Rotate
        x, y, z = quat_rotate_vec(tr.m_LocalRotation, (x, y, z))
        # Translate
        p = tr.m_LocalPosition
        x += p.x
        y += p.y
        z += p.z
        cur = tr.m_Father.path_id
    return (x, y, z)

print("=== 16 Rigidbody2D Objects in level1 ===")
for obj in env.objects:
    if obj.type.name == "Rigidbody2D":
        rb = obj.read()
        go_id = rb.m_GameObject.path_id
        tid = go_to_transform.get(go_id)
        wx, wy, wz = transform_point_to_world(tid, 0, 0, 0) if tid else (0, 0, 0)
        tree = obj.read_typetree()
        print(
            f"  RB2D [{obj.path_id}] GO='{get_go_name(go_id)}' path='{get_world_path(tid)}' "
            f"pos=({wx:.3f}, {wy:.3f}, {wz:.3f}) bodyType={tree.get('m_BodyType')} "
            f"mass={tree.get('m_Mass')} linDrag={tree.get('m_LinearDrag')} angDrag={tree.get('m_AngularDrag')} "
            f"grav={tree.get('m_GravityScale')} constraints={tree.get('m_Constraints')}"
        )

print("\n=== Joint2D Objects in level1 ===")
for obj in env.objects:
    if "Joint2D" in obj.type.name:
        tree = obj.read_typetree()
        go_id = tree["m_GameObject"]["m_PathID"]
        conn_id = tree["m_ConnectedRigidBody"]["m_PathID"]
        print(f"  {obj.type.name} [{obj.path_id}] on GO='{get_go_name(go_id)}' -> connected RB2D={conn_id}")
        for k, v in tree.items():
            if k not in ("m_GameObject", "m_CorrespondingSourceObject", "m_PrefabInstance", "m_PrefabAsset"):
                print(f"      {k}: {v}")
