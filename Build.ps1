param([switch]$Preview)
$ErrorActionPreference='Stop'
$out=Join-Path $PSScriptRoot 'build'
$dest=Join-Path $PSScriptRoot 'ArchiveSeries'
New-Item -ItemType Directory -Force -Path $out | Out-Null
Push-Location $out
try {
    node "$PSScriptRoot\src\fonts.cjs"
    if($LASTEXITCODE){throw 'Widget font preparation failed'}
    $mode=if($Preview){'test'}else{'full'}
    node "$PSScriptRoot\src\archive.cjs" $mode
    if($LASTEXITCODE){throw 'Rendering failed'}
    foreach($step in 'pack-archive','verify-archive'){
        powershell.exe -NoProfile -File "$PSScriptRoot\src\$step.ps1"
        if($LASTEXITCODE){throw "$step failed"}
    }
    if($Preview){return}
    $known=Get-Content "$PSScriptRoot\installer\known.json" -Raw | ConvertFrom-Json
    $previous=Join-Path $dest 'versions.json'
    if(Test-Path $previous){
        $old=(Get-Content $previous -Raw | ConvertFrom-Json).known
        foreach($key in $known.PSObject.Properties.Name){
            $known.$key=@(($known.$key + $old.$key) | Select-Object -Unique)
        }
    }
    $current=@{}
    New-Item -ItemType Directory -Force -Path $dest | Out-Null
    foreach($n in 30..32){
        ffmpeg -y -loglevel error -i "TC$n.mp4" -i "overlay$n.png" -filter_complex 'overlay,fps=12,split[a][b];[a]palettegen[p];[b][p]paletteuse=dither=bayer' -loop 0 "Demo$n.gif"
        if($LASTEXITCODE){throw "Preview $n failed"}
        foreach($name in "$n.turtheme","TC$n.mp4"){
            $current[$name]=(Get-FileHash -LiteralPath $name).Hash
            if($known.$name -notcontains $current[$name]){$known.$name+=$current[$name]}
            Copy-Item -LiteralPath $name -Destination $dest -Force
        }
        Copy-Item "Demo$n.gif" $dest -Force
    }
    ffmpeg -loglevel error -y -i Preview30.png -i Preview31.png -i Preview32.png -filter_complex 'hstack=inputs=3' -frames:v 1 "$dest\Archive.png"
    if($LASTEXITCODE){throw 'Contact sheet failed'}
    Copy-Item -LiteralPath 'ChakraPetch.ttf','ChakraPetch-OFL.txt' -Destination $dest -Force
    Copy-Item "$PSScriptRoot\installer\Install.*" $dest -Force
    @{known=$known;current=$current}|ConvertTo-Json -Depth 5|Set-Content $previous
} finally {
    Pop-Location
}
