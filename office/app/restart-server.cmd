@echo off
rem Restarts the AI Web Office server WITHOUT opening another window.
rem Windows that are already open reconnect by themselves within a few seconds.
cd /d "%~dp0..\.."
powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \"Name='node.exe'\" | Where-Object { $_.CommandLine -like '*office\app\server.js*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }"
powershell -NoProfile -WindowStyle Hidden -Command "Start-Process node -ArgumentList 'office\app\server.js','--auto-exit' -WorkingDirectory '%CD%' -WindowStyle Hidden"
