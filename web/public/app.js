// Carrega a última versão pela API do Pandacord e monta a lista de downloads.
(() => {
  const $ = id => document.getElementById(id);
  const originEls = document.querySelectorAll(".origin");
  originEls.forEach(el => (el.textContent = location.origin));

  const ICONS = { windows: "WIN", "windows-cli": "CLI", "linux-x64": "X64", "linux-arm64": "ARM", android: "APK", asar: "ASAR" };

  function detectPlatform() {
    const ua = navigator.userAgent || "";
    if (/android/i.test(ua)) return "android";
    if (/windows/i.test(ua)) return "windows";
    if (/linux|x11/i.test(ua)) return /aarch64|arm64/i.test(ua) ? "linux-arm64" : "linux-x64";
    return null;
  }

  function size(bytes) {
    return bytes >= 1048576 ? (bytes / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(bytes / 1024)) + " KB";
  }

  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === "class") node.className = v;
      else node.setAttribute(k, v);
    }
    node.append(...children);
    return node;
  }

  function card(asset, isMatch) {
    const link = el("a", { class: "dl" + (isMatch ? " dl--match" : ""), href: asset.download, download: "" },
      el("div", { class: "dl__icon", "aria-hidden": "true" }, ICONS[asset.platform] || "BIN"),
      el("div", { class: "dl__body" }, el("strong", {}, asset.label), el("span", {}, `${asset.name} · ${size(asset.size)}`)),
      isMatch ? el("span", { class: "dl__tag" }, "Seu sistema") : "",
      el("span", { class: "dl__arrow", "aria-hidden": "true" }, "↓")
    );
    return link;
  }

  async function load() {
    const list = $("downloads");
    try {
      const response = await fetch("/api/releases/latest", { headers: { Accept: "application/json" } });
      if (!response.ok) throw new Error("HTTP " + response.status);
      const release = await response.json();
      const mine = detectPlatform();
      const assets = [...release.assets].sort((a, b) => (b.platform === mine) - (a.platform === mine));

      list.replaceChildren(...assets.map(a => card(a, a.platform === mine)));
      if (!assets.length) throw new Error("sem arquivos");

      const date = release.publishedAt ? new Date(release.publishedAt).toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" }) : "";
      $("release-line").textContent = `Versão ${release.version || release.tag}${date ? " · publicada em " + date : ""}`;
      $("hero-meta").textContent = `Última versão: ${release.version || release.tag}`;

      const primary = assets.find(a => a.platform === mine) || assets[0];
      const cta = $("hero-download");
      cta.href = primary.download;
      cta.textContent = mine ? `Baixar para ${primary.label.split(" (")[0]}` : "Baixar o Pandacord";

      if (release.repository) {
        const base = "https://github.com/" + release.repository;
        $("link-repo").href = base;
        $("link-issues").href = base + "/issues";
        $("link-license").href = base + "/blob/main/LICENSE";
        $("releases-link").href = base + "/releases/latest";
      }
    } catch {
      list.replaceChildren();
      $("downloads-error").hidden = false;
      $("release-line").textContent = "Não foi possível consultar a versão agora.";
      $("hero-meta").textContent = "";
    }
  }

  async function loadStats() {
    try {
      const response = await fetch("/api/stats");
      if (!response.ok) return;
      const { downloads } = await response.json();
      $("stat-downloads").textContent = new Intl.NumberFormat("pt-BR").format(downloads);
    } catch { /* silencioso */ }
  }

  load();
  loadStats();
})();
