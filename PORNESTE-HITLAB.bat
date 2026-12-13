@echo off
start "HIT-LAB" /min conhost.exe powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0PORNESTE-HITLAB.ps1"
