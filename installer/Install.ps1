$ErrorActionPreference = 'Stop'

$root = 'C:\Program Files (x86)\ANTESPORTS 28R\ANTESPORTS 28R\ANTESPORTS 28R'
$themeDir = Join-Path $root 'theme\320320'
$videoDir = Join-Path $root 'video\320320'
$fontDir = Join-Path $root 'fonts'
$fontHash = 'B568AD69535E45E30AE44A09778FCE20498B51E7F8BE8D44515A22088BEB6657'

function Test-FileHash {
    param([string]$Path, [string[]]$Hashes)

    $file = Get-Item -LiteralPath $Path -Force -ErrorAction SilentlyContinue
    if (-not $file -or $file.PSIsContainer -or ($file.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
        return $false
    }

    return $Hashes -contains (Get-FileHash -LiteralPath $Path).Hash
}

function Get-ThemeSlots {
    param($Mapping)

    $slots = foreach ($key in 'horizon', 'overhead', 'splitPanel') {
        $number = $Mapping.$key
        if ($number -isnot [int] -and $number -isnot [long]) {
            throw "Missing or invalid slot for $key in versions.json."
        }
        if ($number -lt 1 -or $number -gt [int]::MaxValue) {
            throw "Invalid slot number for $key in versions.json."
        }
        [int]$number
    }

    if (@($Mapping.PSObject.Properties.Name).Count -ne $slots.Count) {
        throw 'Unexpected theme in versions.json.'
    }
    if (@($slots | Sort-Object -Unique).Count -ne $slots.Count) {
        throw 'Each theme needs a different slot in versions.json.'
    }
    return $slots
}

function Install-Files {
    param($Files, $Previous, [string]$BackupDir)

    $saved = @{}
    $created = @()
    try {
        if ($Previous.Count) {
            New-Item -ItemType Directory -Path $BackupDir | Out-Null
            Write-Host "Backing up previous themes to $BackupDir"
            foreach ($path in $Previous) {
                $backup = Join-Path $BackupDir ([IO.Path]::GetFileName($path))
                [IO.File]::Move($path, $backup)
                $saved[$path] = $backup
            }
        }

        foreach ($path in $Files.Keys) {
            $source = $Files[$path]
            # Refuse to overwrite a file that appeared after the checks.
            [IO.File]::Copy($source, $path, $false)
            $created += $path
            if (-not (Test-FileHash $path (Get-FileHash -LiteralPath $source).Hash)) {
                throw "Copy verification failed for $path"
            }
        }
    } catch {
        $failure = $_
        foreach ($path in $created) {
            try {
                [IO.File]::Delete($path)
            } catch {
                Write-Warning "Could not remove $path during rollback."
            }
        }
        foreach ($path in $saved.Keys) {
            try {
                [IO.File]::Move($saved[$path], $path)
            } catch {
                Write-Warning "Restore $path manually from $BackupDir."
            }
        }
        throw $failure
    }
}

if (-not (Test-Path -LiteralPath "$root\ANTESPORTS 28R.exe" -PathType Leaf)) {
    throw "ANT ESPORTS 28R was not found in $root."
}
if (Get-Process -Name 'ANTESPORTS 28R' -ErrorAction SilentlyContinue) {
    throw 'Exit ANT ESPORTS 28R from the system tray first.'
}

foreach ($path in $root, "$root\theme", $themeDir, "$root\video", $videoDir, $fontDir) {
    $folder = Get-Item -LiteralPath $path -Force
    if (-not $folder.PSIsContainer -or ($folder.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
        throw "Unexpected installation folder: $path"
    }
}

$manifest = Get-Content -LiteralPath "$PSScriptRoot\versions.json" -Raw | ConvertFrom-Json
$slots = Get-ThemeSlots $manifest.slots
$files = [ordered]@{}
$previous = @()

$font = Join-Path $PSScriptRoot 'ChakraPetch.ttf'
$installedFont = Join-Path $fontDir 'ChakraPetch.ttf'
if (-not (Test-Path -LiteralPath "$PSScriptRoot\ChakraPetch-OFL.txt" -PathType Leaf)) {
    throw 'Missing Chakra Petch license. Extract the full package.'
}
if (-not (Test-FileHash $font $fontHash)) {
    throw 'Missing or damaged ChakraPetch.ttf. Extract the full package.'
}
if (-not (Test-Path -LiteralPath $installedFont)) {
    $files[$installedFont] = $font
} elseif (-not (Test-FileHash $installedFont $fontHash)) {
    throw 'A different ChakraPetch.ttf already exists. Nothing changed.'
}

# Older releases may occupy slots outside the current selection.
$legacySlots = foreach ($name in $manifest.known.PSObject.Properties.Name) {
    if ($name -match '^([1-9][0-9]*)\.turtheme$') {
        [int]$Matches[1]
    }
}

:checkSlot foreach ($slot in (($slots + $legacySlots) | Sort-Object -Unique)) {
    $selected = $slots -contains $slot
    $video = "TC$slot.mp4"
    if ($slot -eq 22 -and -not $selected -and -not $manifest.known.$video) {
        $video = 'TauCeti.mp4'
    }

    # Keep the theme and its video together if either belongs to someone else.
    $pair = @("$themeDir\$slot.turtheme", "$videoDir\$video")
    $existing = @()
    foreach ($path in $pair) {
        $name = [IO.Path]::GetFileName($path)
        if ($selected) {
            $source = Join-Path $PSScriptRoot $name
            if (-not (Test-FileHash $source $manifest.current.$name)) {
                throw "Missing or damaged $name. Extract the full package."
            }
            $files[$path] = $source
        }

        if (-not (Test-Path -LiteralPath $path)) { continue }
        if (Test-FileHash $path $manifest.known.$name) {
            $existing += $path
            continue
        }

        if ($selected) {
            throw "Unrecognized theme or video in slot $slot. Nothing changed."
        }
        Write-Host "Leaving unrelated slot $slot alone."
        continue checkSlot
    }
    $previous += $existing
}

$backupDir = Join-Path $root (Get-Date -Format "'CryoBackup-'yyyyMMdd-HHmmss-fff")
Install-Files $files $previous $backupDir

Write-Host 'Installed. Restart ANT ESPORTS 28R.'
foreach ($entry in $manifest.slots.PSObject.Properties) {
    Write-Host "$($entry.Name) -> slot $($entry.Value)"
}
