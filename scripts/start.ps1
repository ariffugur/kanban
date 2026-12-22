param(
    [int]$Port = $(if ($env:PORT) { [int]$env:PORT } else { 8000 })
)

$ErrorActionPreference = "Stop"
$RootDir = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$ImageName = "pm-app:local"
$ContainerName = "pm-app"
$DataDir = Join-Path $RootDir "data"

New-Item -ItemType Directory -Force -Path $DataDir | Out-Null

docker build -t $ImageName $RootDir
if ($LASTEXITCODE -ne 0) { throw "Docker image build failed." }

$ExistingContainers = docker ps --all --format "{{.Names}}"
if ($LASTEXITCODE -ne 0) { throw "Unable to list Docker containers." }
if ($ExistingContainers -contains $ContainerName) {
    docker rm --force $ContainerName | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "Unable to remove the existing container." }
}

$DockerRunArgs = @(
    "run", "--detach", "--name", $ContainerName,
    "--publish", "127.0.0.1:${Port}:8000",
    "--volume", "${DataDir}:/app/data"
)
$EnvFile = Join-Path $RootDir ".env"
if (Test-Path -LiteralPath $EnvFile) {
    $DockerRunArgs += @("--env-file", $EnvFile)
}
$DockerRunArgs += $ImageName
& docker @DockerRunArgs
if ($LASTEXITCODE -ne 0) { throw "Container start failed." }

$Ready = $false
for ($Attempt = 0; $Attempt -lt 30 -and -not $Ready; $Attempt++) {
    try {
        $Health = Invoke-RestMethod -Uri "http://127.0.0.1:$Port/api/health" -TimeoutSec 2
        $Ready = $Health.status -eq "ok"
    } catch {
        Start-Sleep -Seconds 1
    }
}

if (-not $Ready) {
    docker logs $ContainerName
    throw "The application did not become ready within 30 seconds."
}

Write-Output "Project Management MVP is available at http://localhost:$Port"
