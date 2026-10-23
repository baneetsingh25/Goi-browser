import os
import shutil
import UnityPy
import json

DATA_DIR = r"c:\Users\JASPREET KAUR\OneDrive\Desktop\goi-browser\Getting.Over.It.with.Bennett.Foddy.v1.7\GettingOverIt_Data"

print("=== Checking level0 and sharedassets0.assets (Main Menu & Credits) ===")
env0 = UnityPy.load(
    os.path.join(DATA_DIR, "level0"),
    os.path.join(DATA_DIR, "sharedassets0.assets"),
    os.path.join(DATA_DIR, "resources.assets")
)

by_type = {}
for obj in env0.objects:
    t = obj.type.name
    by_type[t] = by_type.get(t, 0) + 1
print("level0 object counts:", by_type)

print("\n--- GameObjects in level0 ---")
for obj in env0.objects:
    if obj.type.name == "GameObject":
        d = obj.read()
        print(f"  GO[{obj.path_id}]: {d.m_Name}")

print("\n--- Textures in level0 / sharedassets0 ---")
for obj in env0.objects:
    if obj.type.name == "Texture2D":
        d = obj.read()
        print(f"  Tex[{obj.path_id}]: {d.m_Name} ({d.m_Width}x{d.m_Height})")

print("\n--- AudioClips in level0 / sharedassets0 ---")
for obj in env0.objects:
    if obj.type.name == "AudioClip":
        d = obj.read()
        print(f"  Audio[{obj.path_id}]: {d.m_Name}")

print("\n--- MonoBehaviours in level0 ---")
for obj in env0.objects:
    if obj.type.name == "MonoBehaviour":
        try:
            d = obj.read()
            script_name = ""
            if hasattr(d, "m_Script") and d.m_Script:
                s = d.m_Script.read()
                script_name = getattr(s, "m_Name", "")
            tree = obj.read_typetree()
            keys = [k for k in tree.keys() if not k.startswith("m_")]
            print(f"  MB[{obj.path_id}] script={script_name} keys={keys}")
            if script_name in ("Loader", "Credits", "SettingsManager", " Narrator", "Narrator"):
                print("   ->", json.dumps({k: tree[k] for k in keys}, default=str)[:500])
        except Exception as e:
            pass
