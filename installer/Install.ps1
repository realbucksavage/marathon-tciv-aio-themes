$ErrorActionPreference='Stop'
$root='C:\Program Files (x86)\ANTESPORTS 28R\ANTESPORTS 28R\ANTESPORTS 28R'
if(!(Test-Path "$root\ANTESPORTS 28R.exe")){throw 'Expected ANT ESPORTS 28R installation missing.'}
if(Get-Process -Name 'ANTESPORTS 28R' -ErrorAction SilentlyContinue){throw 'Exit ANT ESPORTS 28R from the system tray first.'}
$manifest=Get-Content -LiteralPath "$PSScriptRoot\versions.json" -Raw | ConvertFrom-Json
$incoming=[ordered]@{}
$old=[ordered]@{}
foreach($dir in @($root,"$root\theme","$root\theme\320320","$root\video","$root\video\320320","$root\fonts")){
 $entry=Get-Item -LiteralPath $dir -Force
 if(!$entry.PSIsContainer -or ($entry.Attributes -band [IO.FileAttributes]::ReparsePoint)){throw "Unexpected folder $dir"}
}
foreach($n in 22..32){
 $video=if($n -eq 22){'TauCeti.mp4'}else{"TC$n.mp4"}
 $pair=[ordered]@{"$n.turtheme"="$root\theme\320320\$n.turtheme";$video="$root\video\320320\$video"}
 $recognized=$true
 foreach($name in $pair.Keys){
  $dest=$pair[$name]
  if($n -ge 30){
   $src="$PSScriptRoot\$name"
   if((Get-FileHash -LiteralPath $src).Hash -ne $manifest.current.$name){throw "Missing or damaged $name. Extract the full package."}
   $incoming[$dest]=$src
  }
  if(Test-Path -LiteralPath $dest){
   $item=Get-Item -LiteralPath $dest -Force
   if($item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -or ($manifest.known.$name -notcontains (Get-FileHash -LiteralPath $dest).Hash)){$recognized=$false}
  }
 }
 if(!$recognized){
  if($n -ge 30){throw "Unrecognized theme or video in slot $n. Nothing changed."}
  Write-Host "Leaving modified or unrelated slot $n alone."
  continue
 }
 foreach($dest in $pair.Values){if(Test-Path -LiteralPath $dest){$old[$dest]=[IO.Path]::GetFileName($dest)}}
}
$fontTarget="$root\fonts\ChakraPetch.ttf"
$source="$PSScriptRoot\ChakraPetch.ttf"
$expectedFont='B568AD69535E45E30AE44A09778FCE20498B51E7F8BE8D44515A22088BEB6657'
if(!(Test-Path -LiteralPath "$PSScriptRoot\ChakraPetch-OFL.txt" -PathType Leaf)){
 throw 'Missing Chakra Petch license. Extract the full package.'
}
if((Get-FileHash -LiteralPath $source).Hash -ne $expectedFont){
 throw 'Missing or damaged ChakraPetch.ttf. Extract the full package.'
}
if(Test-Path -LiteralPath $fontTarget){
 $font=Get-Item -LiteralPath $fontTarget -Force
 if($font.PSIsContainer -or ($font.Attributes -band [IO.FileAttributes]::ReparsePoint) -or (Get-FileHash -LiteralPath $fontTarget).Hash -ne $expectedFont){
  throw 'A different ChakraPetch.ttf already exists. Nothing changed.'
 }
}else{
 $incoming[$fontTarget]=$source
}
$backup=Join-Path $root ('CryoBackup-'+(Get-Date -Format 'yyyyMMdd-HHmmss-fff'))
$moved=@{}
$created=@()
try{
 if($old.Count){
  New-Item -ItemType Directory -Path $backup -ErrorAction Stop | Out-Null
  Write-Host "Backing up previous project files in $backup"
  foreach($dest in $old.Keys){
   $saved=Join-Path $backup $old[$dest]
   [IO.File]::Move($dest,$saved)
   $moved[$dest]=$saved
  }
 }
 foreach($dest in $incoming.Keys){
  [IO.File]::Copy($incoming[$dest],$dest,$false)
  $created+=$dest
  if((Get-FileHash -LiteralPath $dest).Hash -ne (Get-FileHash -LiteralPath $incoming[$dest]).Hash){throw "Copy verification failed for $dest"}
 }
}catch{
 $problem=$_
 foreach($dest in $created){
  try{[IO.File]::Delete($dest)}catch{Write-Warning $_}
 }
 foreach($dest in $moved.Keys){
  try{[IO.File]::Move($moved[$dest],$dest)}catch{Write-Warning "Restore $dest manually from $backup"}
 }
 throw $problem
}
Write-Host 'Installed. Restart ANT ESPORTS 28R and select 30, 31 or 32.'
