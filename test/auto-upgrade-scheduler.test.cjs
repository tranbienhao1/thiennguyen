const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const RUNNER = path.join(ROOT, 'scripts', 'nocturne-auto-upgrade.ps1');
const INSTALLER = path.join(ROOT, 'scripts', 'install-nocturne-auto-upgrade-task.ps1');

test('Windows auto-upgrade runner keeps scheduled work serialized and tail-chained', () => {
  assert.ok(fs.existsSync(RUNNER));
  const source = fs.readFileSync(RUNNER, 'utf8');
  assert.match(source, /Global\\NocturneWebAutoUpgrade/);
  assert.match(source, /WaitOne\(0\)/);
  assert.ok(source.includes('$cycles = [Math]::Max(1, [Math]::Min(3, $TailChain))') || source.includes('$cycles = [Math].Max(1, [Math].Min(3, $TailChain))'));
  assert.match(source, /for \(\$cycle = 1; \$cycle -le \$cycles; \$cycle\+\+\)/);
  assert.match(source, /CodexPath exec/);
  assert.match(source, /IsNullOrWhiteSpace\(\$CodexPath\).*Test-Path -LiteralPath \$CodexPath/);
  assert.match(source, /ANTIGRAVITY_STATE\.json/);
  assert.match(source, /sync-assets\.cjs/);
});

test('Windows installer schedules a queued 30-minute repetition', () => {
  assert.ok(fs.existsSync(INSTALLER));
  const source = fs.readFileSync(INSTALLER, 'utf8');
  assert.match(source, /New-ScheduledTaskTrigger -Once -At \(Get-Date\)\.AddMinutes\(30\)/);
  assert.match(source, /RepetitionInterval \(New-TimeSpan -Minutes 30\)/);
  assert.match(source, /StopAtDurationEnd = \$false/);
  assert.match(source, /-MultipleInstances Queue/);
  assert.match(source, /NOCTURNE Web Auto Upgrade/);
});

