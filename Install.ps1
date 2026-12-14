$ErrorActionPreference = 'Stop'

$installer = Join-Path $PSScriptRoot 'ArchiveSeries\Install.ps1'
if (-not (Test-Path -LiteralPath $installer -PathType Leaf)) {
    throw 'Run Build.ps1 first to create the installer.'
}

& $installer
