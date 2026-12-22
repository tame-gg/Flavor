$ErrorActionPreference = "Stop"
$setup = Get-ChildItem dist\*-setup.exe | Select-Object -First 1
$dir = Join-Path $env:LOCALAPPDATA "Flavor"
trap { Get-Content (Join-Path $dir "flavord.log") -Tail 20 -ErrorAction SilentlyContinue; break }
$runKey = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Run"
$ctl = Join-Path $dir "flavorctl.exe"

$daemon = Join-Path $dir "flavord.exe"
$helper = Join-Path $dir "flavor-netd.exe"
$stale = Join-Path $env:TEMP "flavor-stale"

function Set-Stale($exe) {
    $f = [IO.File]::Open($exe, "Append")
    try { $f.WriteByte(0) } finally { $f.Close() }
}

function Invoke-Setup($exe, $arguments = "/S") {
    $p = Start-Process $exe -ArgumentList $arguments -PassThru
    if (-not $p.WaitForExit(300000)) { $p.Kill(); throw "$exe did not finish within 5 minutes" }
    if ($p.ExitCode -ne 0) { throw "$exe exited with $($p.ExitCode)" }
}

Invoke-Setup $setup.FullName
if (-not (Get-ItemProperty $runKey -ErrorAction SilentlyContinue)."Flavor daemon") { throw "installer did not add the Run entry" }
for ($i = 0; $i -lt 30 -and -not (Get-Process flavord -ErrorAction SilentlyContinue); $i++) { Start-Sleep 1 }
if (-not (Get-Process flavord -ErrorAction SilentlyContinue)) { throw "installer did not start flavord" }

& $ctl --version
if ($LASTEXITCODE -ne 0) { throw "flavorctl --version failed" }
for ($i = 0; $i -lt 30; $i++) { & $ctl info; if ($LASTEXITCODE -eq 0) { break }; Start-Sleep 1 }
if ($LASTEXITCODE -ne 0) { throw "flavorctl info failed" }
$diag = & $ctl diag | Out-String
$diag
if ($LASTEXITCODE -ne 0) { throw "flavorctl diag failed" }
if ($diag -notmatch "backend wincred, state available") { throw "diag does not report an available Windows Credential Manager" }
if (-not (Test-Path (Join-Path $dir "flavord.log"))) { throw "flavord did not write its log file" }

Invoke-Setup $setup.FullName
for ($i = 0; $i -lt 30 -and -not (Get-Process flavord -ErrorAction SilentlyContinue); $i++) { Start-Sleep 1 }
for ($i = 0; $i -lt 30; $i++) { & $ctl info; if ($LASTEXITCODE -eq 0) { break }; Start-Sleep 1 }
if ($LASTEXITCODE -ne 0) { throw "flavord did not come back after reinstalling" }

$released = (Get-FileHash $daemon).Hash
New-Item -ItemType Directory -Force $stale | Out-Null
Copy-Item $helper, (Join-Path $dir "wintun.dll") $stale
Set-Stale (Join-Path $stale "flavor-netd.exe")
& (Join-Path $stale "flavor-netd.exe") install
if ($LASTEXITCODE -ne 0) { throw "installing the outdated flavor-netd failed" }
& $helper check
if ($LASTEXITCODE -eq 0) { throw "check does not notice an outdated flavor-netd" }
$old = Get-Process flavord
$old | Stop-Process -Force
$old | Wait-Process -Timeout 30
Set-Stale $daemon
$old = Start-Process $daemon -PassThru

Invoke-Setup $setup.FullName @("/P", "/UPDATE", "/R", "/ARGS")
if ((Get-FileHash $daemon).Hash -ne $released) { throw "the update did not replace flavord" }
if (-not $old.HasExited) { throw "the update left the old flavord running" }
& $helper check
if ($LASTEXITCODE -ne 0) { throw "the update did not replace flavor-netd" }
if ((Get-Service flavor-netd).Status -ne "Running") { throw "the update did not restart flavor-netd" }
for ($i = 0; $i -lt 30; $i++) { & $ctl info; if ($LASTEXITCODE -eq 0) { break }; Start-Sleep 1 }
if ($LASTEXITCODE -ne 0) { throw "flavord did not come back after the update" }
if (Get-Process explorer -ErrorAction SilentlyContinue) {
    for ($i = 0; $i -lt 30 -and -not (Get-Process flavor-desktop -ErrorAction SilentlyContinue); $i++) { Start-Sleep 1 }
    if (-not (Get-Process flavor-desktop -ErrorAction SilentlyContinue)) { throw "the update did not reopen the app" }
    Stop-Process -Name flavor-desktop -Force
} else {
    "no desktop shell here, so the installer cannot reopen the app; not checked"
}
& $helper uninstall
if ($LASTEXITCODE -ne 0) { throw "flavor-netd uninstall failed" }
Remove-Item -Recurse -Force $stale

Invoke-Setup (Join-Path $dir "uninstall.exe")
for ($i = 0; $i -lt 60 -and (Test-Path $ctl); $i++) { Start-Sleep 1 }
if (Test-Path $ctl) { throw "uninstall left flavorctl.exe behind" }
if ((Get-ItemProperty $runKey -ErrorAction SilentlyContinue)."Flavor daemon") { throw "uninstall left the Run entry" }
if (Get-Process flavord -ErrorAction SilentlyContinue) { throw "uninstall left flavord running" }
if (-not (Test-Path (Join-Path $dir "database"))) { throw "uninstall removed the network database" }
"installer smoke test passed"
