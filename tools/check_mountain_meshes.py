"""
Checks the exact vertex & triangle counts of:
1. All MeshFilters under Mountain (GO[4582]) and Props (GO[3495])
2. How static-batched submeshes map to Combined Mesh (root: scene) vs standalone Meshes
3. GroundCol raw byte layout (groundCol RGB + SoundMaterial enum)
"""

import os
import struct
import UnityPy

DATA_DIR = os.path.join("Getting.Over.It.with.Bennett.Foddy.v1.7", "GettingOverIt_Data")
env = UnityPy.load(
    os.path.join(DATA_DIR, "level1"),
    os.path.join(DATA_DIR, "sharedassets1.assets"),
    os.path.join(DATA_DIR, "globalgamemanagers.assets")
)

objs = {o.path_id: o for o in env.objects}
transforms = {o.path_id: o.read() for o in env.objects if o.type.name == "Transform"}
gos = {o.path_id: o.read() for o in env.objects if o.type.name == "GameObject"}
scripts = {o.path_id: o.read().m_Name for o in env.objects if o.type.name == "MonoScript"}

# 1. Inspect GroundCol raw bytes
ground_cols = {}
for o in env.objects:
    if o.type.name == "MonoBehaviour":
        raw = o.get_raw_data()
        # In Unity 2020.3: m_GameObject (fileID:int32, pathID:int64 = 12B), m_Enabled (4B), m_Script (fileID:int32, pathID:int64 = 12B), m_Name (int32 len + aligned chars)
        if len(raw) == 52:
            go_file, go_path, enabled, sc_file, sc_path, name_len = struct.unpack("<iqiiqi", raw[:32])
            if scripts.get(sc_path) == "GroundCol":
                r, g, b, a, mat_enum = struct.unpack("<ffffi", raw[32:52])
                ground_cols[go_path] = ((r, g, b, a), mat_enum)

print(f"Extracted {len(ground_cols)} GroundCol components! Sample 10:")
for gid, (col, mat_enum) in list(ground_cols.items())[:10]:
    gname = gos[gid].m_Name if gid in gos else str(gid)
    print(f"  GO='{gname:35s}' color=({col[0]:.2f}, {col[1]:.2f}, {col[2]:.2f}) soundMat={mat_enum}")
