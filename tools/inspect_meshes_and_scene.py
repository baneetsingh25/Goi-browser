"""
Inspects the Meshes, MeshRenderers, SkinnedMeshRenderers, Materials, Textures,
and AudioClips in level1 + sharedassets1.assets.
"""

import os
from collections import Counter
import UnityPy

DATA_DIR = os.path.join("Getting.Over.It.with.Bennett.Foddy.v1.7", "GettingOverIt_Data")
env = UnityPy.load(
    os.path.join(DATA_DIR, "level1"),
    os.path.join(DATA_DIR, "sharedassets1.assets")
)

meshes = {}
textures = {}
materials = {}
audioclips = []
skinned_renderers = []
mesh_filters = 0
static_batched = 0

for obj in env.objects:
    t = obj.type.name
    if t == "Mesh":
        m = obj.read()
        meshes[obj.path_id] = m.m_Name
    elif t == "Texture2D":
        tex = obj.read()
        textures[obj.path_id] = (tex.m_Name, tex.m_Width, tex.m_Height)
    elif t == "Material":
        mat = obj.read()
        materials[obj.path_id] = mat.m_Name
    elif t == "AudioClip":
        ac = obj.read()
        audioclips.append((obj.path_id, ac.m_Name))
    elif t == "SkinnedMeshRenderer":
        skinned_renderers.append(obj.path_id)
    elif t == "MeshRenderer":
        mr = obj.read_typetree()
        sb = mr.get("m_StaticBatchInfo", {})
        if sb.get("subMeshCount", 0) > 0:
            static_batched += 1

print(f"Total Meshes: {len(meshes)}")
print(f"Total Textures: {len(textures)}")
print(f"Total Materials: {len(materials)}")
print(f"Total AudioClips: {len(audioclips)}")
print(f"Total SkinnedMeshRenderers: {len(skinned_renderers)}")
print(f"Static-batched MeshRenderers: {static_batched}")

combined_meshes = [name for name in meshes.values() if "Combined" in name]
print(f"Combined Meshes count: {len(combined_meshes)} -> {combined_meshes[:10]}")

print("\n=== Sample Non-Combined Meshes (first 50) ===")
non_comb = sorted(set(name for name in meshes.values() if "Combined" not in name))
print(" ", non_comb[:50])

print("\n=== Sample AudioClips (first 40) ===")
for pid, name in sorted(audioclips, key=lambda x: x[1])[:40]:
    print(f"  [{pid}] {name}")
