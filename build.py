#!/usr/bin/env python3
"""Generate the self-contained Edealina page on Linux, macOS or Windows."""
import argparse, base64, hashlib, json, pathlib, subprocess
ROOT=pathlib.Path(__file__).resolve().parent
parser=argparse.ArgumentParser()
parser.add_argument("--bindgen", default="wasm-bindgen")
parser.add_argument("--multiplayer-api", default="https://edealina-multiplayer.vercel.app")
args=parser.parse_args()
def run(*args):
    subprocess.run(args,cwd=ROOT,check=True)
def read(name):
    return (ROOT/name).read_text(encoding="utf-8")
run("cargo","build","--locked","--release","--target","wasm32-unknown-unknown")
run(args.bindgen,"target/wasm32-unknown-unknown/release/edealina.wasm","--target","no-modules","--out-dir","target/web")
wasm=base64.b64encode((ROOT/"target/web/edealina_bg.wasm").read_bytes()).decode("ascii")
horse=base64.b64encode((ROOT/"assets/quaternius-horse.glb").read_bytes()).decode("ascii")
voices=json.dumps([base64.b64encode((ROOT/f"assets/voices/greeting-{i}.wav").read_bytes()).decode("ascii") for i in range(3)])
life=read("src/life.js").replace("__GREETINGS__",voices)
multiplayer=read("src/multiplayer.js").replace("__MULTIPLAYER_API__",args.multiplayer_api)
scene=read("src/scene.js").replace("__HORSE__",horse).replace("__MAPA__",read("mapa.json")).replace("__MODELS__",read("assets/lowpoly-models.json"))
html='''<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
'''+read('src/pwa-head.html')+'''<title>Edealina</title><style>'''+read("src/style.css")+'''</style></head>
<body><script>'''+read("three.min.js")+'''
</script><script>'''+read("assets/gltf-loader.js")+'''</script><script>'''+life+'''</script><script>'''+read("src/weather.js")+'''</script><script>'''+read("src/camera.js")+'''</script><script>'''+read("src/hud.js")+'''</script><script>'''+read("src/location.js")+'''</script><script>'''+read("src/pets.js")+'''</script><script>'''+multiplayer+'''</script><script>'''+scene+'''</script>
<script>'''+read("target/web/edealina.js")+'''
</script><script>
wasm_bindgen({module_or_path:Uint8Array.from(atob("'''+wasm+'''"), c=>c.charCodeAt(0))})
.catch(error=>{document.body.textContent='Falha ao iniciar Edealina: '+error;console.error(error)})
</script><script>'''+read('src/pwa.js')+'''</script></body></html>
'''
(ROOT/"index.html").write_text(html,encoding="utf-8",newline="\n")

# Version the offline cache whenever the game, worker, manifest or launcher assets change.
digest=hashlib.sha256(html.encode("utf-8"))
for name in ["src/sw.js","manifest.webmanifest",*sorted(str(p.relative_to(ROOT)) for p in (ROOT/"icons").glob("*.png"))]:
    digest.update((ROOT/name).read_bytes())
(ROOT/"sw.js").write_text(read("src/sw.js").replace("__APP_REVISION__",digest.hexdigest()[:20]),encoding="utf-8",newline="\n")
