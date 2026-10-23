"""
Inspects:
1. All Collider2D components attached to Player / Hub / Slider / Handle / PoleMiddle / Tip
2. Total vertex count & bounds of all 327 Collider2D components in level1
3. Mesh and Texture summary in level1 + sharedassets1.assets
"""

import os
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
        tree = obj.read_typetree()
        phys_mats[obj.path_id] = tree

print("=== PhysicsMaterial2D Assets ===")
for pid, pm in phys_mats.items():
    print(f"  [{pid}] {pm.get('m_Name')}: friction={pm.get('friction')}, bounciness={pm.get('bounciness')}")

go_to_transform = {tr.m_GameObject.path_id: tid for tid, tr in transforms.items()}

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

print("\n=== Player Hierarchy Colliders ===")
for obj in env.objects:
    if obj.type.name in ("PolygonCollider2D", "CircleCollider2D", "BoxCollider2D", "EdgeCollider2D"):
        tree = obj.read_typetree()
        go_id = tree["m_GameObject"]["m_PathID"]
        path = get_path(go_id)
        if any(p in path for p in ["Player", "Cursor", "Pot", "Tip", "Handle"]):
            mat_id = tree.get("m_Material", {}).get("m_PathID", 0)
            mat_info = phys_mats.get(mat_id, {})
            print(f"  {obj.type.name} [{obj.path_id}] on '{path}' enabled={tree.get('m_Enabled')} isTrigger={tree.get('m_IsTrigger')} mat={mat_info.get('m_Name')} (friction={mat_info.get('friction')})")
            if obj.type.name == "CircleCollider2D":
                print(f"    radius={tree.get('m_Radius')} offset={tree.get('m_Offset')}")
            elif obj.type.name == "BoxCollider2D":
                print(f"    size={tree.get('m_Size')} offset={tree.get('m_Offset')}")
            elif obj.type.name == "PolygonCollider2D":
                paths = tree.get("m_Points", {}).get("m_Paths", [])
                print(f"    offset={tree.get('m_Offset')} paths={len(paths)} pts={[len(p) for p in paths]}")
                for p in paths:
                    print("     ", [( round(pt['x'], 3), round(pt['y'], 3) ) for pt in p[:12]])
