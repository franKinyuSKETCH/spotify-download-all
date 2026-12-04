<#
.SYNOPSIS
    Instala o botão "Baixar toda a biblioteca" no Spotify para Windows (via Spicetify).

.DESCRIPTION
    Faz, em ordem:
      1. Confere se o Spotify DESKTOP está instalado (%APPDATA%\Spotify\Spotify.exe).
         - A versão da Microsoft Store NÃO funciona com o Spicetify. Se for ela,
           o script oferece desinstalar e instalar a versão desktop.
         - Se não houver Spotify, oferece baixar o instalador oficial.
      2. Confere se o Spicetify está instalado; se não, instala pelo script oficial.
      3. Copia a extensão baixar-tudo.js (que está NA MESMA PASTA deste script) para
         a pasta de extensões do Spicetify e a registra na configuração.
      4. Roda "spicetify apply" (reinicia o Spotify já com o botão).

    Nada é instalado/desinstalado sem perguntar antes (exceto o passo 3, que só
    copia um arquivo para a pasta do Spicetify).

.PARAMETER Verificar
    Só mostra o estado (Spotify, Spicetify, extensão). Não altera nada.
    É o primeiro comando a rodar quando algo parar de funcionar.

.PARAMETER Reparar
    Use depois que o Spotify se atualizar sozinho e o botão sumir:
    atualiza o Spicetify e reaplica tudo.

.PARAMETER Desinstalar
    Remove só a extensão baixar-tudo.js (o Spicetify continua instalado).

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\instalar.ps1
    powershell -ExecutionPolicy Bypass -File .\instalar.ps1 -Verificar
    powershell -ExecutionPolicy Bypass -File .\instalar.ps1 -Reparar

.NOTES
    Criado em 2026-11-28. Testado com: Spotify 1.3.11.2657, Spicetify 2.46.7.
    Compatível com Windows PowerShell 5.1 e PowerShell 7 (não use sintaxe só do 7,
    como ?? ou ?:, porque o .cmd roda no 5.1).
    Deve ser rodado como usuário comum (NÃO como administrador): o instalador do
    Spotify e o do Spicetify recusam rodar como admin.
    Este arquivo é salvo em UTF-8 COM BOM, senão o PowerShell 5.1 estraga os acentos.
    Veja README.md para o guia de manutenção.
#>

[CmdletBinding()]
param(
    [switch]$Verificar,
    [switch]$Reparar,
    [switch]$Desinstalar
)

$ErrorActionPreference = 'Stop'

# --- Constantes (caminhos e URLs; se algo mudar de lugar, é aqui) ------------
$NomeExtensao       = 'baixar-tudo.js'
$ArquivoExtensao    = Join-Path $PSScriptRoot $NomeExtensao
$SpotifyDir         = Join-Path $env:APPDATA 'Spotify'
$SpotifyExe         = Join-Path $SpotifyDir 'Spotify.exe'
$SpotifyPrefs       = Join-Path $SpotifyDir 'prefs'          # só existe depois do 1º login
$SpotifyStorePacote = 'SpotifyAB.SpotifyMusic'               # nome do pacote da Microsoft Store
$SpotifySetupUrl    = 'https://download.scdn.co/SpotifySetup.exe'   # instalador oficial
$SpicetifyInstallUrl = 'https://raw.githubusercontent.com/spicetify/cli/main/install.ps1'  # script oficial
$SpicetifyExePadrao = Join-Path $env:LOCALAPPDATA 'spicetify\spicetify.exe'

# --- Helpers de saída -------------------------------------------------------
function Write-Etapa([string]$t) { Write-Host ''; Write-Host "==> $t" -ForegroundColor Cyan }
function Write-Ok([string]$t)    { Write-Host "    [ok] $t" -ForegroundColor Green }
function Write-Aviso([string]$t) { Write-Host "    [!]  $t" -ForegroundColor Yellow }
function Write-Erro([string]$t)  { Write-Host "    [x]  $t" -ForegroundColor Red }

function Confirmar([string]$pergunta) {
    $r = Read-Host "    $pergunta [s/N]"
    return ($r -match '^(s|sim|y|yes)$')
}

function Sair([int]$codigo) {
    # Mantém a janela aberta quando rodado com duplo clique (instalar.cmd).
    Write-Host ''
    exit $codigo
}

# --- Detecção ---------------------------------------------------------------
function Test-Admin {
    $id = [Security.Principal.WindowsIdentity]::GetCurrent()
    return (New-Object Security.Principal.WindowsPrincipal $id).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}

function Get-SpotifyDesktopVersao {
    if (Test-Path $SpotifyExe) { return (Get-Item $SpotifyExe).VersionInfo.ProductVersion }
    return $null
}

function Get-SpotifyStore {
    return Get-AppxPackage -Name $SpotifyStorePacote -ErrorAction SilentlyContinue
}

# Acha o spicetify.exe mesmo logo após instalar (quando o PATH da sessão ainda é o antigo).
function Get-SpicetifyExe {
    $cmd = Get-Command spicetify -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
    if (Test-Path $SpicetifyExePadrao) { return $SpicetifyExePadrao }
    return $null
}

# Roda o spicetify, mostra a saída e devolve $true se não houve erro.
# O spicetify nem sempre sai com código != 0 em erro, então também procuramos
# linhas começando com "error" na saída.
function Invoke-Spicetify([string[]]$argumentos) {
    # 'Continue' local: no PowerShell 5.1, com 'Stop', qualquer linha em stderr
    # de um programa nativo vira exceção e derrubaria o script.
    $ErrorActionPreference = 'Continue'
    $exe = Get-SpicetifyExe
    if (-not $exe) { throw 'spicetify não encontrado.' }
    Write-Host "    > spicetify $($argumentos -join ' ')" -ForegroundColor DarkGray
    # Remove códigos de cor ANSI para conseguir procurar "error" na saída.
    $saida = & $exe @argumentos 2>&1 | ForEach-Object { ("$_" -replace "\x1b\[[0-9;]*m", '') }
    # Esconde ruído: animação do spinner ("- Fazendo x", "\ Fazendo x"...), linhas
    # vazias e o "RemoteException" que o PowerShell 5.1 gera para stderr vazio.
    $saida |
        Where-Object { $_.Trim() -and $_ -notmatch 'RemoteException' -and $_ -notmatch '^\s*[-\\|/] ' -and $_ -notmatch 'Patching files \[' } |
        ForEach-Object { Write-Host "      $($_.Trim())" }
    $linhasErro = @($saida | Where-Object { $_ -match '^\s*error' })
    $temErro = ($LASTEXITCODE -ne 0) -or ($linhasErro.Count -gt 0)
    return (-not $temErro)
}

function Get-SpicetifyValor([string[]]$argumentos) {
    $ErrorActionPreference = 'Continue'
    $exe = Get-SpicetifyExe
    return ((& $exe @argumentos 2>$null) | Out-String).Trim()
}

# Lê a lista "extensions = a.js|b.js" do config-xpui.ini.
function Get-ExtensoesConfiguradas {
    $cfg = Get-SpicetifyValor @('-c')
    if (-not $cfg -or -not (Test-Path $cfg)) { return @() }
    $linha = Select-String -Path $cfg -Pattern '^\s*extensions\s*=' | Select-Object -First 1
    if (-not $linha) { return @() }
    $valor = ($linha.Line -split '=', 2)[1].Trim()
    if (-not $valor) { return @() }
    return $valor -split '\|' | ForEach-Object { $_.Trim() } | Where-Object { $_ }
}

function Get-PastaExtensoes {
    $userdata = Get-SpicetifyValor @('path', 'userdata')
    if (-not $userdata) { $userdata = Join-Path $env:APPDATA 'spicetify' }
    return Join-Path $userdata 'Extensions'
}

# Aplica as modificações. Se falhar (ex.: nunca foi feito backup, ou o Spotify
# atualizou), tenta "backup apply" e depois "restore backup apply".
function Invoke-Aplicar {
    if (Invoke-Spicetify @('apply')) { return $true }
    Write-Aviso 'apply falhou; tentando "backup apply"...'
    if (Invoke-Spicetify @('backup', 'apply')) { return $true }
    Write-Aviso 'tentando "restore backup apply"...'
    return (Invoke-Spicetify @('restore', 'backup', 'apply'))
}

# --- Instalação do Spotify desktop -----------------------------------------
function Install-SpotifyDesktop {
    $setup = Join-Path $env:TEMP 'SpotifySetup.exe'
    Write-Host "    Baixando o instalador oficial de $SpotifySetupUrl ..."
    Invoke-WebRequest -Uri $SpotifySetupUrl -OutFile $setup -UseBasicParsing
    Write-Host '    Rodando o instalador (siga a janela do Spotify)...'
    Start-Process -FilePath $setup
    # O instalador abre o Spotify sozinho no fim; esperamos o exe aparecer.
    for ($i = 0; $i -lt 300 -and -not (Test-Path $SpotifyExe); $i++) { Start-Sleep -Seconds 1 }
    if (-not (Test-Path $SpotifyExe)) { throw 'O Spotify não apareceu em %APPDATA%\Spotify depois de 5 minutos.' }
    Write-Ok "Spotify desktop instalado ($(Get-SpotifyDesktopVersao))."
}

# =============================================================================
#  MODO -Verificar : só relatório, não altera nada
# =============================================================================
function Show-Estado {
    $tudoOk = $true

    Write-Etapa 'Spotify'
    $v = Get-SpotifyDesktopVersao
    if ($v) { Write-Ok "Desktop instalado: $v ($SpotifyExe)" } else { Write-Erro 'Spotify desktop não encontrado.'; $tudoOk = $false }
    if (Get-SpotifyStore) { Write-Aviso 'Versão da Microsoft Store também está instalada (incompatível com Spicetify).' }
    if (Test-Path $SpotifyPrefs) { Write-Ok 'Já foi feito login (arquivo prefs existe).' } else { Write-Aviso 'Arquivo prefs não existe: abra o Spotify e faça login uma vez.'; $tudoOk = $false }

    Write-Etapa 'Spicetify'
    $exe = Get-SpicetifyExe
    if ($exe) {
        Write-Ok "Instalado: $(Get-SpicetifyValor @('-v')) ($exe)"
        Write-Ok "Config: $(Get-SpicetifyValor @('-c'))"
        # O Spotify, ao se atualizar, apaga o patch, e a config continua igual.
        # Por isso conferimos o arquivo que o Spicetify injeta na interface.
        if (Test-Path (Join-Path $SpotifyDir 'Apps\xpui\helper\spicetifyWrapper.js')) {
            Write-Ok 'Patch aplicado no Spotify (spicetifyWrapper.js presente).'
        } else {
            Write-Erro 'O Spotify está SEM o patch do Spicetify (provavelmente se atualizou). Rode com -Reparar.'
            $tudoOk = $false
        }
    } else { Write-Erro 'Spicetify não instalado.'; $tudoOk = $false }

    Write-Etapa 'Extensão baixar-tudo.js'
    if ($exe) {
        $destino = Join-Path (Get-PastaExtensoes) $NomeExtensao
        if (Test-Path $destino) {
            Write-Ok "Arquivo instalado: $destino"
            if ((Test-Path $ArquivoExtensao) -and ((Get-FileHash $destino).Hash -ne (Get-FileHash $ArquivoExtensao).Hash)) {
                Write-Aviso 'O arquivo instalado é diferente do desta pasta (rode o instalar.ps1 de novo para atualizar).'
            }
        } else { Write-Erro 'Arquivo não está na pasta de extensões.'; $tudoOk = $false }

        $lista = @(Get-ExtensoesConfiguradas)
        if ($lista -contains $NomeExtensao) { Write-Ok "Registrada na config (extensions = $($lista -join '|'))" }
        else { Write-Erro 'Não registrada na config do Spicetify.'; $tudoOk = $false }
    }

    Write-Host ''
    if ($tudoOk) {
        Write-Ok 'Tudo certo na instalação. Se o botão não aparece mesmo assim, o Spotify provavelmente atualizou: rode com -Reparar.'
        Write-Host '    Para checar a parte que roda dentro do Spotify, veja "Quando quebrar", passo 3, no README.md.'
    } else {
        Write-Aviso 'Há pendências: rode o instalar.ps1 sem parâmetros.'
    }
    return $tudoOk
}

# =============================================================================
#  Execução
# =============================================================================
Write-Host 'Spotify - Baixar toda a biblioteca (instalador)' -ForegroundColor White

if ($Verificar) { if (Show-Estado) { Sair 0 } else { Sair 1 } }

if (Test-Admin) {
    Write-Erro 'Não rode como administrador: o Spotify e o Spicetify recusam instalar assim. Abra o PowerShell normal.'
    Sair 1
}

# --- -Desinstalar ------------------------------------------------------------
if ($Desinstalar) {
    Write-Etapa 'Removendo a extensão'
    if (-not (Get-SpicetifyExe)) { Write-Erro 'Spicetify não instalado, nada a remover.'; Sair 1 }
    if ((Get-ExtensoesConfiguradas) -contains $NomeExtensao) {
        # Sufixo "-" remove o item da lista no spicetify config.
        [void](Invoke-Spicetify @('config', 'extensions', "$NomeExtensao-"))
    }
    $destino = Join-Path (Get-PastaExtensoes) $NomeExtensao
    if (Test-Path $destino) { Remove-Item $destino; Write-Ok "Arquivo removido: $destino" }
    if (Invoke-Aplicar) { Write-Ok 'Extensão removida.'; Sair 0 } else { Sair 1 }
}

# --- -Reparar ----------------------------------------------------------------
if ($Reparar) {
    Write-Etapa 'Reparando depois de atualização do Spotify'
    if (-not (Get-SpicetifyExe)) { Write-Erro 'Spicetify não instalado: rode sem parâmetros.'; Sair 1 }
    [void](Invoke-Spicetify @('upgrade'))      # atualiza o próprio Spicetify (pode já estar na última)
    # Garante que a versão mais nova da extensão desta pasta está instalada.
    if (Test-Path $ArquivoExtensao) {
        $pasta = Get-PastaExtensoes
        New-Item -ItemType Directory -Force -Path $pasta | Out-Null
        Copy-Item $ArquivoExtensao (Join-Path $pasta $NomeExtensao) -Force
    }
    # Ordem importa (aprendido em 2026-12-03, Spotify 1.3.11 -> 1.3.12): o
    # "spicetify upgrade" acima já refaz o backup quando o Spotify atualizou.
    # Rodar "backup apply" de novo em seguida falhava e o fallback
    # "restore backup apply" deixava o Spotify SEM patch. Então: tenta "apply"
    # primeiro e só usa backup/restore se ele falhar (Invoke-Aplicar).
    if (Invoke-Aplicar) { Write-Ok 'Reparado.'; Sair 0 }
    Write-Erro 'Não deu para reparar automaticamente. Veja "Quando quebrar" no README.md.'
    Sair 1
}

# --- Instalação normal -------------------------------------------------------
if (-not (Test-Path $ArquivoExtensao)) {
    Write-Erro "Não achei $NomeExtensao ao lado deste script ($PSScriptRoot)."
    Sair 1
}

# 1. Spotify
Write-Etapa '1/4 Verificando o Spotify'
$versaoDesktop = Get-SpotifyDesktopVersao
$store = Get-SpotifyStore

if ($versaoDesktop) {
    Write-Ok "Spotify desktop encontrado ($versaoDesktop)."
    if ($store) { Write-Aviso 'A versão da Microsoft Store também está instalada. Ela não será modificada; use a versão desktop.' }
}
elseif ($store) {
    Write-Aviso 'Só a versão da Microsoft Store está instalada, e ela não funciona com o Spicetify.'
    Write-Host  '    Dá para desinstalar a da Store e instalar a versão desktop oficial.'
    Write-Host  '    (Músicas baixadas na versão da Store serão perdidas; seu login e playlists não.)'
    if (-not (Confirmar 'Desinstalar a versão da Store e instalar a desktop?')) { Write-Erro 'Cancelado.'; Sair 1 }
    Get-Process Spotify -ErrorAction SilentlyContinue | Stop-Process -Force
    $store | Remove-AppxPackage
    Write-Ok 'Versão da Store removida.'
    Install-SpotifyDesktop
}
else {
    Write-Aviso 'Spotify não está instalado.'
    if (-not (Confirmar 'Baixar e instalar o Spotify desktop oficial?')) { Write-Erro 'Cancelado.'; Sair 1 }
    Install-SpotifyDesktop
}

# O Spicetify precisa do arquivo prefs, que o Spotify só cria depois do 1º login.
if (-not (Test-Path $SpotifyPrefs)) {
    Write-Aviso 'Abra o Spotify, faça login e deixe ele carregar a tela inicial.'
    Read-Host '    Depois disso, aperte Enter aqui para continuar'
    if (-not (Test-Path $SpotifyPrefs)) { Write-Erro "Ainda não existe $SpotifyPrefs."; Sair 1 }
}

# 2. Spicetify
Write-Etapa '2/4 Verificando o Spicetify'
if (Get-SpicetifyExe) {
    Write-Ok "Spicetify encontrado ($(Get-SpicetifyValor @('-v')))."
} else {
    Write-Aviso 'Spicetify não está instalado.'
    if (-not (Confirmar "Instalar o Spicetify pelo script oficial ($SpicetifyInstallUrl)?")) { Write-Erro 'Cancelado.'; Sair 1 }
    # O script oficial pode perguntar se você quer o Marketplace (a loja do carrinho).
    # Roda em um processo separado para que um "exit" dentro dele não encerre este script.
    & powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "Invoke-WebRequest -UseBasicParsing '$SpicetifyInstallUrl' | Invoke-Expression"
    if (-not (Get-SpicetifyExe)) { Write-Erro 'O Spicetify não foi encontrado depois da instalação.'; Sair 1 }
    Write-Ok "Spicetify instalado ($(Get-SpicetifyValor @('-v')))."
}

# 3. Extensão
Write-Etapa '3/4 Instalando a extensão'
$pasta = Get-PastaExtensoes
New-Item -ItemType Directory -Force -Path $pasta | Out-Null
Copy-Item $ArquivoExtensao (Join-Path $pasta $NomeExtensao) -Force
Write-Ok "Copiada para $pasta"

if ((Get-ExtensoesConfiguradas) -contains $NomeExtensao) {
    Write-Ok 'Já estava registrada na config.'
} else {
    if (-not (Invoke-Spicetify @('config', 'extensions', $NomeExtensao))) { Write-Erro 'Falha ao registrar a extensão.'; Sair 1 }
    Write-Ok 'Registrada na config.'
}

# 4. Aplicar
Write-Etapa '4/4 Aplicando (o Spotify vai reiniciar)'
if (Invoke-Aplicar) {
    Write-Host ''
    Write-Ok 'Pronto! Os botões Baixar e Pausar aparecem ao lado do carrinho, na barra superior do Spotify.'
    Write-Host '    Baixar: clique uma vez e de novo em até 5 s para confirmar.'
    Sair 0
} else {
    Write-Erro 'O "spicetify apply" falhou. Veja "Quando quebrar" no README.md.'
    Sair 1
}
