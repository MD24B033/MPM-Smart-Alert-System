@echo off
setlocal
echo MPM - Starting ICU recording import...
cd /d "%~dp0"
set "PYTHON_EXE=python"
set "OPENBLAS_NUM_THREADS=1"
if exist ".venv\Scripts\python.exe" set "PYTHON_EXE=.venv\Scripts\python.exe"
"%PYTHON_EXE%" -c "import sys, numpy; sys.exit(sys.version_info < (3,10))" 2>nul
if errorlevel 1 (
  echo Install Python 3.10+ and NumPy as described in README.md.
  pause
  exit /b 1
)
"%PYTHON_EXE%" -u icu.py --download
if errorlevel 1 (
  echo Some imports failed. See README.md for manual download instructions.
  pause
)
if not exist "icu-data\*.json" exit /b 1
echo Training forecast models on local recordings...
"%PYTHON_EXE%" -u forecast.py
if not errorlevel 1 (
  start "" "%~dp0web\forecasts.html"
  exit /b 0
)
echo Forecast training failed. See README.md for NumPy setup. Opening the recording viewer.
pause
start "" "%~dp0web\index.html#icu"
