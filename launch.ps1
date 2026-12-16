# Kestrel Desk launcher: starts the app server (hidden) if it isn't running, then opens the app in its own window.
$dir = Split-Path -Parent $MyInvocation.MyCommand.Path
$base = 'http://localhost:3005'

function Test-Up {
  try { (Invoke-WebRequest "$base/login" -UseBasicParsing -TimeoutSec 3).StatusCode -eq 200 } catch { $false }
}

if (-not (Test-Up)) {
  # First run (or after code changes were made): build once.
  if (-not (Test-Path (Join-Path $dir '.next\BUILD_ID'))) {
    Start-Process cmd.exe -ArgumentList '/c', 'npm run build > build.log 2>&1' -WorkingDirectory $dir -WindowStyle Hidden -Wait
  }
  Start-Process cmd.exe -ArgumentList '/c', 'npm run start > server.log 2>&1' -WorkingDirectory $dir -WindowStyle Hidden
  for ($i = 0; $i -lt 60 -and -not (Test-Up); $i++) { Start-Sleep -Milliseconds 500 }
}

# Public address (ngrok), once its token has been saved with set-ngrok-token.cmd.
$ngrokCfg = Join-Path $dir 'ngrok.yml'
$ngrok = Join-Path $env:APPDATA 'npm\node_modules\ngrok\bin\ngrok.exe'
if ((Test-Path $ngrokCfg) -and (Test-Path $ngrok)) {
  $running = $false
  try { $running = ((Invoke-RestMethod 'http://127.0.0.1:4040/api/tunnels' -TimeoutSec 2).tunnels | Where-Object { $_.config.addr -match '3005' }).Count -gt 0 } catch {}
  if (-not $running) {
    Start-Process $ngrok -ArgumentList 'http', '3005', '--config', "`"$ngrokCfg`"", '--log', "`"$dir\ngrok.log`"" -WindowStyle Hidden
  }
}

$chrome = @(
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
  "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
) | Where-Object { Test-Path $_ } | Select-Object -First 1

Start-Process $chrome -ArgumentList "--app=$base/dashboard", "--user-data-dir=`"$env:LOCALAPPDATA\KestrelDesk`"", '--window-size=1440,900'
