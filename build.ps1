param([string]$Bindgen="wasm-bindgen",[string]$MultiplayerApi="https://edealina-multiplayer.vercel.app")
$ErrorActionPreference="Stop"
Push-Location $PSScriptRoot
try {
    cargo build --locked --release --target wasm32-unknown-unknown
    if ($LASTEXITCODE) {throw "Falha no Cargo"}
    & $Bindgen target/wasm32-unknown-unknown/release/edealina.wasm --target no-modules --out-dir target/web
    if ($LASTEXITCODE) {throw "Falha no wasm-bindgen"}
    function Read-SourceText([string]$file) {
        [IO.File]::ReadAllText((Join-Path $PSScriptRoot $file)).Replace("`r`n","`n")
    }
    $wasm=[Convert]::ToBase64String([IO.File]::ReadAllBytes((Join-Path $PSScriptRoot 'target/web/edealina_bg.wasm')))
    $horse=[Convert]::ToBase64String([IO.File]::ReadAllBytes((Join-Path $PSScriptRoot 'assets/quaternius-horse.glb')))
    $voices=ConvertTo-Json -Compress -InputObject @(0,1,2 | ForEach-Object {[Convert]::ToBase64String([IO.File]::ReadAllBytes((Join-Path $PSScriptRoot ('assets/voices/greeting-'+$_+'.wav'))))})
    $life=(Read-SourceText 'src/life.js').Replace('__GREETINGS__',$voices)
    $multiplayer=(Read-SourceText 'src/multiplayer.js').Replace('__MULTIPLAYER_API__',$MultiplayerApi)
    $scene=(Read-SourceText 'src/scene.js').Replace('__HORSE__',$horse).Replace('__MAPA__',(Read-SourceText 'mapa.json')).Replace('__MODELS__',(Read-SourceText 'assets/lowpoly-models.json'))
    $html=@"
<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Edealina</title><style>$(Read-SourceText 'src/style.css')</style></head>
<body><script>$(Read-SourceText 'three.min.js')
</script><script>$(Read-SourceText 'assets/gltf-loader.js')</script><script>$life</script><script>$(Read-SourceText 'src/weather.js')</script><script>$(Read-SourceText 'src/location.js')</script><script>$(Read-SourceText 'src/pets.js')</script><script>$multiplayer</script><script>$scene</script>
<script>$(Read-SourceText 'target/web/edealina.js')
</script><script>
wasm_bindgen({module_or_path:Uint8Array.from(atob('$wasm'), c=>c.charCodeAt(0))})
.catch(error=>{document.body.textContent='Falha ao iniciar Edealina: '+error;console.error(error)})
</script></body></html>
"@
    [IO.File]::WriteAllText((Join-Path $PSScriptRoot 'index.html'),$html.Replace("`r`n","`n"))
} finally {Pop-Location}
