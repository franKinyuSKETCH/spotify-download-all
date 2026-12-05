// NAME: Baixar Tudo
// DESCRIPTION: Botão para baixar todas as playlists, álbuns salvos e Músicas Curtidas de uma vez.
// Também expõe window.BaixarTudo.run() para ser chamado de fora (ex.: script baixar-tudo.ps1).

(function BaixarTudo() {
  if (!Spicetify?.Platform?.LibraryAPI || !Spicetify?.Platform?.OfflineAPI || !Spicetify?.showNotification) {
    setTimeout(BaixarTudo, 300);
    return;
  }

  const { LibraryAPI: L, OfflineAPI: O } = Spicetify.Platform;
  const PAGINA = 200;
  const PAUSA_MS = 300;
  let rodando = false;

  const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
  const avisar = (msg) => {
    console.log("[BaixarTudo]", msg);
    Spicetify.showNotification(msg);
  };

  // Lista playlists e álbuns da biblioteca, entrando nas pastas.
  async function coletar() {
    const uris = new Set();

    async function ler(folderUri) {
      for (let offset = 0; ; ) {
        const r = await L.getContents({ limit: PAGINA, offset, folderUri });
        const items = r?.items ?? [];
        for (const it of items) {
          const u = it.uri || "";
          if (it.type === "folder" || /:folder:/.test(u)) await ler(u);
          else if (/:(playlist|album):/.test(u)) uris.add(u);
        }
        offset += items.length;
        if (items.length < PAGINA) break;
      }
    }

    await ler();
    if (L._likedSongsUri) uris.add(L._likedSongsUri);
    return [...uris];
  }

  async function run() {
    if (rodando) {
      avisar("Já está baixando, aguarde terminar.");
      return { status: "ja-rodando" };
    }
    rodando = true;
    try {
      const uris = await coletar();
      avisar(`Baixando ${uris.length} playlists e álbuns...`);

      let ok = 0;
      const falhas = [];
      for (const u of uris) {
        try {
          await O.addDownload(u);
          ok++;
        } catch (e) {
          falhas.push(u);
          console.warn("[BaixarTudo] falhou:", u, e);
        }
        await pausa(PAUSA_MS);
      }

      avisar(`Pronto: ${ok} enviados pra download` + (falhas.length ? `, ${falhas.length} falhas` : ""));
      return { status: "ok", encontrados: uris.length, enviados: ok, falhas };
    } catch (e) {
      avisar("Erro ao baixar a biblioteca (veja o console).");
      console.error("[BaixarTudo]", e);
      return { status: "erro", erro: String(e) };
    } finally {
      rodando = false;
    }
  }

  window.BaixarTudo = { run, coletar };

  // Item no menu do perfil (canto superior direito).
  try {
    new Spicetify.Menu.Item("Baixar toda a biblioteca", false, run).register();
  } catch (e) {
    console.warn("[BaixarTudo] não foi possível criar o item de menu", e);
  }

  // Botão na barra superior.
  try {
    new Spicetify.Topbar.Button("Baixar toda a biblioteca", "download", run);
  } catch (e) {
    console.warn("[BaixarTudo] não foi possível criar o botão da barra superior", e);
  }
})();
