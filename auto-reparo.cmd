@echo off
rem Reparo AUTOMATICO: de dois cliques uma vez para ativar.
rem Cria uma tarefa agendada do Windows que confere, ao entrar no Windows e a cada 30 min,
rem se o Spotify se atualizou e perdeu o Spicetify; se sim, repara sozinha.
rem Para desativar:  auto-reparo.cmd -Desativar
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0instalar.ps1" -AutoReparo %*
pause
