@echo off
cd /d "%~dp0.."
cd frontend
echo Starting React frontend development server...
call npm run dev
