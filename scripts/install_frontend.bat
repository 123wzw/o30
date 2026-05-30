@echo off
cd /d "%~dp0.."
cd frontend
echo Installing Node.js dependencies...
call npm install
echo Frontend dependencies installed successfully.
