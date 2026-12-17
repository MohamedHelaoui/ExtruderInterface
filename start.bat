@echo off
cd /d "%~dp0"
rem Der Klammerblock wird komplett eingelesen, deshalb darf git diese Datei waehrenddessen ersetzen.
(
  if exist ".git" (
    echo Suche nach Updates ...
    git pull --ff-only
    if errorlevel 1 echo. & echo *** Kein Update moeglich, kein Internet oder eigene Aenderungen. Starte die vorhandene Version. *** & echo.
  ) else (
    echo Hinweis: Ohne "git clone" gibt es keine automatischen Updates. Siehe README.
  )
  py -m pip install -q --disable-pip-version-check -r requirements.txt
  py extruder.py %*
  pause
  exit /b
)
