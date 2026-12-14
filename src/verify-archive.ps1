$exe=(Get-ChildItem 'C:\Program Files (x86)\ANTESPORTS 28R' -Recurse -Filter 'ANTESPORTS 28R.exe')[0];$base=$exe.DirectoryName;$a=[Reflection.Assembly]::LoadFrom($exe.FullName);$a.FullName;
Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName WindowsBase
$bf=New-Object System.Runtime.Serialization.Formatters.Binary.BinaryFormatter
function ReadFactoryTheme($n){
$s=[IO.File]::OpenRead("$base\restore\320320\$n.turtheme")
try{$bf.Deserialize($s)}finally{$s.Dispose()}
}

$ErrorActionPreference='Stop'
$layouts=Get-Content archive.json -Raw | ConvertFrom-Json
foreach($n in $layouts.PSObject.Properties.Name){
$s=[IO.File]::OpenRead("$pwd\$n.turtheme")
try{$o=$bf.Deserialize($s)}finally{$s.Dispose()}
$items=@($o.GraphList | Where-Object TypeName -eq Data)
if($items.Count -ne 8 -or ($items | Where-Object {$_.fontConfig.name -ne 'Chakra Petch'})){throw 'Font or widget mismatch'}
"$n verified"
}
