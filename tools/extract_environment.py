"""
extract_environment.py
Extracts Mountain_NoCollide and Background meshes from GettingOverIt_Data/level1
into public/extracted/env_meshes.bin and public/extracted/env_meshes.json.
Also exports world positions of lanterns/lamps for glowing point lights and sprites.
Includes per-vertex 'rockness' (uint8: 255 for rock, 0 for props/plants/doors/stairs/metal).
"""

import os
import sys
import math
import json
import struct
import UnityPy
from UnityPy.helpers.MeshHelper import MeshHandler

DATA_DIR = os.path.join("Getting.Over.It.with.Bennett.Foddy.v1.7", "GettingOverIt_Data")
OUT_DIR = os.path.join("public", "extracted")
os.makedirs(OUT_DIR, exist_ok=True)

print("Loading Unity asset bundles...")
env_l1 = UnityPy.load(os.path.join(DATA_DIR, "level1"))
env_sa1 = UnityPy.load(os.path.join(DATA_DIR, "sharedassets1.assets"))

objs_l1 = {o.path_id: o for o in env_l1.objects}
transforms = {o.path_id: o.read() for o in env_l1.objects if o.type.name == "Transform"}
gos = {o.path_id: o.read() for o in env_l1.objects if o.type.name == "GameObject"}

meshes_l1 = {o.path_id: o for o in env_l1.objects if o.type.name == "Mesh"}
meshes_sa1 = {o.path_id: o for o in env_sa1.objects if o.type.name == "Mesh"}

materials_l1 = {o.path_id: o for o in env_l1.objects if o.type.name == "Material"}
materials_sa1 = {o.path_id: o for o in env_sa1.objects if o.type.name == "Material"}

textures_sa1 = {o.path_id: o for o in env_sa1.objects if o.type.name == "Texture2D"}
textures_l1 = {o.path_id: o for o in env_l1.objects if o.type.name == "Texture2D"}

def is_go_active(gid):
    go = gos.get(gid)
    if not go:
        return False
    return bool(go.m_IsActive)

def quat_rotate_vector(q, v):
    x, y, z = v
    qx, qy, qz, qw = q.x, q.y, q.z, q.w
    tx = 2.0 * (qy * z - qz * y)
    ty = 2.0 * (qz * x - qx * z)
    tz = 2.0 * (qx * y - qy * x)
    return (
        x + qw * tx + (qy * tz - qz * ty),
        y + qw * ty + (qz * tx - qx * tz),
        z + qw * tz + (qx * ty - qy * tx)
    )

def transform_point_to_world(tid, x, y, z):
    cur = tid
    while cur and cur in transforms:
        tr = transforms[cur]
        s = tr.m_LocalScale
        x *= s.x
        y *= s.y
        z *= s.z
        x, y, z = quat_rotate_vector(tr.m_LocalRotation, (x, y, z))
        p = tr.m_LocalPosition
        x += p.x
        y += p.y
        z += p.z
        cur = tr.m_Father.path_id
    return x, y, z

def transform_normal_to_world(tid, nx, ny, nz):
    cur = tid
    while cur and cur in transforms:
        tr = transforms[cur]
        s = tr.m_LocalScale
        inv_sx = 1.0 / (s.x if abs(s.x) > 1e-6 else 1.0)
        inv_sy = 1.0 / (s.y if abs(s.y) > 1e-6 else 1.0)
        inv_sz = 1.0 / (s.z if abs(s.z) > 1e-6 else 1.0)
        nx *= inv_sx
        ny *= inv_sy
        nz *= inv_sz
        nx, ny, nz = quat_rotate_vector(tr.m_LocalRotation, (nx, ny, nz))
        cur = tr.m_Father.path_id
    l = math.hypot(nx, ny, nz)
    if l > 1e-6:
        return nx / l, ny / l, nz / l
    return 0.0, 1.0, 0.0

def get_descendants(tid):
    res = [tid]
    for c in transforms[tid].m_Children:
        if c.path_id in transforms:
            res.extend(get_descendants(c.path_id))
    return res

# 64x64 Material thumbnail sampler cache
mat_color_cache = {}
THUMB_SIZE = 64

def get_material_sampler(mat_pid):
    if mat_pid in mat_color_cache:
        return mat_color_cache[mat_pid]

    base_r, base_g, base_b = 0.58, 0.55, 0.50
    thumb_pixels = None

    mo = materials_sa1.get(mat_pid) or materials_l1.get(mat_pid)
    if mo:
        try:
            mtt = mo.read_typetree()
            saved = mtt.get("m_SavedProperties", {})
            for col_entry in saved.get("m_Colors", []):
                if col_entry[0] in ("_Color", "_MainColor"):
                    c = col_entry[1]
                    base_r, base_g, base_b = c.get("r", 1.0), c.get("g", 1.0), c.get("b", 1.0)
                    break

            for tex_entry in saved.get("m_TexEnvs", []):
                if tex_entry[0] == "_MainTex":
                    tpid = tex_entry[1]["m_Texture"]["m_PathID"]
                    to = textures_sa1.get(tpid) or textures_l1.get(tpid)
                    if to:
                        img = to.read().image.convert("RGB").resize((THUMB_SIZE, THUMB_SIZE))
                        raw_bytes = img.tobytes()
                        thumb_pixels = [(raw_bytes[k], raw_bytes[k+1], raw_bytes[k+2]) for k in range(0, len(raw_bytes), 3)]
                    break
        except Exception:
            pass

    sampler = (base_r, base_g, base_b, thumb_pixels)
    mat_color_cache[mat_pid] = sampler
    return sampler

def sample_color(sampler, u, v, default_rgb=None):
    br, bg, bb, thumb = sampler
    if thumb:
        if math.isnan(u) or math.isinf(u): u = 0.5
        if math.isnan(v) or math.isinf(v): v = 0.5
        ix = int((u % 1.0) * (THUMB_SIZE - 0.01))
        iy = int(((1.0 - (v % 1.0)) % 1.0) * (THUMB_SIZE - 0.01))
        pr, pg, pb = thumb[iy * THUMB_SIZE + ix]
        r = min(255, max(0, int(pr * br)))
        g = min(255, max(0, int(pg * bg)))
        b = min(255, max(0, int(pb * bb)))
        return (r, g, b)
    if default_rgb:
        return (
            min(255, max(0, int(default_rgb[0] * 255))),
            min(255, max(0, int(default_rgb[1] * 255))),
            min(255, max(0, int(default_rgb[2] * 255)))
        )
    return (
        min(255, max(0, int(br * 200))),
        min(255, max(0, int(bg * 200))),
        min(255, max(0, int(bb * 200)))
    )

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

def is_rock_name(name):
    low = name.lower()
    if any(k in low for k in ("door", "window", "stair", "plant", "vine", "ivy", "leaf", "fern",
                              "grass", "lantern", "lamp", "glow", "edison", "light", "house", "cabin",
                              "wood", "metal", "steel", "container", "fence", "bridge", "barrel",
                              "tire", "trash", "garbage", "waste", "furniture", "table", "chair",
                              "pillar", "column", "wall", "tunnel")):
        if "tunnelsegment" in low:
            return True # Cobblestone tunnel arch is stone
        return False
    if any(k in low for k in ("rock", "stone", "boulder", "cliff", "pebble", "intresto", "armi", "skp", "block")):
        return True
    return True

# 1. Discover Lanterns & Lamps for glowing point lights
lights = []
for tid, tr in transforms.items():
    gname = gos[tr.m_GameObject.path_id].m_Name
    glow_match = False
    col = [1.0, 0.88, 0.65] # Warm incandescent lantern glow
    intensity = 1.0

    if gname == "Glow":
        glow_match = True
        intensity = 1.5
    elif "EDISON+LIGHT" in gname:
        glow_match = True
        intensity = 1.2
    elif "Light_Sconce_Mission_Style" in gname:
        glow_match = True
        intensity = 0.9

    if glow_match:
        wx, wy, wz = transform_point_to_world(tid, 0, 0, 0)
        # Flip Z for Three.js
        lights.append({
            "name": gname,
            "pos": [round(wx, 3), round(wy, 3), round(-wz, 3)],
            "color": col,
            "intensity": intensity
        })

print(f"Found {len(lights)} light sources/lanterns (including Devil's Chimney lantern).")

# 2. Extract Geometry for Mountain_NoCollide and Background
all_positions = []
all_normals = []
all_colors = []
all_rockness = []
all_indices = []
current_vertex_offset = 0

target_roots = []
for rname in ("Mountain_NoCollide", "Background"):
    matches = [tid for tid, tr in transforms.items() if tr.m_Father.path_id == 0 and gos[tr.m_GameObject.path_id].m_Name == rname]
    target_roots.extend(matches)

exported_renderers = 0

for rtid in target_roots:
    for tid in get_descendants(rtid):
        gid = transforms[tid].m_GameObject.path_id
        if not is_go_active(gid):
            continue
        gname = gos[gid].m_Name

        # Skip LODs and shadow proxies
        if any(skip in gname for skip in ("_LOD1", "_LOD2", "_LOD3", "Shadow", "Billboard", "Shadowblocker", "Point light")):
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
        has_norms = bool(h.m_Normals and len(h.m_Normals) == h.m_VertexCount)
        has_uvs = bool(h.m_UV0 and len(h.m_UV0) == h.m_VertexCount)

        # Determine rockness
        is_rock = is_rock_name(gname)
        rock_val = 255 if is_rock else 0

        # Special case: Door, Window, Stairs, Plants are definitely props (rockness = 0)
        if any(k in gname.lower() for k in ("door", "window", "stair", "plant", "vine", "ivy")):
            rock_val = 0

        for local_idx, smi in enumerate(sm_range):
            tris = submesh_tris[smi]
            if not tris:
                continue

            mat_pid = mats[local_idx]["m_PathID"] if local_idx < len(mats) else (mats[0]["m_PathID"] if mats else 0)
            sampler = get_material_sampler(mat_pid)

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
                        cr, cg, cb = sample_color(sampler, u, v)

                        # Enhance vibrant blue on Blue Door and rich green on ivy vines
                        if "blue door" in gname.lower():
                            cr = int(cr * 0.7)
                            cg = int(cg * 0.85)
                            cb = min(255, int(cb * 1.35 + 40))
                        elif "plant" in gname.lower() or "vine" in gname.lower():
                            cr = int(cr * 0.75)
                            cg = min(255, int(cg * 1.25 + 20))
                            cb = int(cb * 0.7)

                        all_colors.extend((cr, cg, cb))
                        all_rockness.append(rock_val)

                all_indices.extend((vert_remap[a], vert_remap[c], vert_remap[b]))

        exported_renderers += 1

num_verts = current_vertex_offset
num_tris = len(all_indices) // 3
print(f"Extracted {exported_renderers} environment renderers: {num_verts} vertices, {num_tris} triangles.")

bin_path = os.path.join(OUT_DIR, "env_meshes.bin")
with open(bin_path, "wb") as bf:
    bf.write(struct.pack(f"<{len(all_positions)}f", *all_positions))
    bf.write(struct.pack(f"<{len(all_normals)}f", *all_normals))
    bf.write(struct.pack(f"<{len(all_indices)}I", *all_indices))
    bf.write(bytes(all_colors))
    bf.write(bytes(all_rockness))

pos_len = num_verts * 12
norm_len = num_verts * 12
idx_len = num_tris * 12
col_len = num_verts * 3
rock_len = num_verts * 1

meta = {
    "vertexCount": num_verts,
    "triangleCount": num_tris,
    "positionsByteOffset": 0,
    "positionsByteLength": pos_len,
    "normalsByteOffset": pos_len,
    "normalsByteLength": norm_len,
    "indicesByteOffset": pos_len + norm_len,
    "indicesByteLength": idx_len,
    "colorsByteOffset": pos_len + norm_len + idx_len,
    "colorsByteLength": col_len,
    "rocknessByteOffset": pos_len + norm_len + idx_len + col_len,
    "rocknessByteLength": rock_len,
    "lights": lights
}

json_path = os.path.join(OUT_DIR, "env_meshes.json")
with open(json_path, "w", encoding="utf-8") as jf:
    json.dump(meta, jf, indent=2)

file_mb = os.path.getsize(bin_path) / (1024 * 1024)
print(f"Saved {bin_path} ({file_mb:.2f} MB) and {json_path}.")
