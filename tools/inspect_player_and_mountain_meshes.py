"""
Inspects the 3D Meshes on:
1. The Player hierarchy (Player, Pot, dude, Hub, Slider, Handle, PoleMiddle, Tip)
2. The 315 Collider2D GameObjects (and their children)
3. The Combined Meshes in level1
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
mesh_filters = {}
mesh_renderers = {}
skinned_renderers = {}
meshes = {}

for obj in env.objects:
    t = obj.type.name
    if t == "Transform":
        transforms[obj.path_id] = obj.read()
    elif t == "GameObject":
        game_objects[obj.path_id] = obj.read()
    elif t == "MeshFilter":
        mesh_filters[obj.path_id] = obj.read_typetree()
    elif t == "MeshRenderer":
        mesh_renderers[obj.path_id] = obj.read_typetree()
    elif t == "SkinnedMeshRenderer":
        skinned_renderers[obj.path_id] = obj.read_typetree()
    elif t == "Mesh":
        meshes[obj.path_id] = obj

go_to_transform = {tr.m_GameObject.path_id: tid for tid, tr in transforms.items()}
go_to_mf = {mf["m_GameObject"]["m_PathID"]: mf for mf in mesh_filters.values()}
go_to_mr = {mr["m_GameObject"]["m_PathID"]: mr for mr in mesh_renderers.values()}
go_to_smr = {smr["m_GameObject"]["m_PathID"]: smr for smr in skinned_renderers.values()}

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

print("=== Player Hierarchy Meshes & SkinnedMeshes ===")
for go_id, go in game_objects.items():
    path = get_path(go_id)
    if path.startswith("Player"):
        mf = go_to_mf.get(go_id)
        mr = go_to_mr.get(go_id)
        smr = go_to_smr.get(go_id)
        if mf or smr:
            mesh_id = (mf["m_Mesh"]["m_PathID"] if mf else smr["m_Mesh"]["m_PathID"])
            m_obj = meshes.get(mesh_id)
            m_name = m_obj.read().m_Name if m_obj else "None"
            sb = mr.get("m_StaticBatchInfo", {}) if mr else {}
            print(f"  {path:55s} -> Mesh[{mesh_id}]='{m_name}' staticBatch={sb}")

print("\n=== All 9 SkinnedMeshRenderers in level1 ===")
for smr in skinned_renderers.values():
    go_id = smr["m_GameObject"]["m_PathID"]
    mesh_id = smr["m_Mesh"]["m_PathID"]
    m_obj = meshes.get(mesh_id)
    m_name = m_obj.read().m_Name if m_obj else "None"
    print(f"  {get_path(go_id):55s} -> Mesh[{mesh_id}]='{m_name}'")
