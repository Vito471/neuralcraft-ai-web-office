@echo off
rem Restarts the AI Web Office server WITHOUT opening another window.
rem Windows that are already open reconnect by themselves within a few seconds.
cd /d "%~dp0..\.."
powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort 4747 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Get-CimInstance Win32_Process -Filter ('ProcessId=' + $_.OwningProcess) } | Where-Object { $_.CommandLine -match 'office[\\/]app[\\/]server\.js' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }"
powershell -NoProfile -WindowStyle Hidden -Command "Start-Process node -ArgumentList 'office\app\server.js','--auto-exit' -WorkingDirectory '%CD%' -WindowStyle Hidden"
