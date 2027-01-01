[CmdletBinding()]
param(
  [int]$TailChain = 3,
  [string]$RepoRoot = (Split-Path -Parent (Split-Path -Parent $PSCommandPath)),
  [string]$CodexPath = ''
)

$ErrorActionPreference = 'Continue'
$RepoRoot = (Resolve-Path -LiteralPath $RepoRoot).Path
$StateDir = Join-Path $RepoRoot '.agent'
$LogDir = Join-Path $StateDir 'auto-upgrade-logs'
$null = New-Item -ItemType Directory -Force -Path $LogDir

# A named mutex prevents an overlapping scheduled run. Task Scheduler is configured
# to queue a trigger that arrives while this process is still upgrading the repo.
$mutex = New-Object System.Threading.Mutex($false, 'Global\NocturneWebAutoUpgrade')
$hasLock = $false
try {
  try { $hasLock = $mutex.WaitOne(0) } catch [System.Threading.AbandonedMutexException] { $hasLock = $true }
  if (-not $hasLock) {
    Add-Content -LiteralPath (Join-Path $LogDir 'scheduler.log') -Value "$(Get-Date -Format o) queued because another upgrade is active"
    exit 0
  }

  if ([string]::IsNullOrWhiteSpace($CodexPath) -or -not (Test-Path -LiteralPath $CodexPath)) {
    $codexCommand = Get-Command codex -ErrorAction Stop
    $CodexPath = $codexCommand.Source
  }
  if (-not (Test-Path -LiteralPath $CodexPath)) {
    throw "Không tìm thấy Codex CLI tại $CodexPath"
  }

  $cycles = [Math]::Max(1, [Math]::Min(3, $TailChain))
  for ($cycle = 1; $cycle -le $cycles; $cycle++) {
    $stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
    $outputPath = Join-Path $LogDir "cycle-$stamp-$cycle.txt"
    $prompt = @"
Tiếp tục nâng cấp web NOCTURNE trong repo hiện tại $RepoRoot.
Đọc .agent/ANTIGRAVITY_STATE.json và các thay đổi hiện có trước khi làm việc. Chọn đúng một hạng mục BUG_HUNT, UPGRADE hoặc OPTIMIZE tiếp theo trong pendingQueue, triển khai an toàn, giữ nguyên tính năng âm thanh hiện tại, chạy các test phù hợp, chạy node sync-assets.cjs nếu index.html thay đổi, rồi cập nhật trạng thái nối đuôi. Không chờ xác nhận của người dùng. Nếu phát hiện thay đổi chưa hoàn tất từ lượt trước, tiếp tục hoàn tất thay đổi đó trước khi chọn hạng mục mới. Không dùng git reset hoặc xóa thay đổi của người dùng.
"@

    Add-Content -LiteralPath (Join-Path $LogDir 'scheduler.log') -Value "$(Get-Date -Format o) starting tail-chain cycle $cycle/$cycles"
    & $CodexPath exec --cd $RepoRoot --dangerously-bypass-approvals-and-sandbox --ephemeral --no-read-memories --output-last-message $outputPath $prompt *>&1 | Tee-Object -FilePath $outputPath -Append
    $exitCode = $LASTEXITCODE
    Add-Content -LiteralPath (Join-Path $LogDir 'scheduler.log') -Value "$(Get-Date -Format o) finished tail-chain cycle $cycle/$cycles with exit code $exitCode"
    if ($exitCode -ne 0) { break }
  }
}
catch {
  $message = "$(Get-Date -Format o) scheduler error: $($_.Exception.Message)"
  Add-Content -LiteralPath (Join-Path $LogDir 'scheduler.log') -Value $message
  Write-Error $message
  exit 1
}
finally {
  if ($hasLock) { $mutex.ReleaseMutex() }
  $mutex.Dispose()
}

