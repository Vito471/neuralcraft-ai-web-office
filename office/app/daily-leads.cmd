@echo off
rem Daily lead search for the AI Web Office (started by Windows Task Scheduler at 08:00).
cd /d "%~dp0..\.."
node office\app\run-job.js daily >> office\app\data\daily.log 2>&1
