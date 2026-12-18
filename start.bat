@echo off
cd /d "%~dp0"
rem Der Klammerblock wird komplett eingelesen, deshalb darf git diese Datei waehrenddessen ersetzen.
(
  if exist ".git" (
    echo Suche nach Updates ...
    git fetch -q origin main && (
      git merge --ff-only origin/main || (
        echo Eigene Aenderungen blockieren das Update. Sie werden mit "git stash" gesichert.
        git stash push -m "vor Update gesichert" && git merge --ff-only origin/main
      ) || echo *** Update fehlgeschlagen. Bitte diese Meldung an Claude schicken. ***
    ) || echo *** Kein Internet. Starte die vorhandene Version. ***
  ) else (
    echo Hinweis: Ohne "git clone" gibt es keine automatischen Updates. Siehe README.
  )
  py -m pip install -q --disable-pip-version-check -r requirements.txt
  py extruder.py %*
  pause
  exit /b
)
