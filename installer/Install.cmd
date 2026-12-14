@echo off
cd /d "%~dp0"
powershell.exe -NoProfile -Command "Start-Process powershell.exe -Verb RunAs -Wait -ArgumentList '-NoProfile -NoExit -ExecutionPolicy Bypass -File Install.ps1' -WorkingDirectory (Get-Location).Path"
