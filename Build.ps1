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
    $mapping=Get-Content "$PSScriptRoot\slots.json" -Raw | ConvertFrom-Json
    $slots=@($mapping.PSObject.Properties.Value)
    $known=Get-Content "$PSScriptRoot\installer\known.json" -Raw | ConvertFrom-Json
    $previous=Join-Path $dest 'versions.json'
    if(Test-Path $previous){
        $old=(Get-Content $previous -Raw | ConvertFrom-Json).known
        foreach($key in $old.PSObject.Properties.Name){
            $hashes=@($known.$key) + @($old.$key)
            $known | Add-Member -Force -NotePropertyName $key -NotePropertyValue @($hashes | Where-Object { $_ } | Select-Object -Unique)
        }
    }
    $current=@{}
    New-Item -ItemType Directory -Force -Path $dest | Out-Null
    foreach($n in $slots){
        ffmpeg -y -loglevel error -i "TC$n.mp4" -i "overlay$n.png" -filter_complex 'overlay,fps=12,split[a][b];[a]palettegen[p];[b][p]paletteuse=dither=bayer' -loop 0 "Demo$n.gif"
        if($LASTEXITCODE){throw "Preview $n failed"}
        foreach($name in "$n.turtheme","TC$n.mp4"){
            $current[$name]=(Get-FileHash -LiteralPath $name).Hash
            if(!$known.PSObject.Properties[$name]){
                $known | Add-Member -NotePropertyName $name -NotePropertyValue @()
            }
            if($known.$name -notcontains $current[$name]){$known.$name+=$current[$name]}
            Copy-Item -LiteralPath $name -Destination $dest -Force
        }
        Copy-Item "Demo$n.gif" $dest -Force
    }
    $inputs=foreach($slot in $slots){ '-i'; "Preview$slot.png" }
    ffmpeg -loglevel error -y @inputs -filter_complex "hstack=inputs=$($slots.Count)" -frames:v 1 "$dest\Archive.png"
    if($LASTEXITCODE){throw 'Contact sheet failed'}
    Copy-Item -LiteralPath 'ChakraPetch.ttf','ChakraPetch-OFL.txt' -Destination $dest -Force
    Copy-Item "$PSScriptRoot\installer\Install.*" $dest -Force
    @{known=$known;current=$current;slots=$mapping}|ConvertTo-Json -Depth 5|Set-Content $previous
} finally {
    Pop-Location
}
