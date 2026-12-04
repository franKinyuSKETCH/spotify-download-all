@echo off
rem Reparo MANUAL: de dois cliques quando os botoes/Spicetify sumirem do Spotify
rem (normalmente depois de uma atualizacao do Spotify). Reaplica tudo e reinicia o Spotify.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0instalar.ps1" -Reparar
pause
