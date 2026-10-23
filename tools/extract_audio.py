"""
Extracts the original WAV sound effects from sharedassets1.assets into public/extracted/audio/.
"""

import os
import json
import UnityPy

DATA_DIR = os.path.join("Getting.Over.It.with.Bennett.Foddy.v1.7", "GettingOverIt_Data")
OUT_DIR = os.path.join("public", "extracted")
AUDIO_DIR = os.path.join(OUT_DIR, "audio")
os.makedirs(AUDIO_DIR, exist_ok=True)

AUDIO_EXPORT_LIST = {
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
    "thepotandthehammer", "anywaywhenyoustartsexyhiking", "aleapoffaith", "anorange",
    "alrightthanksforcomingwithme"
}

env = UnityPy.load(os.path.join(DATA_DIR, "sharedassets1.assets"))
exported_audio = {}

for o in env.objects:
    if o.type.name == "AudioClip":
        ac = o.read()
        if ac.m_Name in AUDIO_EXPORT_LIST:
            try:
                for fn, wav_bytes in ac.samples.items():
                    safe_name = ac.m_Name.replace(" ", "_").replace(",", "") + ".wav"
                    out_wav = os.path.join(AUDIO_DIR, safe_name)
                    with open(out_wav, "wb") as wf:
                        wf.write(wav_bytes)
                    exported_audio[ac.m_Name] = f"/extracted/audio/{safe_name}"
                    print(f"  Exported {ac.m_Name} -> {safe_name} ({len(wav_bytes)} bytes)")
                    break
            except Exception as e:
                print(f"  Warning {ac.m_Name}: {e}")

with open(os.path.join(OUT_DIR, "audio_manifest.json"), "w", encoding="utf-8") as af:
    json.dump(exported_audio, af, indent=2)

print(f"Successfully exported {len(exported_audio)} WAV audio files!")
