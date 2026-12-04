# Spotify Download All

**Download your whole Spotify library for offline listening with one click, and pause/resume the queue.** A [Spicetify](https://spicetify.app) extension for the Spotify desktop app on Windows.

[English](#english) · [Português](#português)

![Buttons next to the Marketplace cart: cart, Download all, and Resume (paused). On the left, Spotify's own "Baixando 301 of 485" (Downloading) counter.](docs/botoes.png)

## English

Spotify only lets you download one playlist or album at a time. This adds two round buttons to the top bar, next to the Spicetify Marketplace cart:

- **Download all** (arrow): marks every playlist, saved album and your Liked Songs for offline download. It asks for a second click within 5 seconds, so a stray click doesn't queue thousands of songs.
- **Pause / Resume** (‖ / ▶): pauses the download queue and resumes it later. The pause survives restarts.

It doesn't download anything by itself. It presses the same download button Spotify already has, for you, on each item. Spotify's own limits still apply: Premium is required, and the cap is about 10,000 songs per device.

### Quick install

1. Install the **Spotify desktop app** from spotify.com (the Microsoft Store version does not work with Spicetify) and log in once.
2. Download this repo (**Code → Download ZIP**) and extract it.
3. Double-click `instalar.cmd`, as a normal user, not as admin. It:
   - checks for Spotify, and offers to swap the Store version for the desktop one;
   - installs Spicetify if it's missing;
   - installs the extension and restarts Spotify.
   It asks before installing or uninstalling anything.

### After Spotify updates

Every Spotify update wipes Spicetify's changes, and the buttons disappear with them. There are two ways to fix it:

- **Automatic (recommended):** double-click `auto-reparo.cmd` once. It creates a Windows scheduled task that checks at login and every 30 minutes. If Spotify updated and the patch is gone, it repairs it silently and Spotify restarts. Otherwise it does nothing. Turn it off with `auto-reparo.cmd -Desativar`. Log: `%LOCALAPPDATA%\spotify-download-all\auto-reparo.log`.
- **Manual:** double-click `reparar.cmd` whenever the buttons disappear.

If Spotify ships a version Spicetify doesn't support yet, neither can fix it right away. Wait a few days for a new Spicetify release. The automatic task keeps retrying.

Other modes:
- `instalar.cmd -Verificar` checks status only, including whether the patch is actually applied and whether auto-repair is on.
- `instalar.cmd -Desinstalar` removes the extension and the auto-repair task.

### How pause works

Spotify has no "pause download". **Pause** removes items still at 0% from the queue and saves the list in `localStorage`. The item already downloading finishes, so no progress is lost. **Resume** queues them again. Spotify re-registers them gradually, about 6 every 20 s.

### If it breaks

The extension uses undocumented internal Spotify APIs (`Spicetify.Platform.LibraryAPI` and `OfflineAPI`), which can change with Spotify updates. The step-by-step troubleshooting guide is below, in Portuguese, under **Quando quebrar**. The code comments in `baixar-tudo.js` describe every API used. Console messages are prefixed with `[BaixarTudo]`, and `window.BaixarTudo` exposes `run`, `pausar` (pause), `retomar` (resume), `coletar` (collect) and `status`.

> **Disclaimer:** not affiliated with Spotify. Modifying the client with Spicetify is against Spotify's Terms of Use; use at your own risk.

Tested on 2026-11-28 with Spotify 1.3.11.2657, and again on 2026-12-03 with Spotify 1.3.12.2781 (after an auto-update, fixed with `instalar.cmd -Reparar`), both with Spicetify 2.46.7. MIT license.

---

## Português

Dois botões circulares na barra superior do Spotify para Windows, ao lado do carrinho do Marketplace:

- **Baixar** (seta para baixo): manda baixar (modo offline) todas as playlists, álbuns salvos e Músicas Curtidas de uma vez, em vez de ir um por um.
- **Pausar / Retomar** (‖ / ▶): pausa a fila de downloads e depois retoma.

*Na imagem do topo, da esquerda para a direita: o carrinho do Marketplace do Spicetify, o botão **Baixar** e o botão **Pausar/Retomar**, mostrado como ▶ porque a fila estava pausada. O contador "Baixando" é do próprio Spotify.*

Criado em 2026-11-28. Extensão v2.0.0, testada com Spotify 1.3.11.2657 e 1.3.12.2781 (2026-12-03), com Spicetify 2.46.7.

### Instalação rápida

1. Tenha o **Spotify desktop** (do site, não o da Microsoft Store) instalado e já com login feito.
2. Baixe este repositório: botão verde **Code → Download ZIP** e extraia.
3. Dê duplo clique em `instalar.cmd`. Ele instala o [Spicetify](https://spicetify.app) se faltar, instala a extensão e reinicia o Spotify.

> **Aviso:** este projeto não tem relação com o Spotify. Modificar o cliente com o Spicetify vai contra os termos de uso do Spotify; use por sua conta. Nada é baixado fora do Spotify: a extensão só aperta, por você, o mesmo botão de download do app, e os limites do Spotify continuam valendo (cerca de 10.000 músicas por dispositivo, com Premium).

### Arquivos

| Arquivo | O que é |
|---|---|
| `instalar.cmd` | Duplo clique para instalar. Repassa parâmetros para o `.ps1`. |
| `reparar.cmd` | Reparo **manual**: duplo clique quando os botões sumirem depois de uma atualização do Spotify. |
| `auto-reparo.cmd` | Reparo **automático**: duplo clique uma vez para ativar (`-Desativar` para desligar). |
| `instalar.ps1` | Instalador: confere Spotify desktop → instala Spicetify se faltar → instala a extensão → `spicetify apply`. |
| `baixar-tudo.js` | A extensão em si (roda dentro do Spotify). |
| `README.md` | Este guia. |
| `docs/botoes.png` | Print dos botões. |

### Uso

- **Instalar:** duplo clique em `instalar.cmd`. Rode como usuário comum, não como administrador.
- **Baixar tudo:** clique no botão de download e clique de novo em até 5 segundos para confirmar.
- **Pausar:** clique em ‖. Os itens que ainda estão em 0% saem da fila e ficam guardados. O item que já começou termina, para não perder o progresso. O botão vira ▶.
- **Retomar:** clique em ▶. Tudo volta para a fila. O Spotify leva alguns minutos para registrar todos os itens de novo (cerca de 6 a cada 20 s), então o contador "Baixando X of Y" sobe aos poucos.
- **Verificar o estado (não altera nada):** `instalar.cmd -Verificar`
- **Depois que o Spotify atualizar:** cada atualização do Spotify apaga as modificações do Spicetify, e os botões somem junto. Há duas formas de resolver:
  - **Automático (recomendado):** dê duplo clique em `auto-reparo.cmd` uma vez. Ele cria a tarefa agendada do Windows "Spotify Download All - auto reparo", que confere ao entrar no Windows e a cada 30 min se o patch sumiu. Se sumiu, ela repara em silêncio e o Spotify reinicia. Se não, não faz nada. Para desligar: `auto-reparo.cmd -Desativar`. A tarefa usa uma cópia dos arquivos em `%LOCALAPPDATA%\spotify-download-all`, então você pode mover ou apagar a pasta do projeto. O log fica no mesmo lugar, em `auto-reparo.log`, e só é escrito quando ela precisa reparar.
  - **Manual:** dê duplo clique em `reparar.cmd` quando os botões sumirem.
  - Se o Spotify lançar uma versão que o Spicetify ainda não suporta, nenhum dos dois resolve na hora: espere alguns dias por uma versão nova do Spicetify. A tarefa automática continua tentando.
- **Remover a extensão e o auto-reparo:** `instalar.cmd -Desinstalar`
- **Desfazer todos os downloads:** no console do Spotify, `Spicetify.Platform.OfflineAPI.removeAllDownloads()`. Isso apaga todas as músicas baixadas, inclusive as baixadas à mão.

Limite do próprio Spotify: cerca de 10.000 músicas baixadas por dispositivo.

### Como funciona

1. O Spotify desktop é um app web dentro de um Chromium embutido (CEF).
2. O [Spicetify](https://spicetify.app) modifica os arquivos da interface (`%APPDATA%\Spotify\Apps\xpui.spa`) para carregar extensões JS.
3. A extensão usa APIs **internas e não documentadas** do Spotify, expostas em `Spicetify.Platform`:
   - `LibraryAPI.getContents({ limit, offset, folderUri })` lista a biblioteca. As pastas são percorridas recursivamente.
   - `LibraryAPI._likedSongsUri` é o URI das Músicas Curtidas (campo privado).
   - `OfflineAPI.addDownload(uri)` faz o mesmo que o botão verde de download de cada playlist. `removeDownload(uri)` desfaz.
   - `OfflineAPI._offline.getContexts({})` lista cada playlist ou álbum marcado para download, com `percentComplete` e `state` (3 = completo, 4 = baixando, 5 = na fila). Tem campos BigInt, então use um replacer no `JSON.stringify`.
   - `OfflineAPI._offline.getTotalProgress({})` dá o progresso total (BigInt).
4. **A pausa:** o Spotify não tem "pausar download". A extensão chama `removeDownload` em tudo que está 0% e guarda a lista em `localStorage["baixarTudo.pausados"]`, que sobrevive a reinícios. Para retomar, chama `addDownload` de novo. Testado em 2026-11-28: pausou 159 itens e retomou 159, sem falhas.
5. **Os botões:** não usam `Spicetify.Topbar.Button`, que fica pequeno junto das setas. São `<button>`s próprios que copiam as classes CSS do botão do Marketplace (`button[aria-label="Marketplace"]`) e são inseridos logo depois dele. As classes do Spotify têm um prefixo que muda a cada versão (ex.: `e-101111-`), por isso elas são copiadas em tempo real. Sem o carrinho, depois de 60 s a extensão cai nos botões pequenos do `Topbar.Button` e troca pelos circulares se o carrinho aparecer depois.
6. A versão da Microsoft Store não funciona porque os arquivos dela são protegidos e o Spicetify não consegue modificá-los.

Caminhos usados: Spotify em `%APPDATA%\Spotify`, Spicetify em `%LOCALAPPDATA%\spicetify` (executável) e `%APPDATA%\spicetify` (configuração em `config-xpui.ini`, extensões em `Extensions\`).

### Quando quebrar (guia para quem for manter, inclusive agentes)

Siga em ordem e pare quando achar a causa.

1. **Estado da instalação:** `instalar.cmd -Verificar`. Mostra versões, se a extensão está copiada e registrada.
2. **O botão sumiu depois de uma atualização do Spotify:** é o caso mais comum. O Spotify sobrescreve os arquivos modificados. Rode `instalar.cmd -Reparar`. Ele faz `spicetify upgrade`, que já refaz o backup quando o Spotify mudou de versão, e depois `spicetify apply`. Só se o `apply` falhar ele tenta `backup apply` e, por último, `restore backup apply`. Aconteceu em 2026-12-03 (Spotify 1.3.11 → 1.3.12): o Spicetify sumiu da interface, e o `-Verificar` dizia "tudo certo" porque só confere a configuração. A pista era `%APPDATA%\Spotify\Apps` sem `xpui\helper\spicetifyWrapper.js`. Uma versão antiga do `-Reparar` rodava `backup apply` logo depois do `upgrade` e deixava o Spotify sem patch. Também vale saber: o Spicetify consulta o GitHub a cada comando para ver se há versão nova, e quando o GitHub limita as consultas ele imprime `error Cannot fetch latest release info ... rate limit` mesmo com o comando dando certo. Por isso o `instalar.ps1` ignora essa linha e julga o sucesso por `Test-PatchAplicado`: `Apps\xpui\helper\spicetifyWrapper.js` existe e `Apps\xpui.spa` não existe. Se o Spicetify ainda não suporta a versão nova do Spotify, espere uma release nova em https://github.com/spicetify/cli/releases.
3. **O botão aparece mas não funciona, ou nem aparece com tudo instalado:**
   - `spicetify enable-devtools`, abra o Spotify e aperte `Ctrl+Shift+I`. Pode ser preciso digitar `allow pasting` antes de colar código.
   - Filtre o console por `[BaixarTudo]`:
     - `APIs não encontradas, extensão desativada: ...` mostra qual API sumiu ou mudou de nome.
     - `vX carregada.` confirma que a extensão está rodando.
   - Confira as APIs:
     ```js
     Object.keys(Spicetify.Platform).filter(k => /offline|download|library/i.test(k))
     const m = o => [...new Set([...Object.keys(o), ...Object.getOwnPropertyNames(Object.getPrototypeOf(o))])];
     m(Spicetify.Platform.OfflineAPI); m(Spicetify.Platform.LibraryAPI)
     String(Spicetify.Platform.OfflineAPI.addDownload)
     await Spicetify.Platform.LibraryAPI.getContents({ limit: 3 })
     ```
     Estado em 2026-11-28:
     - OfflineAPI: `getCapabilities, getEvents, getDownloads, getAvailabilitySync, getContextForDevices, addDownload, removeDownload, removeAllDownloads, removeCache, getStatistics`
     - LibraryAPI (parte relevante): `getContents, getTracks, add, remove, contains, _likedSongsUri`
     - `addDownload`: `async addDownload(e,t){let i=S7(this._username,e);null!==i&&await this._offline.addDownload(...{uri:i,device:t})}`
   - Teste em partes:
     - `await BaixarTudo.coletar()` só lista os URIs, sem baixar.
     - `await BaixarTudo.status()` mostra o progresso, quantos itens estão na fila, em andamento e pausados.
     - `await BaixarTudo.run()`, `await BaixarTudo.pausar()` e `await BaixarTudo.retomar()` executam e retornam um resumo.
   - **Spicetify carregado pela metade:** já aconteceu uma vez de faltar `Spicetify.showNotification` e não aparecer o carrinho. Fechar e abrir o Spotify resolveu. A extensão tolera isso: continua tentando e usa um aviso próprio no lugar das notificações.
   - **Inspecionar sem abrir o DevTools (útil para agentes):** feche o Spotify e abra com `"%APPDATA%\Spotify\Spotify.exe" --remote-debugging-port=9229`. Depois liste as páginas em `http://127.0.0.1:9229/json` e use o `webSocketDebuggerUrl` da página `xpui` com o Chrome DevTools Protocol (`Runtime.evaluate` para rodar JS, `Page.captureScreenshot` para tirar print). Ao terminar, feche e abra o Spotify normalmente, porque enquanto a porta estiver aberta qualquer programa local pode controlar o Spotify.
4. **Depois de corrigir `baixar-tudo.js`:** rode `instalar.cmd` de novo. Ele copia o arquivo e reaplica. Atualize a data e as versões testadas no topo deste guia e do `.js`.

#### Regras ao editar

- `instalar.ps1` precisa continuar compatível com o **Windows PowerShell 5.1** (o `.cmd` usa `powershell.exe`). Não use `??`, `?:` nem `&&`.
- Salve o `instalar.ps1` em **UTF-8 com BOM**, senão os acentos quebram no 5.1.
- O instalador não deve instalar nem desinstalar nada sem perguntar (função `Confirmar`).
