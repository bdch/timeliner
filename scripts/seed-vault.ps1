param(
  [string]$Repo = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path,
  [string]$Vault = 'C:\Users\alex\Desktop\development\obisidian-timeline-testvault'
)

$ErrorActionPreference = 'Stop'

$fixtures = Join-Path $Repo 'test-fixtures'
if (-not (Test-Path -LiteralPath $fixtures)) {
  throw "Missing fixtures: $fixtures"
}

New-Item -ItemType Directory -Force -Path $Vault | Out-Null

# Copy fixture contents into the vault root, never the wrapper folder itself.
Get-ChildItem -LiteralPath $fixtures -Force | ForEach-Object {
  Copy-Item -LiteralPath $_.FullName -Destination $Vault -Recurse -Force
}

# Enable the plugin in the test vault.
$obsidianDir = Join-Path $Vault '.obsidian'
New-Item -ItemType Directory -Force -Path $obsidianDir | Out-Null
[IO.File]::WriteAllText((Join-Path $obsidianDir 'community-plugins.json'), '["obisidian-timeline"]', [Text.UTF8Encoding]::new($false))

# Link the plugin folder to the repo root. A junction needs no admin rights.
$pluginDir = Join-Path $obsidianDir 'plugins\obisidian-timeline'
New-Item -ItemType Directory -Force -Path (Split-Path $pluginDir -Parent) | Out-Null

if (Test-Path -LiteralPath $pluginDir) {
  $item = Get-Item -LiteralPath $pluginDir -Force
  if (($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) {
    [IO.Directory]::Delete($pluginDir, $false)
  } elseif ((Get-ChildItem -LiteralPath $pluginDir -Force | Measure-Object).Count -eq 0) {
    Remove-Item -LiteralPath $pluginDir -Force
  } else {
    throw "Refusing to replace non-empty plugin folder: $pluginDir"
  }
}

New-Item -ItemType Junction -Path $pluginDir -Target $Repo | Out-Null

Write-Host "Fixtures copied to: $Vault"
Write-Host "Plugin junction:    $pluginDir -> $Repo"
Write-Host "Build with 'npm run build' in the repo, then reload the plugin in Obsidian."
