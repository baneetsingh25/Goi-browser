"""
Inspects GettingOverIt_Data/level1 and sharedassets1.assets using UnityPy.
Lists all object types, top-level scene GameObjects, 2D Colliders, 2D Joints,
Rigidbody2Ds, Meshes, Textures, and AudioClips.
"""

import os
from collections import Counter
import UnityPy

DATA_DIR = os.path.join("Getting.Over.It.with.Bennett.Foddy.v1.7", "GettingOverIt_Data")
LEVEL1_PATH = os.path.join(DATA_DIR, "level1")

print(f"Loading {LEVEL1_PATH} ...")
env = UnityPy.load(LEVEL1_PATH)

type_counts = Counter()
game_objects = {}
transforms = {}
colliders_2d = []
joints_2d = []
rigidbodies_2d = []

for obj in env.objects:
    tname = obj.type.name
    type_counts[tname] += 1
    if tname == "GameObject":
        data = obj.read()
        game_objects[obj.path_id] = data.m_Name
    elif tname in ("PolygonCollider2D", "BoxCollider2D", "CircleCollider2D", "EdgeCollider2D"):
        colliders_2d.append((tname, obj.path_id))
    elif "Joint2D" in tname:
        joints_2d.append((tname, obj.path_id))
    elif tname == "Rigidbody2D":
        rigidbodies_2d.append((tname, obj.path_id))

print("\n=== Object Type Counts in level1 ===")
for k, v in type_counts.most_common(30):
    print(f"  {k:28s}: {v}")

print(f"\nTotal 2D Colliders in level1: {len(colliders_2d)}")
print(f"Total 2D Joints in level1: {joints_2d}")
print(f"Total Rigidbody2Ds in level1: {len(rigidbodies_2d)}")

# Find interesting GameObjects (Player, Pot, Hammer, Hub, Tip, Camera, etc.)
interesting = [
    name for name in set(game_objects.values())
    if any(k in name.lower() for k in ["player", "pot", "hammer", "handle", "tip", "hub", "diogenes", "dude", "cam", "tree", "rock", "oar", "anvil", "orange", "bucket"])
]
print("\n=== Key GameObjects in level1 ===")
for name in sorted(interesting)[:60]:
    print(" ", name)
