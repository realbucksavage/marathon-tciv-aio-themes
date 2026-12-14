$ErrorActionPreference='Stop'
$installer=Join-Path $PSScriptRoot 'ArchiveSeries\Install.ps1'
if(!(Test-Path -LiteralPath $installer -PathType Leaf)){throw 'Missing ArchiveSeries installer. Run Build.ps1 first.'}
& $installer
