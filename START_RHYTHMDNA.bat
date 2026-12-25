@echo off
setlocal
cd /d "%~dp0"
rem Prefer a working Python 3 installation, not merely a launcher stub.
where py >nul 2>nul
if not errorlevel 1 (
  py -3 -c "import sys; assert sys.version_info.major == 3" >nul 2>nul
  if not errorlevel 1 goto usepy
)
for /d %%P in ("%LOCALAPPDATA%\Programs\Python\Python*") do (
  if exist "%%~fP\python.exe" (
    "%%~fP\python.exe" -c "import sys; assert sys.version_info.major == 3" >nul 2>nul
    if not errorlevel 1 (
      set "PYEXE=%%~fP\python.exe"
      goto useexe
    )
  )
)
where python >nul 2>nul
if not errorlevel 1 (
  python -c "import sys; assert sys.version_info.major == 3" >nul 2>nul
  if not errorlevel 1 (
    set "PYEXE=python"
    goto useexe
  )
)
echo Python 3 is required for the tiny localhost server.
echo No packages are required. If Python is installed but cannot be found, check the installation.
goto end
:usepy
py -3 scripts\serve.py %*
goto end
:useexe
"%PYEXE%" scripts\serve.py %*
:end
pause

