// NAME: Baixar Tudo
// DESCRIPTION: Dois botões circulares na barra superior do Spotify (ao lado do
//              carrinho do Marketplace): "Baixar toda a biblioteca" e
//              "Pausar/Retomar downloads".
// VERSION: 2.0.0  (2026-11-28)
// TESTADO COM: Spotify 1.3.11.2657 + Spicetify 2.46.7 (Windows)
//
// =============================================================================
//  COMO FUNCIONA (leia antes de mexer)
// =============================================================================
//  Esta é uma extensão do Spicetify. O Spicetify injeta este arquivo dentro do
//  cliente oficial do Spotify desktop (um app web rodando em CEF/Chromium).
//  Aqui dentro temos acesso a `Spicetify.Platform`, que expõe as APIs INTERNAS
//  do próprio Spotify — as mesmas que a interface usa.
//
//  Não baixamos nada por conta própria: chamamos a mesma função que o botão
//  verde de "Baixar" de cada playlist chama. Quem baixa é o Spotify oficial.
//
//  APIs internas usadas (NÃO documentadas; podem mudar a cada versão do
//  Spotify — é aqui que as coisas costumam quebrar):
//
//   Biblioteca
//   - Platform.LibraryAPI.getContents({ limit, offset, folderUri })
//       -> { items: [{ uri, type, name, ... }] }. Sem folderUri = raiz.
//       Pastas: type "folder" / uri contém ":folder:".
//   - Platform.LibraryAPI._likedSongsUri   (URI das Músicas Curtidas; privado)
//
//   Downloads
//   - Platform.OfflineAPI.addDownload(uri)      marca para baixar
//   - Platform.OfflineAPI.removeDownload(uri)   desmarca (apaga o que baixou dele)
//   - Platform.OfflineAPI._offline.getContexts({})
//       -> { contexts: [{ context: { uri, state, percentComplete } }] }
//       Um "context" é cada playlist/álbum marcado para download.
//       state observado: 3 = completo, 4 = baixando agora, 5 = na fila.
//       Alguns campos do retorno são BigInt (cuidado com JSON.stringify).
//   - Platform.OfflineAPI._offline.getTotalProgress({})
//       -> { progress: { downloadedTracks, totalTracks, queuedTracks, ... } }  (BigInt)
//
//  O Spotify NÃO tem "pausar download". A pausa aqui funciona assim:
//   - PAUSAR: desmarca (removeDownload) tudo que ainda está 0% na fila e
//     guarda a lista no localStorage. O que já começou (>0%) termina normalmente,
//     para não jogar fora o progresso. O que já terminou fica como está.
//   - RETOMAR: marca de novo (addDownload) tudo da lista guardada.
//   A lista fica em localStorage["baixarTudo.pausados"], então sobrevive a
//   reinícios do Spotify.
//
//  Botões: em vez de Spicetify.Topbar.Button (que fica pequeno, junto das
//  setas), criamos <button>s próprios COPIANDO as classes CSS do botão do
//  Marketplace (carrinho), e inserimos logo depois dele. Assim herdam o mesmo
//  visual circular de 48px. As classes do Spotify têm prefixo que muda a cada
//  versão (ex.: "e-101111-"), por isso copiamos do carrinho em tempo real em
//  vez de escrever os nomes aqui. Se o carrinho não existir (Marketplace
//  desinstalado), caímos no Spicetify.Topbar.Button pequeno como plano B.
//  Um MutationObserver recoloca os botões se o React redesenhar a barra.
//
// =============================================================================
//  COMO DIAGNOSTICAR SE QUEBRAR
// =============================================================================
//  1. spicetify enable-devtools ; no Spotify: Ctrl+Shift+I (digite
//     "allow pasting" antes de colar código no console).
//  2. Filtre o console por [BaixarTudo]. "APIs não encontradas: ..." diz qual
//     API sumiu. "vX carregada (botões: ...)" diz onde os botões foram parar.
//  3. Ferramentas expostas em window.BaixarTudo:
//       await BaixarTudo.coletar()     // lista os URIs da biblioteca, não baixa
//       await BaixarTudo.status()      // progresso total + contexts incompletos
//       await BaixarTudo.run()         // baixa tudo (sem pedir confirmação)
//       await BaixarTudo.pausar()      // / BaixarTudo.retomar()
//  4. Verificar APIs:
//       const m = o => [...new Set([...Object.keys(o), ...Object.getOwnPropertyNames(Object.getPrototypeOf(o))])];
//       m(Spicetify.Platform.OfflineAPI); m(Spicetify.Platform.OfflineAPI._offline)
//       m(Spicetify.Platform.LibraryAPI)
//  5. Achar o carrinho:  document.querySelector('button[aria-label="Marketplace"]')
//
//  Limite do próprio Spotify: ~10.000 músicas baixadas por dispositivo.
// =============================================================================

(function BaixarTudo() {
  "use strict";

  const PREFIXO = "[BaixarTudo]";
  const VERSAO = "2.0.0";
  const PAGINA = 200;            // itens por chamada a getContents
  const PAUSA_MS = 300;          // pausa entre addDownload (não sobrecarregar o cliente)
  const CONFIRMAR_MS = 5000;     // janela para o 2º clique de confirmação
  const MAX_ESPERA_MS = 60000;   // desiste de esperar as APIs depois disso
  const CHAVE_PAUSADOS = "baixarTudo.pausados";
  const SELETOR_CARRINHO = 'button[aria-label="Marketplace"]';

  // ---------------------------------------------------------------------------
  // 1. Esperar o Spicetify e as APIs internas ficarem disponíveis.
  //    Nunca desiste: às vezes o Spicetify demora (ou fica parcialmente
  //    carregado). Depois de MAX_ESPERA_MS só avisa UMA vez no console o que
  //    falta e continua tentando, mais devagar.
  // ---------------------------------------------------------------------------
  const inicio = (window.__baixarTudoInicio ??= Date.now());
  const faltando = [];
  if (!window.Spicetify?.Platform?.LibraryAPI) faltando.push("Platform.LibraryAPI");
  if (!window.Spicetify?.Platform?.OfflineAPI) faltando.push("Platform.OfflineAPI");
  if (faltando.length) {
    const atrasado = Date.now() - inicio > MAX_ESPERA_MS;
    if (atrasado && !window.__baixarTudoAvisou) {
      window.__baixarTudoAvisou = true;
      console.error(PREFIXO, "APIs ainda não encontradas (continuo tentando):", faltando.join(", "));
    }
    setTimeout(BaixarTudo, atrasado ? 2000 : 300);
    return;
  }

  const { LibraryAPI: L, OfflineAPI: O } = Spicetify.Platform;
  const OI = O._offline; // cliente interno; usado para progresso (pausar/status)

  let ocupado = false;       // alguma operação longa em andamento
  let cancelarRun = false;   // pedido para interromper o loop do run()
  let confirmarAte = 0;

  const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
  // Notificação: usa a do Spicetify; se ela não existir (Spicetify carregado
  // pela metade), mostra um aviso simples próprio no canto inferior.
  const avisar = (msg, erro = false) => {
    (erro ? console.error : console.log)(PREFIXO, msg);
    if (Spicetify.showNotification) return Spicetify.showNotification(msg, erro);
    let el = document.getElementById("baixar-tudo-aviso");
    if (!el) {
      el = document.createElement("div");
      el.id = "baixar-tudo-aviso";
      el.style.cssText = "position:fixed;left:50%;bottom:110px;transform:translateX(-50%);z-index:9999;" +
        "padding:10px 16px;border-radius:8px;font-size:14px;color:#fff;pointer-events:none;transition:opacity .3s";
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.style.background = erro ? "#a01d26" : "#2e77d0";
    el.style.opacity = "1";
    clearTimeout(el._t);
    el._t = setTimeout(() => (el.style.opacity = "0"), 4000);
  };

  // Lista guardada pela pausa (sobrevive a reinícios).
  const lerPausados = () => {
    try { return JSON.parse(localStorage.getItem(CHAVE_PAUSADOS) || "[]"); } catch { return []; }
  };
  const salvarPausados = (lista) => {
    if (lista.length) localStorage.setItem(CHAVE_PAUSADOS, JSON.stringify(lista));
    else localStorage.removeItem(CHAVE_PAUSADOS);
    atualizarBotoes();
  };

  // ---------------------------------------------------------------------------
  // 2. Coletar: percorre a biblioteca (recursivo nas pastas). Não baixa nada.
  //    Artistas, podcasts, audiolivros etc. são ignorados de propósito.
  // ---------------------------------------------------------------------------
  async function coletar() {
    const uris = new Set();
    async function ler(folderUri) {
      for (let offset = 0; ; ) {
        const r = await L.getContents({ limit: PAGINA, offset, folderUri });
        const items = r?.items ?? [];
        for (const it of items) {
          const u = it?.uri || "";
          if (it?.type === "folder" || /:folder:/.test(u)) await ler(u);
          else if (/:(playlist|album):/.test(u)) uris.add(u);
        }
        offset += items.length;
        if (items.length < PAGINA) break;
      }
    }
    await ler(undefined);
    if (L._likedSongsUri) uris.add(L._likedSongsUri);
    else console.warn(PREFIXO, "_likedSongsUri não existe mais; Músicas Curtidas não incluídas.");
    return [...uris];
  }

  // Contexts (playlists/álbuns marcados p/ download) com o % de cada um.
  async function contexts() {
    const r = await OI.getContexts({});
    return (r?.contexts ?? []).map((c) => ({
      uri: c?.context?.uri,
      estado: c?.context?.state,
      pct: Number(c?.context?.percentComplete ?? 0),
    })).filter((c) => c.uri);
  }

  async function status() {
    const t = (await OI.getTotalProgress({}))?.progress ?? {};
    const lista = await contexts();
    return {
      musicasBaixadas: Number(t.downloadedTracks ?? 0),
      musicasTotal: Number(t.totalTracks ?? 0),
      naFila: lista.filter((c) => c.pct === 0).length,
      emAndamento: lista.filter((c) => c.pct > 0 && c.pct < 100).map((c) => c.uri),
      completos: lista.filter((c) => c.pct >= 100).length,
      pausados: lerPausados().length,
    };
  }

  // ---------------------------------------------------------------------------
  // 3. Baixar tudo. Chamar de novo é seguro (o que já baixou continua baixado).
  // ---------------------------------------------------------------------------
  async function run() {
    if (ocupado) { avisar("Aguarde a operação atual terminar."); return { status: "ocupado" }; }
    ocupado = true; cancelarRun = false; atualizarBotoes();
    try {
      avisar("Lendo sua biblioteca...");
      const uris = await coletar();
      salvarPausados([]); // baixar tudo de novo substitui uma pausa anterior
      avisar(`Enviando ${uris.length} playlists e álbuns pra download...`);
      let ok = 0;
      const falhas = [];
      for (const u of uris) {
        if (cancelarRun) break;
        try { await O.addDownload(u); ok++; }
        catch (e) { falhas.push(u); console.warn(PREFIXO, "falhou:", u, e); }
        await pausa(PAUSA_MS);
      }
      const resumo = { status: cancelarRun ? "interrompido" : "ok", encontrados: uris.length, enviados: ok, falhas };
      console.log(PREFIXO, resumo);
      if (!cancelarRun) {
        avisar(`Pronto: ${ok} de ${uris.length} enviados pra download` +
          (falhas.length ? ` (${falhas.length} falhas, veja o console)` : ""), falhas.length > 0);
      }
      return resumo;
    } catch (e) {
      console.error(PREFIXO, e);
      avisar("Erro ao baixar a biblioteca (detalhes no console).", true);
      return { status: "erro", erro: String(e) };
    } finally {
      ocupado = false; atualizarBotoes();
    }
  }

  // ---------------------------------------------------------------------------
  // 4. Pausar / retomar (ver explicação no topo).
  // ---------------------------------------------------------------------------
  async function pausar() {
    if (ocupado) {
      // Se o run() está enfileirando, primeiro interrompe ele e espera parar.
      cancelarRun = true;
      for (let i = 0; i < 50 && ocupado; i++) await pausa(100);
      if (ocupado) { avisar("Aguarde a operação atual terminar."); return { status: "ocupado" }; }
    }
    ocupado = true; atualizarBotoes();
    try {
      const lista = await contexts();
      const naFila = lista.filter((c) => c.pct === 0).map((c) => c.uri);
      const emAndamento = lista.filter((c) => c.pct > 0 && c.pct < 100);
      if (!naFila.length) {
        avisar(emAndamento.length ? "Nada na fila; só falta terminar o que já começou." : "Nenhum download em andamento.");
        return { status: "nada" };
      }
      avisar(`Pausando ${naFila.length} itens da fila...`);
      const removidos = [];
      for (const u of naFila) {
        try { await O.removeDownload(u); removidos.push(u); }
        catch (e) { console.warn(PREFIXO, "não deu para pausar:", u, e); }
      }
      // Junta com uma pausa anterior, se houver.
      salvarPausados([...new Set([...lerPausados(), ...removidos])]);
      avisar(`Pausado: ${removidos.length} itens. ` +
        (emAndamento.length ? `${emAndamento.length} que já começaram vão terminar.` : ""));
      return { status: "pausado", removidos: removidos.length, terminando: emAndamento.map((c) => c.uri) };
    } catch (e) {
      console.error(PREFIXO, e);
      avisar("Erro ao pausar (detalhes no console).", true);
      return { status: "erro", erro: String(e) };
    } finally {
      ocupado = false; atualizarBotoes();
    }
  }

  async function retomar() {
    const lista = lerPausados();
    if (!lista.length) { avisar("Não há downloads pausados."); return { status: "nada" }; }
    if (ocupado) { avisar("Aguarde a operação atual terminar."); return { status: "ocupado" }; }
    ocupado = true; atualizarBotoes();
    try {
      avisar(`Retomando ${lista.length} itens...`);
      const restantes = [];
      for (const u of lista) {
        try { await O.addDownload(u); }
        catch (e) { restantes.push(u); console.warn(PREFIXO, "não deu para retomar:", u, e); }
        await pausa(PAUSA_MS);
      }
      salvarPausados(restantes);
      avisar(restantes.length ? `Retomado, mas ${restantes.length} falharam (veja o console).` : "Downloads retomados.", restantes.length > 0);
      return { status: "ok", falhas: restantes };
    } finally {
      ocupado = false; atualizarBotoes();
    }
  }

  // ---------------------------------------------------------------------------
  // 5. Ações dos botões
  // ---------------------------------------------------------------------------
  function aoClicarBaixar() {
    if (ocupado) return avisar("Aguarde a operação atual terminar.");
    // 2º clique em até 5 s confirma: um clique acidental mandaria milhares de músicas.
    if (Date.now() > confirmarAte) {
      confirmarAte = Date.now() + CONFIRMAR_MS;
      return avisar("Baixar TODA a biblioteca? Clique de novo para confirmar.");
    }
    confirmarAte = 0;
    run();
  }

  function aoClicarPausar() {
    if (lerPausados().length && !ocupado) retomar();
    else pausar();
  }

  // ---------------------------------------------------------------------------
  // 6. Botões circulares ao lado do carrinho do Marketplace
  // ---------------------------------------------------------------------------
  // Ícones 16x16 desenhados no estilo do Spotify; o tamanho final vem do CSS
  // copiado do carrinho (24px dentro do círculo de 48px).
  const SVG = (paths) =>
    `<svg role="img" aria-hidden="true" viewBox="0 0 16 16" width="24" height="24" fill="currentColor">${paths}</svg>`;
  const ICONES = {
    baixar: SVG(
      '<path d="M8 0a.75.75 0 0 1 .75.75v8.69l2.72-2.72a.75.75 0 1 1 1.06 1.06l-4 4a.75.75 0 0 1-1.06 0l-4-4a.75.75 0 0 1 1.06-1.06l2.72 2.72V.75A.75.75 0 0 1 8 0z"/>' +
      '<path d="M1.5 13.25a.75.75 0 0 1 .75-.75h11.5a.75.75 0 0 1 0 1.5H2.25a.75.75 0 0 1-.75-.75z"/>'),
    pausar: SVG('<path d="M2.7 1a.7.7 0 0 0-.7.7v12.6a.7.7 0 0 0 .7.7h2.6a.7.7 0 0 0 .7-.7V1.7a.7.7 0 0 0-.7-.7H2.7zm8 0a.7.7 0 0 0-.7.7v12.6a.7.7 0 0 0 .7.7h2.6a.7.7 0 0 0 .7-.7V1.7a.7.7 0 0 0-.7-.7h-2.6z"/>'),
    retomar: SVG('<path d="M3 1.713a.7.7 0 0 1 1.05-.607l10.89 6.288a.7.7 0 0 1 0 1.212L4.05 14.894A.7.7 0 0 1 3 14.288V1.713z"/>'),
  };

  const botoes = { baixar: null, pausar: null };
  let planoB = null; // Spicetify.Topbar.Button, se o carrinho não existir

  // Cria um <button> com as mesmas classes do carrinho (menos as que ligam o
  // botão ao roteamento do Marketplace), dentro do mesmo tipo de wrapper.
  function criarBotao(carrinho, rotulo, onClick) {
    const wrap = document.createElement("div");
    wrap.setAttribute("role", "presentation");
    wrap.dataset.baixarTudo = "1";
    wrap.style.marginLeft = "8px"; // mesmo espaçamento dos botões Início/Busca
    const b = document.createElement("button");
    b.className = [...carrinho.classList]
      .filter((c) => c !== "custom-navlink" && !/active/i.test(c))
      .join(" ");
    b.setAttribute("aria-label", rotulo);
    b.title = rotulo;
    b.addEventListener("click", onClick);
    const iconWrap = carrinho.querySelector("span");
    const span = document.createElement("span");
    span.className = iconWrap?.className || "";
    span.setAttribute("aria-hidden", "true");
    b.appendChild(span);
    wrap.appendChild(b);
    return wrap;
  }

  function instalarBotoes() {
    if (botoes.baixar?.isConnected && botoes.pausar?.isConnected) return true;
    const carrinho = document.querySelector(SELETOR_CARRINHO);
    if (!carrinho) return false;
    const ancora = carrinho.closest('[role="presentation"]') || carrinho;
    document.querySelectorAll('[data-baixar-tudo="1"]').forEach((n) => n.remove());
    botoes.baixar = criarBotao(carrinho, "Baixar toda a biblioteca", aoClicarBaixar);
    botoes.pausar = criarBotao(carrinho, "Pausar downloads", aoClicarPausar);
    ancora.after(botoes.baixar, botoes.pausar);
    atualizarBotoes();
    return true;
  }

  function atualizarBotoes() {
    const pausado = lerPausados().length > 0;
    const set = (wrap, icone, rotulo) => {
      const b = wrap?.querySelector("button");
      if (!b) return;
      b.querySelector("span").innerHTML = icone;
      b.setAttribute("aria-label", rotulo);
      b.title = rotulo;
      b.style.opacity = ocupado ? "0.6" : "";
    };
    set(botoes.baixar, ICONES.baixar, "Baixar toda a biblioteca");
    set(botoes.pausar,
      pausado && !ocupado ? ICONES.retomar : ICONES.pausar,
      pausado && !ocupado ? `Retomar ${lerPausados().length} downloads pausados` : "Pausar downloads");
    if (planoB) planoB.label = pausado ? "Retomar downloads" : "Baixar toda a biblioteca";
  }

  // Procura o carrinho para sempre (o Marketplace às vezes carrega tarde).
  // Se passar de MAX_ESPERA_MS sem achar, cria os botões pequenos (plano B);
  // se o carrinho aparecer depois, troca pelos circulares e remove o plano B.
  (function esperarCarrinho() {
    if (instalarBotoes()) {
      if (planoB) {
        document.querySelectorAll(".spicetify-topbar-button button").forEach((b) => {
          if (/biblioteca|downloads/i.test(b.getAttribute("aria-label") || "")) b.closest(".spicetify-topbar-button").remove();
        });
        planoB = null;
      }
      // O React pode recriar a barra; recoloca os botões se sumirem.
      let agendado = false;
      new MutationObserver(() => {
        if (agendado || (botoes.baixar?.isConnected && botoes.pausar?.isConnected)) return;
        agendado = true;
        requestAnimationFrame(() => { agendado = false; instalarBotoes(); });
      }).observe(document.body, { childList: true, subtree: true });
      console.log(PREFIXO, `v${VERSAO} carregada (botões: ao lado do carrinho).`);
      return;
    }
    if (Date.now() - inicio < MAX_ESPERA_MS) return setTimeout(esperarCarrinho, 500);
    if (!planoB && window.Spicetify?.Topbar?.Button) {
      console.warn(PREFIXO, "carrinho do Marketplace não encontrado; usando botões pequenos (Topbar.Button) até ele aparecer.");
      try {
        new Spicetify.Topbar.Button("Baixar toda a biblioteca", ICONES.baixar, aoClicarBaixar);
        planoB = new Spicetify.Topbar.Button("Pausar/retomar downloads", ICONES.pausar, aoClicarPausar);
        console.log(PREFIXO, `v${VERSAO} carregada (botões: Topbar.Button).`);
      } catch (e) {
        console.error(PREFIXO, "não foi possível criar nenhum botão", e);
      }
    }
    setTimeout(esperarCarrinho, 2000);
  })();

  // Exposto para diagnóstico pelo console e para automações.
  window.BaixarTudo = { run, pausar, retomar, coletar, status, versao: VERSAO };
})();
