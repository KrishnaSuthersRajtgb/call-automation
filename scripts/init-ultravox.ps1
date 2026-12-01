param(
    [switch]$DryRun,
    [switch]$TestCall
)

$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent $PSScriptRoot
$EnvFile = Join-Path $RootDir ".env"

if (-not (Test-Path $EnvFile)) {
    Write-Error "Missing .env file. Copy .env.example to .env and fill in your credentials first."
}

# Parse .env
$envVars = @{}
Get-Content $EnvFile | ForEach-Object {
    $line = $_.Trim()
    if ($line -and -not $line.StartsWith("#") -and $line.Contains("=")) {
        $parts = $line.Split("=", 2)
        $envVars[$parts[0].Trim()] = $parts[1].Trim()
    }
}

$apiKey = $envVars["ULTRAVOX_API_KEY"]
$voiceId = $envVars["ULTRAVOX_VOICE_ID"]
$corpusId = $envVars["ULTRAVOX_CORPUS_ID"]
$brandName = if ($envVars["BRAND_NAME"]) { $envVars["BRAND_NAME"] } else { "Glow Beauty" }
$brandCategory = if ($envVars["BRAND_CATEGORY"]) { $envVars["BRAND_CATEGORY"] } else { "skincare and makeup" }
$n8nBase = $envVars["N8N_WEBHOOK_BASE_URL"]
$handoffTarget = $envVars["HUMAN_HANDOFF_TARGET"]

$promptPath = Join-Path $RootDir "ultravox\system-prompt.md"
$promptText = (Get-Content $promptPath -Raw) `
    -replace "\[Glow Beauty\]", $brandName `
    -replace "\[skincare and makeup\]", $brandCategory

$configPath = Join-Path $RootDir "ultravox\agent-config.json"
$config = Get-Content $configPath -Raw | ConvertFrom-Json

$config.name = ($brandName -replace "\s+", "_") + "_Support_Mia"
$config.callTemplate.systemPrompt = $promptText
$config.callTemplate.voice = $voiceId
$config.callTemplate.firstSpeakerSettings.agent.text = "Hi, thanks for calling $brandName! I'm Mia. How can I help you today?"

foreach ($tool in $config.callTemplate.selectedTools) {
    if ($tool.toolName -eq "queryCorpus") {
        $tool.parameterOverrides.corpus_id = $corpusId
    }
    if ($tool.nameOverride -eq "transferToHuman") {
        $tool.parameterOverrides.target = $handoffTarget
    }
    if ($tool.temporaryTool -and $tool.temporaryTool.modelToolName -eq "lookupOrder") {
        $tool.temporaryTool.http.baseUrlPattern = "$n8nBase/lookup-order"
    }
    if ($tool.temporaryTool -and $tool.temporaryTool.modelToolName -eq "createReturnRequest") {
        $tool.temporaryTool.http.baseUrlPattern = "$n8nBase/create-return-request"
    }
}

$payloadJson = $config | ConvertTo-Json -Depth 10

if ($DryRun) {
    Write-Output "=== DRY RUN PAYLOAD ==="
    Write-Output $payloadJson
    exit 0
}

if (-not $apiKey -or $apiKey -eq "your_ultravox_api_key_here") {
    Write-Error "Please set a valid ULTRAVOX_API_KEY in .env before running without -DryRun."
}

$headers = @{
    "X-API-Key"    = $apiKey
    "Content-Type" = "application/json"
}

if ($TestCall) {
    $agentId = $envVars["ULTRAVOX_AGENT_ID"]
    if (-not $agentId) {
        Write-Error "Set ULTRAVOX_AGENT_ID in .env before starting a -TestCall."
    }
    $callBody = @{ templateContext = @{ customerName = "Test Customer" } } | ConvertTo-Json
    $res = Invoke-RestMethod -Uri "https://api.ultravox.ai/api/agents/$agentId/calls" -Method Post -Headers $headers -Body $callBody
    Write-Output "Test call created! Join URL: $($res.joinUrl)"
    exit 0
}

$response = Invoke-RestMethod -Uri "https://api.ultravox.ai/api/agents" -Method Post -Headers $headers -Body $payloadJson
Write-Output "Agent created successfully!"
Write-Output "Agent ID: $($response.agentId)"
Write-Output "Add ULTRAVOX_AGENT_ID=$($response.agentId) to your .env file."
