@echo off
rem Opens the AI Web Office as a desktop window. Everything runs on this PC (127.0.0.1 only).
cd /d "%~dp0"
rem First run: ask for the studio's details (written to office\business.md, never sent anywhere).
node office\app\setup.js
powershell -NoProfile -WindowStyle Hidden -Command "Start-Process node -ArgumentList 'office\app\server.js','--auto-exit' -WorkingDirectory '%~dp0' -WindowStyle Hidden"
powershell -NoProfile -Command "$i=0; while($i -lt 40){ try { Invoke-WebRequest -UseBasicParsing http://127.0.0.1:4747/api/state -TimeoutSec 1 | Out-Null; break } catch { Start-Sleep -Milliseconds 250; $i++ } }"
start "" msedge --app=http://127.0.0.1:4747 --start-fullscreen --user-data-dir="%LOCALAPPDATA%\AIWebOffice\edge"
