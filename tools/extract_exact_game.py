"""
Extracts the exact Getting Over It with Bennett Foddy (v1.7) level colliders,
3D mountain & prop meshes, 3D player/pot/hammer meshes, PBR textures,
23 official DebugSpawners, 119 LevelSpline points, and WAV audio clips
from GettingOverIt_Data/ into public/extracted/.
"""

import os
import json
import math
import struct
import UnityPy
from UnityPy.helpers.MeshHelper import MeshHandler

DATA_DIR = os.path.join("Getting.Over.It.with.Bennett.Foddy.v1.7", "GettingOverIt_Data")
OUT_DIR = os.path.join("public", "extracted")
TEX_DIR = os.path.join(OUT_DIR, "textures")
AUDIO_DIR = os.path.join(OUT_DIR, "audio")

os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(TEX_DIR, exist_ok=True)
os.makedirs(AUDIO_DIR, exist_ok=True)

print("1. Loading Unity archives (level1, sharedassets1.assets, globalgamemanagers.assets)...")
env_l1 = UnityPy.load(os.path.join(DATA_DIR, "level1"))
env_sa1 = UnityPy.load(os.path.join(DATA_DIR, "sharedassets1.assets"))
env_res = UnityPy.load(os.path.join(DATA_DIR, "resources.assets"))
env_ggm = UnityPy.load(os.path.join(DATA_DIR, "globalgamemanagers.assets"))

objs_l1 = {o.path_id: o for o in env_l1.objects}
transforms = {o.path_id: o.read() for o in env_l1.objects if o.type.name == "Transform"}
gos = {o.path_id: o.read() for o in env_l1.objects if o.type.name == "GameObject"}
go_to_tr = {tr.m_GameObject.path_id: tid for tid, tr in transforms.items()}

scripts = {o.path_id: o.read().m_Name for o in env_ggm.objects if o.type.name == "MonoScript"}

# Index Meshes, Materials, PhysicsMaterial2D, Textures across level1, sharedassets1, resources
meshes_l1 = {o.path_id: o for o in env_l1.objects if o.type.name == "Mesh"}
meshes_sa1 = {o.path_id: o for o in env_sa1.objects if o.type.name == "Mesh"}
materials_sa1 = {o.path_id: o for o in env_res.objects if o.type.name == "Material"}
materials_sa1.update({o.path_id: o for o in env_sa1.objects if o.type.name == "Material"})
textures_sa1 = {o.path_id: o for o in env_res.objects if o.type.name == "Texture2D"}
textures_sa1.update({o.path_id: o for o in env_sa1.objects if o.type.name == "Texture2D"})
phys_mats = {o.path_id: o.read_typetree() for o in env_sa1.objects if o.type.name == "PhysicsMaterial2D"}

SOUND_MAT_NAMES = {
    0: "rock",
    1: "wood",
    2: "metal",
    3: "plastic",
    4: "furniture",
    5: "snow",
    6: "cardboard",
    7: "none",
    8: "snake",
    9: "solidmetal"
}

# Extract GroundCol components (groundCol RGB + SoundMaterial enum)
ground_cols = {}
for o in env_l1.objects:
    if o.type.name == "MonoBehaviour":
        raw = o.get_raw_data()
        if len(raw) == 52:
            go_file, go_path, enabled, sc_file, sc_path, name_len = struct.unpack("<iqiiqi", raw[:32])
            if scripts.get(sc_path) == "GroundCol":
                r, g, b, a, mat_enum = struct.unpack("<ffffi", raw[32:52])
                ground_cols[go_path] = {
                    "color": [round(r, 3), round(g, 3), round(b, 3)],
                    "soundMaterial": SOUND_MAT_NAMES.get(mat_enum, "rock")
                }

print(f"   Loaded {len(transforms)} transforms, {len(ground_cols)} GroundCol components.")

# Transform math helpers
def quat_mul(q1, q2):
    x1, y1, z1, w1 = q1
    x2, y2, z2, w2 = q2
    return (
        w1 * x2 + x1 * w2 + y1 * z2 - z1 * y2,
        w1 * y2 - x1 * z2 + y1 * w2 + z1 * x2,
        w1 * z2 + x1 * y2 - y1 * x2 + z1 * w2,
        w1 * w2 - x1 * x2 - y1 * y2 - z1 * z2
    )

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

def transform_normal_to_world(tid, nx=0.0, ny=1.0, nz=0.0):
    cur = tid
    x, y, z = nx, ny, nz
    while cur and cur in transforms:
        tr = transforms[cur]
        s = tr.m_LocalScale
        if abs(s.x) > 1e-6: x /= s.x
        if abs(s.y) > 1e-6: y /= s.y
        if abs(s.z) > 1e-6: z /= s.z
        x, y, z = quat_rotate_vec(tr.m_LocalRotation, (x, y, z))
        cur = tr.m_Father.path_id
    length = math.sqrt(x * x + y * y + z * z)
    if length > 1e-6:
        return (x / length, y / length, z / length)
    return (0.0, 1.0, 0.0)

def is_go_active(go_id):
    cur = go_to_tr.get(go_id)
    while cur and cur in transforms:
        tr = transforms[cur]
        go = gos.get(tr.m_GameObject.path_id)
        if go and not getattr(go, "m_IsActive", 1):
            return False
        cur = tr.m_Father.path_id
    return True

def get_path(tid):
    names = []
    cur = tid
    while cur and cur in transforms:
        tr = transforms[cur]
        go = gos.get(tr.m_GameObject.path_id)
        names.append(go.m_Name if go else "?")
        cur = tr.m_Father.path_id
    return "/".join(reversed(names))

# ==============================================================================
# 2. Extract All 2D Level Colliders, Spawners, Spline & Player Colliders
# ==============================================================================
print("2. Extracting all 2D colliders, 23 DebugSpawners, and LevelSpline...")

level_colliders = []
player_colliders = {}

for o in env_l1.objects:
    tname = o.type.name
    if tname not in ("PolygonCollider2D", "CircleCollider2D", "BoxCollider2D", "EdgeCollider2D"):
        continue
    tree = o.read_typetree()
    if not tree.get("m_Enabled", 1):
        continue
    is_trigger = bool(tree.get("m_IsTrigger", 0))
    go_id = tree["m_GameObject"]["m_PathID"]
    if not is_go_active(go_id):
        continue

    tid = go_to_tr.get(go_id)
    path = get_path(tid)
    go_name = gos[go_id].m_Name

    mat_id = tree.get("m_Material", {}).get("m_PathID", 0)
    pm = phys_mats.get(mat_id, {})
    friction = pm.get("friction", 0.65)
    bounciness = pm.get("bounciness", 0.0)

    offset = tree.get("m_Offset", {"x": 0.0, "y": 0.0})
    ox, oy = offset.get("x", 0.0), offset.get("y", 0.0)

    # Handle Player Colliders separately (in local Player/Tip coordinates)
    if path.startswith("Player"):
        if not is_trigger and tname == "PolygonCollider2D":
            raw_paths = tree.get("m_Points", {}).get("m_Paths", [])
            if raw_paths:
                pts = [[round(pt["x"] + ox, 4), round(pt["y"] + oy, 4)] for pt in raw_paths[0]]
                player_colliders[path] = {
                    "points": pts,
                    "friction": round(friction, 3)
                }
        continue

    if path.startswith("Cursor") or is_trigger:
        continue

    gcol = ground_cols.get(go_id, {"color": [0.55, 0.52, 0.48], "soundMaterial": "rock"})

    if tname == "PolygonCollider2D":
        raw_paths = tree.get("m_Points", {}).get("m_Paths", [])
        world_paths = []
        min_x, min_y, max_x, max_y = 1e9, 1e9, -1e9, -1e9
        for rp in raw_paths:
            if len(rp) < 3:
                continue
            wpts = []
            for pt in rp:
                wx, wy, _ = transform_point_to_world(tid, pt["x"] + ox, pt["y"] + oy, 0.0)
                wpts.append([round(wx, 3), round(wy, 3)])
                if wx < min_x: min_x = wx
                if wx > max_x: max_x = wx
                if wy < min_y: min_y = wy
                if wy > max_y: max_y = wy
            world_paths.append(wpts)

        if world_paths:
            level_colliders.append({
                "id": o.path_id,
                "name": go_name,
                "path": path,
                "type": "polygon",
                "paths": world_paths,
                "aabb": [round(min_x, 2), round(min_y, 2), round(max_x, 2), round(max_y, 2)],
                "friction": round(friction, 3),
                "sound": gcol["soundMaterial"],
                "color": gcol["color"]
            })

    elif tname == "CircleCollider2D":
        r = tree.get("m_Radius", 0.5)
        cx, cy, _ = transform_point_to_world(tid, ox, oy, 0.0)
        px_edge, py_edge, _ = transform_point_to_world(tid, ox + r, oy, 0.0)
        world_r = math.hypot(px_edge - cx, py_edge - cy)
        level_colliders.append({
            "id": o.path_id,
            "name": go_name,
            "path": path,
            "type": "circle",
            "center": [round(cx, 3), round(cy, 3)],
            "radius": round(world_r, 3),
            "aabb": [round(cx - world_r, 2), round(cy - world_r, 2), round(cx + world_r, 2), round(cy + world_r, 2)],
            "friction": round(friction, 3),
            "sound": gcol["soundMaterial"],
            "color": gcol["color"]
        })

    elif tname == "BoxCollider2D":
        sz = tree.get("m_Size", {"x": 1.0, "y": 1.0})
        hx, hy = sz["x"] * 0.5, sz["y"] * 0.5
        corners_local = [
            (ox - hx, oy - hy),
            (ox + hx, oy - hy),
            (ox + hx, oy + hy),
            (ox - hx, oy + hy)
        ]
        wpts = []
        min_x, min_y, max_x, max_y = 1e9, 1e9, -1e9, -1e9
        for lx, ly in corners_local:
            wx, wy, _ = transform_point_to_world(tid, lx, ly, 0.0)
            wpts.append([round(wx, 3), round(wy, 3)])
            if wx < min_x: min_x = wx
            if wx > max_x: max_x = wx
            if wy < min_y: min_y = wy
            if wy > max_y: max_y = wy

        level_colliders.append({
            "id": o.path_id,
            "name": go_name,
            "path": path,
            "type": "polygon",
            "paths": [wpts],
            "aabb": [round(min_x, 2), round(min_y, 2), round(max_x, 2), round(max_y, 2)],
            "friction": round(friction, 3),
            "sound": gcol["soundMaterial"],
            "color": gcol["color"]
        })

# Extract 23 Official DebugSpawners
SPAWN_LABELS = {
    "Spawn01": "1. Starting Dead Tree",
    "Spawn02": "2. Devil's Chimney Base",
    "Spawn03": "3. The Giant Oar",
    "Spawn04": "4. Grill & Barrels",
    "Spawn05": "5. Construction Site",
    "Spawn06": "6. Steel I-Beams & Lamps",
    "Spawn07": "7. Corrugated Roof & Crane",
    "Spawn08": "8. Playground & Slide",
    "Spawn09": "9. Pogo Terrace",
    "Spawn10": "10. Cardboard Boxes & Mouth",
    "Spawn11": "11. Furniture Land Base",
    "Spawn13": "12. The Orange Table",
    "Spawn12": "13. Upper Furniture Cliff",
    "Spawn14": "14. Hat & Bat Cliffside",
    "Spawn15": "15. St. Marie Church Roof",
    "Spawn16": "16. Snow Hat & Present",
    "Spawn17": "17. The Anvil Ledge",
    "Spawn18": "18. The Hanging Bucket",
    "Spawn19": "19. The Giant Snake Ride",
    "Spawn20": "20. Ice Mountain Slope",
    "Spawn21": "21. Shopping Cart & Tower Base",
    "Spawn22": "22. Radio Tower Summit",
    "Spawn23": "23. Outer Space & Asteroids"
}

spawner_root = next(tid for tid, tr in transforms.items() if tr.m_Father.path_id == 0 and gos[tr.m_GameObject.path_id].m_Name == "DebugSpawners")
spawners = []
for c in transforms[spawner_root].m_Children:
    tid = c.path_id
    name = gos[transforms[tid].m_GameObject.path_id].m_Name
    wx, wy, _ = transform_point_to_world(tid)
    spawners.append({
        "id": name,
        "label": SPAWN_LABELS.get(name, name),
        "x": round(wx, 3),
        "y": round(wy, 3)
    })
spawners.sort(key=lambda s: (s["y"], s["x"]))

# Extract LevelSpline
spline_root = next(tid for tid, tr in transforms.items() if tr.m_Father.path_id == 0 and gos[tr.m_GameObject.path_id].m_Name == "LevelSpline")
spline_pts = []
for c in transforms[spline_root].m_Children:
    wx, wy, wz = transform_point_to_world(c.path_id)
    spline_pts.append([round(wx, 2), round(wy, 2)])

level_json_path = os.path.join(OUT_DIR, "level_data.json")
with open(level_json_path, "w", encoding="utf-8") as f:
    json.dump({
        "playerSpawn": [-44.28, -2.42],
        "hubOffset": [0.034, 0.353],
        "playerColliders": player_colliders,
        "spawners": spawners,
        "spline": spline_pts,
        "colliders": level_colliders
    }, f)

print(f"   Saved {len(level_colliders)} level colliders and {len(spawners)} spawners to {level_json_path}.")

# ==============================================================================
# 3. Export Player Textures & 3D Meshes (Pot, Diogenes Body/Eyes, Hammer, Handle)
# ==============================================================================
print("3. Exporting Player PBR textures and 3D meshes (Pot, Diogenes, Hammer, Handle)...")

PLAYER_TEXTURES_TO_EXPORT = {
    140: "pot_albedo.png",
    200: "pot_gold_albedo.png",
    152: "pot_normal.png",
    1802: "dude_diffuse.png",
    2063: "dude_normal.png",
    1891: "hammer_albedo.png",
    1361: "hammer_normal.png",
    1562: "handle_albedo.png"
}

for tpid, fname in PLAYER_TEXTURES_TO_EXPORT.items():
    if tpid in textures_sa1:
        try:
            img = textures_sa1[tpid].read().image
            img.save(os.path.join(TEX_DIR, fname))
            print(f"   Saved texture {fname} ({img.size[0]}x{img.size[1]})")
        except Exception as e:
            print(f"   Warning: could not export texture {fname}: {e}")

def export_single_mesh_dict(mesh_id):
    m_obj = meshes_sa1.get(mesh_id) or meshes_l1.get(mesh_id)
    if not m_obj:
        return None
    h = MeshHandler(m_obj.read())
    h.process()
    verts = []
    norms = []
    uvs = []
    has_norms = bool(h.m_Normals and len(h.m_Normals) == h.m_VertexCount)
    has_uvs = bool(h.m_UV0 and len(h.m_UV0) == h.m_VertexCount)

    for i in range(h.m_VertexCount):
        vx, vy, vz = h.m_Vertices[i][:3]
        # Convert Unity left-handed (x, y, z) to Three.js right-handed (x, y, -z)
        verts.extend([round(vx, 4), round(vy, 4), round(-vz, 4)])
        if has_norms:
            nx, ny, nz = h.m_Normals[i][:3]
            norms.extend([round(nx, 4), round(ny, 4), round(-nz, 4)])
        else:
            norms.extend([0.0, 1.0, 0.0])
        if has_uvs:
            u, v = h.m_UV0[i][:2]
            uvs.extend([round(u, 4), round(v, 4)])
        else:
            uvs.extend([0.0, 0.0])

    indices = []
    for sm in h.get_triangles():
        for a, b, c in sm:
            # Flip winding order because Z was negated
            indices.extend([int(a), int(c), int(b)])

    return {
        "vertexCount": h.m_VertexCount,
        "positions": verts,
        "normals": norms,
        "uvs": uvs,
        "indices": indices
    }

player_meshes_data = {
    "pot": export_single_mesh_dict(2330),
    "dude_body": export_single_mesh_dict(2364),
    "dude_eyes": export_single_mesh_dict(2354),
    "hammer_head": export_single_mesh_dict(2310),
    "hammer_handle": export_single_mesh_dict(2304)
}

with open(os.path.join(OUT_DIR, "player_meshes.json"), "w", encoding="utf-8") as f:
    json.dump(player_meshes_data, f)
print("   Saved public/extracted/player_meshes.json.")

# ==============================================================================
# 4. Extract Complete 3D Mountain & Props Geometry into Binary Buffer
# ==============================================================================
print("4. Extracting 3D Mountain & Props meshes with material/texture colors...")

# Cache average RGB + 16x16 thumbnail for Material _MainTex so every mesh gets authentic color
mat_color_cache = {}

def get_material_sampler(mat_pid):
    if mat_pid in mat_color_cache:
        return mat_color_cache[mat_pid]

    base_r, base_g, base_b = 0.58, 0.55, 0.50
    thumb_pixels = None

    if mat_pid in materials_sa1:
        try:
            mtt = materials_sa1[mat_pid].read_typetree()
            saved = mtt.get("m_SavedProperties", {})
            for col_entry in saved.get("m_Colors", []):
                if col_entry[0] in ("_Color", "_MainColor"):
                    c = col_entry[1]
                    base_r, base_g, base_b = c.get("r", 1.0), c.get("g", 1.0), c.get("b", 1.0)
                    break

            for tex_entry in saved.get("m_TexEnvs", []):
                if tex_entry[0] == "_MainTex":
                    tpid = tex_entry[1]["m_Texture"]["m_PathID"]
                    if tpid in textures_sa1:
                        img = textures_sa1[tpid].read().image.convert("RGB").resize((16, 16))
                        raw_bytes = img.tobytes()
                        thumb_pixels = [(raw_bytes[k], raw_bytes[k+1], raw_bytes[k+2]) for k in range(0, len(raw_bytes), 3)]
                    break
        except Exception:
            pass

    sampler = (base_r, base_g, base_b, thumb_pixels)
    mat_color_cache[mat_pid] = sampler
    return sampler

def sample_color(sampler, u, v, fallback_rgb=None):
    br, bg, bb, thumb = sampler
    if thumb:
        if math.isnan(u) or math.isinf(u): u = 0.5
        if math.isnan(v) or math.isinf(v): v = 0.5
        ix = int((u % 1.0) * 15.99)
        iy = int(((1.0 - (v % 1.0)) % 1.0) * 15.99)
        pr, pg, pb = thumb[iy * 16 + ix]
        r = min(255, max(0, int(pr * br)))
        g = min(255, max(0, int(pg * bg)))
        b = min(255, max(0, int(pb * bb)))
        return (r, g, b)
    if fallback_rgb:
        return (
            min(255, max(0, int(fallback_rgb[0] * 255))),
            min(255, max(0, int(fallback_rgb[1] * 255))),
            min(255, max(0, int(fallback_rgb[2] * 255)))
        )
    return (
        min(255, max(0, int(br * 220))),
        min(255, max(0, int(bg * 220))),
        min(255, max(0, int(bb * 220)))
    )

def get_descendants(tid):
    res = [tid]
    for c in transforms[tid].m_Children:
        if c.path_id in transforms:
            res.extend(get_descendants(c.path_id))
    return res

def find_ancestor_ground_col(tid):
    cur = tid
    while cur and cur in transforms:
        gid = transforms[cur].m_GameObject.path_id
        if gid in ground_cols:
            return ground_cols[gid]["color"]
        cur = transforms[cur].m_Father.path_id
    return None

mesh_handler_cache = {}
def get_mesh_handler(mid):
    if mid not in mesh_handler_cache:
        m_obj = meshes_l1.get(mid) or meshes_sa1.get(mid)
        if not m_obj:
            mesh_handler_cache[mid] = None
            return None
        try:
            h = MeshHandler(m_obj.read())
            h.process()
            mesh_handler_cache[mid] = (h, h.get_triangles())
        except Exception:
            mesh_handler_cache[mid] = None
    return mesh_handler_cache[mid]

all_positions = []  # float32 x, y, z
all_normals = []    # float32 nx, ny, nz
all_colors = []     # uint8 r, g, b
all_indices = []    # uint32 i0, i1, i2
current_vertex_offset = 0

target_roots = []
for rname in ("Mountain", "Props", "Rope4", "Snake"):
    matches = [tid for tid, tr in transforms.items() if tr.m_Father.path_id == 0 and gos[tr.m_GameObject.path_id].m_Name == rname]
    target_roots.extend(matches)

exported_renderers = 0
for rtid in target_roots:
    for tid in get_descendants(rtid):
        gid = transforms[tid].m_GameObject.path_id
        if not is_go_active(gid):
            continue
        gname = gos[gid].m_Name
        # Skip LOD1/LOD2/LOD3 and shadow proxy meshes to keep geometry crisp and fast
        if any(skip in gname for skip in ("_LOD1", "_LOD2", "_LOD3", "Shadow", "Billboard")):
            continue

        mf = None
        mr = None
        for comp in gos[gid].m_Component:
            co = objs_l1.get(comp.component.path_id)
            if not co:
                continue
            if co.type.name == "MeshFilter":
                mf = co.read_typetree()
            elif co.type.name == "MeshRenderer":
                mr = co.read_typetree()

        if not (mf and mr and mr.get("m_Enabled", 1)):
            continue

        mid = mf["m_Mesh"]["m_PathID"]
        mh_pair = get_mesh_handler(mid)
        if not mh_pair:
            continue
        h, submesh_tris = mh_pair
        if not h.m_Vertices:
            continue

        sb = mr.get("m_StaticBatchInfo", {})
        first_sm = sb.get("firstSubMesh", 0)
        sm_cnt = sb.get("subMeshCount", 0)
        is_batched = sm_cnt > 0

        if is_batched:
            sm_range = range(first_sm, min(len(submesh_tris), first_sm + sm_cnt))
        else:
            sm_range = range(len(submesh_tris))

        mats = mr.get("m_Materials", [])
        fallback_col = find_ancestor_ground_col(tid)
        has_norms = bool(h.m_Normals and len(h.m_Normals) == h.m_VertexCount)
        has_uvs = bool(h.m_UV0 and len(h.m_UV0) == h.m_VertexCount)

        for local_idx, smi in enumerate(sm_range):
            tris = submesh_tris[smi]
            if not tris:
                continue

            mat_pid = mats[local_idx]["m_PathID"] if local_idx < len(mats) else (mats[0]["m_PathID"] if mats else 0)
            sampler = get_material_sampler(mat_pid)

            # Map only the vertices referenced by this submesh
            vert_remap = {}
            for a, b, c in tris:
                for vi in (a, b, c):
                    if vi not in vert_remap:
                        vert_remap[vi] = current_vertex_offset
                        current_vertex_offset += 1

                        vx, vy, vz = h.m_Vertices[vi][:3]
                        if not is_batched:
                            vx, vy, vz = transform_point_to_world(tid, vx, vy, vz)
                        if math.isnan(vx) or math.isinf(vx): vx = 0.0
                        if math.isnan(vy) or math.isinf(vy): vy = 0.0
                        if math.isnan(vz) or math.isinf(vz): vz = 0.0

                        # Negate Z for Three.js right-handed space
                        all_positions.extend((vx, vy, -vz))

                        if has_norms:
                            nx, ny, nz = h.m_Normals[vi][:3]
                            if not is_batched:
                                nx, ny, nz = transform_normal_to_world(tid, nx, ny, nz)
                            if math.isnan(nx) or math.isinf(nx): nx = 0.0
                            if math.isnan(ny) or math.isinf(ny): ny = 1.0
                            if math.isnan(nz) or math.isinf(nz): nz = 0.0
                            all_normals.extend((nx, ny, -nz))
                        else:
                            all_normals.extend((0.0, 1.0, 0.0))

                        u, v = h.m_UV0[vi][:2] if has_uvs else (0.5, 0.5)
                        cr, cg, cb = sample_color(sampler, u, v, fallback_col)
                        all_colors.extend((cr, cg, cb))

                # Reverse triangle winding (a, c, b) because Z is negated
                all_indices.extend((vert_remap[a], vert_remap[c], vert_remap[b]))

        exported_renderers += 1

num_verts = current_vertex_offset
num_tris = len(all_indices) // 3
print(f"   Extracted {exported_renderers} 3D objects: {num_verts} vertices, {num_tris} triangles.")

# Write packed binary geometry file:
# [positions: float32 * 3 * V] [normals: float32 * 3 * V] [indices: uint32 * 3 * T] [colors: uint8 * 3 * V]
bin_path = os.path.join(OUT_DIR, "mountain_meshes.bin")
with open(bin_path, "wb") as bf:
    bf.write(struct.pack(f"<{len(all_positions)}f", *all_positions))
    bf.write(struct.pack(f"<{len(all_normals)}f", *all_normals))
    bf.write(struct.pack(f"<{len(all_indices)}I", *all_indices))
    bf.write(bytes(all_colors))

with open(os.path.join(OUT_DIR, "mountain_meshes.json"), "w", encoding="utf-8") as mf:
    json.dump({
        "vertexCount": num_verts,
        "triangleCount": num_tris,
        "positionsByteOffset": 0,
        "positionsByteLength": num_verts * 12,
        "normalsByteOffset": num_verts * 12,
        "normalsByteLength": num_verts * 12,
        "indicesByteOffset": num_verts * 24,
        "indicesByteLength": num_tris * 12,
        "colorsByteOffset": num_verts * 24 + num_tris * 12,
        "colorsByteLength": num_verts * 3
    }, mf)

print(f"   Saved {bin_path} ({os.path.getsize(bin_path) / (1024*1024):.2f} MB).")

# ==============================================================================
# 5. Extract Authentic WAV Audio Effects from sharedassets1.assets
# ==============================================================================
print("5. Extracting original WAV sound effects from sharedassets1.assets...")

AUDIO_EXPORT_LIST = [
    "Whoosh1", "Whoosh2",
    "hit_stoneb_1", "hit_stoneb_2", "hit_stoneb_3",
    "hardhit_stoneb_1", "hardhit_stoneb_2", "hardhit_stoneb_3",
    "scrape_stoneb_1", "scrape_stoneb_2",
    "hit_woodb_1", "hit_woodb_2", "hit_woodb_3",
    "hardhit_woodb_1", "hardhit_woodb_2",
    "scrape_woodb_1",
    "hit_metal_1", "hit_metal_2", "hit_metal_3",
    "hardhit_metal_1", "hardhit_metal_2",
    "hardhits_solidmetal_1", "hardhits_solidmetal_2",
    "scrape_metal_1",
    "hit_plastic_1", "hit_plastic_2", "hardhit_plastic_1",
    "hit_cardboardb_1", "hit_cardboardb_2", "hardhit_cardboardb_1",
    "hit_fabricb_1", "hit_fabricb_2", "hardhit_fabricb_1",
    "Snow_Impact_Fienup_001_FREE SFX 3", "Snow_Impact_Fienup_003_FREE SFX 3",
    "scrape_snow_1",
    "potrattle1", "potrattle2",
    "Big_Splash_Audio", "Small_Splash_Audio",
    "thepotandthehammer", "anywaywhenyoustartsexyhiking", "aleapoffaith", "anorange"
]

target_audio_set = set(AUDIO_EXPORT_LIST)
exported_audio = {}

for o in env_sa1.objects:
    if o.type.name == "AudioClip":
        ac = o.read()
        if ac.m_Name in target_audio_set:
            try:
                for fn, wav_bytes in ac.samples.items():
                    safe_name = ac.m_Name.replace(" ", "_").replace(",", "") + ".wav"
                    out_wav = os.path.join(AUDIO_DIR, safe_name)
                    with open(out_wav, "wb") as wf:
                        wf.write(wav_bytes)
                    exported_audio[ac.m_Name] = f"/extracted/audio/{safe_name}"
                    break
            except Exception as e:
                print(f"   Warning exporting {ac.m_Name}: {e}")

with open(os.path.join(OUT_DIR, "audio_manifest.json"), "w", encoding="utf-8") as af:
    json.dump(exported_audio, af, indent=2)

print(f"   Exported {len(exported_audio)} authentic WAV audio files.")
print("\n✅ COMPLETE EXTRACTION FINISHED SUCCESSFULLY!")
