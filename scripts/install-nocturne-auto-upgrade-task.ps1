[CmdletBinding()]
param(
  [int]$TailChain = 3,
  [string]$RepoRoot = (Split-Path -Parent (Split-Path -Parent $PSCommandPath))
)

$ErrorActionPreference = 'Stop'
$RepoRoot = (Resolve-Path -LiteralPath $RepoRoot).Path
$runner = Join-Path $RepoRoot 'scripts/nocturne-auto-upgrade.ps1'
if (-not (Test-Path -LiteralPath $runner)) { throw "Không tìm thấy $runner" }

$powershell = (Get-Command powershell.exe -ErrorAction Stop).Source
$codex = (Get-Command codex -ErrorAction Stop).Source
$taskName = 'NOCTURNE Web Auto Upgrade'
$arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$runner`" -RepoRoot `"$RepoRoot`" -TailChain $TailChain -CodexPath `"$codex`""
$action = New-ScheduledTaskAction -Execute $powershell -Argument $arguments -WorkingDirectory $RepoRoot
$trigger = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(30) -RepetitionInterval (New-TimeSpan -Minutes 30) -RepetitionDuration (New-TimeSpan -Days 3650)
$trigger.Repetition.StopAtDurationEnd = $false
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances Queue

Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Settings $settings -Description 'NOCTURNE automatic web upgrade' -Force | Out-Null
Write-Output "Đã cài lịch '$taskName' chạy mỗi 30 phút với tối đa $TailChain hạng mục nối đuôi mỗi lượt."


