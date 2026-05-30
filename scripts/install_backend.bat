@echo off
cd /d "%~dp0.."
cd backend
echo Installing Python dependencies...
pip install -r requirements.txt
echo Backend dependencies installed successfully.
