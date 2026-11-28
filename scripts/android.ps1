param([ValidateSet('debug','release','test','lint','sync')][string]$Action = 'debug')
$ErrorActionPreference = 'Stop'
$taskRepository = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
Set-Location -LiteralPath $taskRepository
$taskTools = Join-Path $taskRepository '.tmp/toolchains'
$taskVersion = (Get-Content -LiteralPath (Join-Path $taskRepository 'package.json') -Raw | ConvertFrom-Json).version
if (-not $env:JAVA_HOME -and (Test-Path -LiteralPath (Join-Path $taskTools 'jdk21'))) { $env:JAVA_HOME = Get-ChildItem -LiteralPath (Join-Path $taskTools 'jdk21') -Directory | Select-Object -First 1 -ExpandProperty FullName }
if (-not $env:ANDROID_HOME) { $env:ANDROID_HOME = Join-Path $taskTools 'android-sdk' }
if (-not (Test-Path -LiteralPath (Join-Path $env:JAVA_HOME 'bin/java.exe'))) { throw 'Set JAVA_HOME to a verified JDK 21 installation.' }
if (-not (Test-Path -LiteralPath (Join-Path $env:ANDROID_HOME 'platforms/android-36'))) { throw 'Install Android SDK Platform 36 and Build Tools 36.0.0; set ANDROID_HOME.' }
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
$env:ANDROID_USER_HOME = Join-Path $taskTools 'android-user'
$env:GRADLE_USER_HOME = Join-Path $taskTools 'gradle'
[IO.File]::WriteAllText((Join-Path $taskRepository 'apps/android/local.properties'), 'sdk.dir=' + $env:ANDROID_HOME.Replace('\','/').Replace(':','\:') + "`n")
if ($Action -in @('debug','release','sync')) {
  & pnpm build:web
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  & pnpm exec cap sync android
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}
if ($Action -eq 'sync') { exit 0 }
if ($Action -eq 'release') {
  foreach ($taskName in @('TIMOZA_ANDROID_KEYSTORE','TIMOZA_ANDROID_STORE_PASSWORD','TIMOZA_ANDROID_KEY_ALIAS','TIMOZA_ANDROID_KEY_PASSWORD')) { if (-not [Environment]::GetEnvironmentVariable($taskName)) { throw "Release signing is not configured: $taskName. Enter signing credentials locally; never put them in source or chat." } }
}
$taskGradleTask = @{debug='assembleDebug';release='assembleRelease';test='testDebugUnitTest';lint='lintDebug'}[$Action]
Push-Location -LiteralPath (Join-Path $taskRepository 'apps/android')
try { & .\gradlew.bat --no-daemon --console=plain $taskGradleTask; $taskResult = $LASTEXITCODE }
finally { Pop-Location }
if ($taskResult -ne 0) { exit $taskResult }
if ($Action -in @('debug','release')) {
  $taskArtifact = Join-Path $taskRepository "apps/android/app/build/outputs/apk/$Action/app-$Action.apk"
  $taskOutput = Join-Path $taskRepository "release/android/TIMOZA-$taskVersion-$Action.apk"
  New-Item -ItemType Directory -Path (Split-Path -Parent $taskOutput) -Force | Out-Null
  Copy-Item -LiteralPath $taskArtifact -Destination $taskOutput
  $taskHash = (Get-FileHash -LiteralPath $taskOutput -Algorithm SHA256).Hash.ToLowerInvariant()
  [IO.File]::WriteAllText(($taskOutput + '.sha256'), $taskHash + '  ' + (Split-Path -Leaf $taskOutput) + "`n")
  [pscustomobject]@{Artifact=$taskOutput;SHA256=$taskHash;Kind=$Action} | ConvertTo-Json -Compress
}
