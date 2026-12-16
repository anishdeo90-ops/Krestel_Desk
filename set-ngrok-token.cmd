@echo off
title Kestrel Desk - save ngrok token
set NG="C:\Users\admin\AppData\Roaming\npm\node_modules\ngrok\bin\ngrok.exe"
echo Paste your ngrok authtoken below (right-click pastes), then press Enter.
set /p NGTOKEN=Token: 
%NG% config add-authtoken %NGTOKEN% --config "%~dp0ngrok.yml"
set NGTOKEN=
echo Starting the public address...
start "" /min %NG% http 3005 --config "%~dp0ngrok.yml" --log "%~dp0ngrok.log"
echo.
echo Done. Close this window and tell Claude.
pause
