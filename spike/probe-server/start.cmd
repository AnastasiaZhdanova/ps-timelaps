@echo off
rem S4 launch test: the plugin tries to start this file via uxp.shell.openPath.
cd /d "%~dp0"
start "ps-tl probe server" node server.mjs
