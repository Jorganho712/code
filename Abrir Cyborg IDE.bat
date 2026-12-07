@echo off
rem Abre o PyBorg Code. Pode criar um atalho deste arquivo na Area de Trabalho.
cd /d "%~dp0"
where pythonw >nul 2>nul
if %errorlevel%==0 (
  start "" pythonw "%~dp0servidor.py" %*
  exit /b
)
where pyw >nul 2>nul
if %errorlevel%==0 (
  start "" pyw -3 "%~dp0servidor.py" %*
  exit /b
)
echo Nao achei o Python. Instale o Python em https://www.python.org e tente de novo.
pause
