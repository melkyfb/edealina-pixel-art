param([string]$Bindgen="wasm-bindgen",[string]$MultiplayerApi="https://edealina-multiplayer.vercel.app",[switch]$RustOnly)
$ErrorActionPreference="Stop"
Push-Location $PSScriptRoot
try {
    $py = Get-Command python3 -ErrorAction SilentlyContinue
    if (-not $py) {$py = Get-Command python -ErrorAction Stop}
    $buildArgs = @("build.py","--bindgen",$Bindgen,"--multiplayer-api",$MultiplayerApi)
    if ($RustOnly) {$buildArgs += "--rust-only"}
    & $py.Source @buildArgs
    if ($LASTEXITCODE) {throw "Falha na compilação"}
} finally {Pop-Location}
