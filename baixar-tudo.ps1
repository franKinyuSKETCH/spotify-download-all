# baixar-tudo.ps1
# Manda o Spotify (com Spicetify + extensão baixar-tudo.js) baixar toda a biblioteca, pela linha de comando.
# Funciona abrindo o Spotify com a porta de depuração local e chamando window.BaixarTudo.run().
#
# Uso:  powershell -ExecutionPolicy Bypass -File .\baixar-tudo.ps1

param(
    [int]$Porta = 9229,
    [string]$SpotifyExe = "$env:APPDATA\Spotify\Spotify.exe"
)

$ErrorActionPreference = 'Stop'

function Get-SpotifyPage {
    try {
        $alvos = Invoke-RestMethod "http://127.0.0.1:$Porta/json" -TimeoutSec 2
        return $alvos | Where-Object { $_.type -eq 'page' -and $_.webSocketDebuggerUrl } | Select-Object -First 1
    } catch { return $null }
}

$pagina = Get-SpotifyPage
if (-not $pagina) {
    if (-not (Test-Path $SpotifyExe)) { throw "Spotify.exe não encontrado em $SpotifyExe (use -SpotifyExe)." }
    if (Get-Process Spotify -ErrorAction SilentlyContinue) {
        Write-Host "Reiniciando o Spotify com a porta de depuração..."
        Stop-Process -Name Spotify -Force
        Start-Sleep -Seconds 2
    } else {
        Write-Host "Abrindo o Spotify..."
    }
    Start-Process $SpotifyExe "--remote-debugging-port=$Porta"
    for ($i = 0; $i -lt 60 -and -not $pagina; $i++) { Start-Sleep -Seconds 1; $pagina = Get-SpotifyPage }
    if (-not $pagina) { throw "O Spotify não abriu a porta $Porta a tempo." }
}

# Espera a extensão carregar e roda o download.
$js = @'
(async () => {
  for (let i = 0; i < 120 && !window.BaixarTudo; i++) await new Promise(r => setTimeout(r, 500));
  if (!window.BaixarTudo) return JSON.stringify({ status: "extensao-nao-carregada" });
  return JSON.stringify(await window.BaixarTudo.run());
})()
'@

$msg = @{
    id     = 1
    method = 'Runtime.evaluate'
    params = @{ expression = $js; awaitPromise = $true; returnByValue = $true }
} | ConvertTo-Json -Depth 5 -Compress

$ct = [Threading.CancellationToken]::None
$ws = New-Object System.Net.WebSockets.ClientWebSocket
$ws.ConnectAsync([Uri]$pagina.webSocketDebuggerUrl, $ct).Wait()

$bytes = [Text.Encoding]::UTF8.GetBytes($msg)
$ws.SendAsync((New-Object 'ArraySegment[byte]' (,$bytes)), 'Text', $true, $ct).Wait()

Write-Host "Coletando a biblioteca e enviando downloads (pode levar alguns minutos)..."

$buffer = New-Object byte[] 65536
$resposta = $null
while (-not $resposta) {
    $sb = New-Object System.Text.StringBuilder
    do {
        $r = $ws.ReceiveAsync((New-Object 'ArraySegment[byte]' (,$buffer)), $ct).Result
        [void]$sb.Append([Text.Encoding]::UTF8.GetString($buffer, 0, $r.Count))
    } while (-not $r.EndOfMessage)
    $obj = $sb.ToString() | ConvertFrom-Json
    if ($obj.id -eq 1) { $resposta = $obj }
}
$ws.Dispose()

if ($resposta.result.exceptionDetails) {
    throw "Erro no Spotify: $($resposta.result.exceptionDetails.text)"
}

$res = $resposta.result.result.value | ConvertFrom-Json
switch ($res.status) {
    'ok'                     { Write-Host "Pronto: $($res.enviados) de $($res.encontrados) enviados pra download."
                               if ($res.falhas.Count) { Write-Host "Falhas:"; $res.falhas | ForEach-Object { Write-Host "  $_" } } }
    'ja-rodando'             { Write-Host "Já tem um download em andamento." }
    'extensao-nao-carregada' { Write-Host "A extensão baixar-tudo.js não está ativa. Rode: spicetify config extensions baixar-tudo.js; spicetify apply" }
    default                  { Write-Host "Erro: $($res.erro)" }
}
