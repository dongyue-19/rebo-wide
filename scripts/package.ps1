$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$root = Split-Path -Parent $PSScriptRoot
$manifest = Get-Content -Raw -Encoding UTF8 -LiteralPath (Join-Path $root 'manifest.json') | ConvertFrom-Json
$files = @(
    'manifest.json', 'LICENSE', 'PRIVACY.md', 'PRIVACY.en.md',
    'bridge-loader.js', 'page-bridge.js', 'content.js', 'styles.css',
    'popup.html', 'popup.js', 'popup.css', 'reading-settings.js', 'reading-settings.css',
    'icon/16.png', 'icon/24.png', 'icon/32.png', 'icon/48.png', 'icon/128.png'
)
$dist = Join-Path $root 'dist'
New-Item -ItemType Directory -Path $dist -Force | Out-Null
$archive = Join-Path $dist ("rebo-wide-" + $manifest.version + ".zip")
$temp = Join-Path $dist ([guid]::NewGuid().ToString() + '.zip')
$zip = [IO.Compression.ZipFile]::Open($temp, 'Create')
try {
    foreach ($file in $files) {
        $source = Join-Path $root $file
        [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $source, $file) | Out-Null
    }
} finally {
    $zip.Dispose()
}
Move-Item -LiteralPath $temp -Destination $archive -Force
$sha = [Security.Cryptography.SHA256]::Create()
try {
    $digest = [BitConverter]::ToString($sha.ComputeHash([IO.File]::ReadAllBytes($archive))).Replace('-', '')
    Write-Output "$digest  $archive"
} finally {
    $sha.Dispose()
}
