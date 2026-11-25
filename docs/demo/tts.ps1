# Synthesises each narration sentence to out/demo/tts/NN.wav with the local Windows SAPI voice (no network, no credentials).
param([string]$Json = "docs/demo/narration.json", [string]$OutDir = "out/demo/tts")
Add-Type -AssemblyName System.Speech
New-Item -ItemType Directory -Force $OutDir | Out-Null
$n = Get-Content $Json -Raw | ConvertFrom-Json
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
$s.SelectVoice("Microsoft Zira Desktop")
$s.Rate = [int]$n.rate
$i = 0
foreach ($scene in $n.scenes) { foreach ($t in $scene.sentences) {
  $i++
  $path = Join-Path (Resolve-Path $OutDir) ("{0:D2}.wav" -f $i)
  $s.SetOutputToWaveFile($path)
  $s.Speak($t)
  $s.SetOutputToNull()
} }
Write-Output "synthesised $i sentences"
