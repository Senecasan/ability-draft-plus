$ErrorActionPreference = 'Stop'

$TrainingDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$VenvDir = Join-Path $TrainingDir '.venv-capture'
$PythonExe = Join-Path $VenvDir 'Scripts\python.exe'
$Requirements = Join-Path $TrainingDir 'requirements-capture.txt'

if (-not (Test-Path $PythonExe)) {
    $PythonLauncher = Get-Command py -ErrorAction SilentlyContinue
    if ($null -ne $PythonLauncher) {
        & py -3.11 -m venv $VenvDir
    }
    else {
        $PythonCommand = Get-Command python -ErrorAction SilentlyContinue
        if ($null -eq $PythonCommand) {
            throw 'Python 3.11 was not found. Install Python 3.11 and try again.'
        }
        $DetectedVersion = & python -c "import sys; print(f'{sys.version_info.major}.{sys.version_info.minor}')"
        if ($DetectedVersion -ne '3.11') {
            throw "Python 3.11 is required; found $DetectedVersion."
        }
        & python -m venv $VenvDir
    }
    if ($LASTEXITCODE -ne 0) {
        throw 'Failed to create the training capture virtual environment.'
    }
}

if (-not (Test-Path $PythonExe)) {
    throw "The capture environment was not created at $PythonExe."
}

& $PythonExe -m pip install --disable-pip-version-check --upgrade pip
if ($LASTEXITCODE -ne 0) {
    throw 'Failed to upgrade pip in the capture environment.'
}

& $PythonExe -m pip install --disable-pip-version-check -r $Requirements
if ($LASTEXITCODE -ne 0) {
    throw 'Failed to install image-capture dependencies.'
}

Write-Host ''
Write-Host 'Capture environment is ready.'
Write-Host "Python: $PythonExe"
Write-Host 'Dependencies: Pillow only. No AWS credentials were installed or configured.'
