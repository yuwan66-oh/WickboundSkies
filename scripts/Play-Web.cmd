@echo off
chcp 65001 >nul
where.exe node >nul 2>nul
if errorlevel 1 (
  echo Node.js is needed for this web build. The Windows desktop edition runs without Node.js.
  pause
  exit /b 1
)
node "%~dp0serve.mjs" --open
if errorlevel 1 pause
