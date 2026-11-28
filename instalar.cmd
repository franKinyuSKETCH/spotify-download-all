@echo off
rem Atalho de duplo clique para o instalar.ps1 (ignora a politica de execucao so para este script).
rem Parametros sao repassados: instalar.cmd -Verificar | -Reparar | -Desinstalar
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0instalar.ps1" %*
pause
