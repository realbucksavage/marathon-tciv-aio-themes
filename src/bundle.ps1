# Run after a full Build.ps1. Never archive the entire local output folder.
param([string]$Project = (Split-Path $PSScriptRoot))
$ErrorActionPreference = 'Stop'
$project = (Resolve-Path -LiteralPath $Project).Path
$release = Join-Path $project 'ArchiveSeries'
$zip = Join-Path $project 'build\marathon-tciv-aio-themes.zip'
$manifest = Get-Content -LiteralPath "$release\versions.json" -Raw | ConvertFrom-Json
$files = @(
    'Install.cmd', 'Install.ps1', 'versions.json', 'Archive.png',
    'ChakraPetch.ttf', 'ChakraPetch-OFL.txt'
)

$slots = @($manifest.slots.PSObject.Properties.Value)
if (!$manifest.slots -or $slots.Count -ne 3) { throw 'Missing slot mapping. Rebuild the release.' }
foreach ($slot in $slots) {
    if ("$slot" -notmatch '^[1-9][0-9]*$') { throw 'Invalid slot in versions.json' }
    $video = "TC$slot.mp4"
    foreach ($file in "$slot.turtheme", $video) {
        $hash = (Get-FileHash -LiteralPath "$release\$file").Hash
        if ($hash -ne $manifest.current.$file) { throw "Checksum mismatch for $file" }
        $files += $file
    }
    $files += "Demo$slot.gif"

    $probe = ffprobe -v error -select_streams v:0 -show_entries stream=width,height,nb_frames,duration -of json "$release\$video"
    if ($LASTEXITCODE) { throw "Cannot inspect $video" }
    $stream = ($probe | Out-String | ConvertFrom-Json).streams[0]
    if ($stream.width -ne 320 -or $stream.height -ne 320 -or
        [int]$stream.nb_frames -ne 120 -or [double]$stream.duration -ne 5) {
        throw "Expected a 320x320 five-second loop with 120 frames in $video"
    }
}

$paths = foreach ($file in $files) {
    $item = Get-Item -LiteralPath "$release\$file"
    if ($item.PSIsContainer -or !$item.Length -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
        throw "Invalid release file: $file"
    }
    $item.FullName
}
Compress-Archive -LiteralPath $paths -DestinationPath $zip -Force
Get-FileHash -LiteralPath $zip
