$ErrorActionPreference = "Stop"
$ContainerName = "pm-app"

$ExistingContainers = docker ps --all --format "{{.Names}}"
if ($LASTEXITCODE -ne 0) { throw "Unable to list Docker containers." }
if ($ExistingContainers -contains $ContainerName) {
    docker rm --force $ContainerName | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "Unable to remove the container." }
    Write-Output "Stopped and removed $ContainerName."
} else {
    Write-Output "$ContainerName is not running."
}
