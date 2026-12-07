// Carrega a última versão pela API do Pandacord e monta a lista de downloads.
import "./styles.css";

interface ReleaseAsset {
    platform: string;
    label: string;
    name: string;
    size: number;
    download: string;
}

interface Release {
    version?: string;
    tag?: string;
    publishedAt?: string;
    repository?: string;
    assets: ReleaseAsset[];
}

const $ = (id: string): HTMLElement => {
    const el = document.getElementById(id);
    if (!el) throw new Error(`Elemento #${id} não encontrado`);
    return el;
};

document.querySelectorAll(".origin").forEach(el => {
    el.textContent = location.origin;
});

// ---------- Roteamento (History API, sem dependências) ----------

interface Route {
    page: string;
    title: string;
}

const ROUTES: Record<string, Route> = {
    "/": { page: "home", title: "Pandacord — um mod para Discord, rápido e fácil de instalar" },
    "/downloads": { page: "downloads", title: "Downloads — Pandacord" },
    "/plugins": { page: "plugins", title: "Plugins — Pandacord" },
    "/sobre": { page: "about", title: "Sobre — Pandacord" }
};

function currentRoute(): Route {
    return ROUTES[location.pathname] || ROUTES["/"];
}

function render(scrollToTop: boolean): void {
    const route = currentRoute();
    document.body.dataset.route = route.page;
    document.querySelectorAll<HTMLElement>("[data-page]").forEach(section => {
        section.hidden = section.dataset.page !== route.page;
    });
    document.querySelectorAll<HTMLAnchorElement>(".nav__links a").forEach(a => {
        const active = a.dataset.route === route.page;
        a.classList.toggle("is-active", active);
        if (active) a.setAttribute("aria-current", "page");
        else a.removeAttribute("aria-current");
    });
    document.title = route.title;
    if (scrollToTop) window.scrollTo(0, 0);
}

function navigate(path: string): void {
    if (location.pathname === path) {
        render(true);
        return;
    }
    history.pushState(null, "", path);
    render(true);
}

document.addEventListener("click", event => {
    const link = (event.target as HTMLElement).closest("a[data-route]") as HTMLAnchorElement | null;
    if (!link) return;
    const url = new URL(link.href);
    if (url.origin !== location.origin) return;
    event.preventDefault();
    navigate(url.pathname);
});

window.addEventListener("popstate", () => render(false));

render(false);

const ICONS: Record<string, string> = {
    windows: "WIN",
    "windows-cli": "CLI",
    "linux-x64": "X64",
    "linux-arm64": "ARM",
    android: "APK",
    asar: "ASAR"
};

function detectPlatform(): string | null {
    const ua = navigator.userAgent || "";
    if (/android/i.test(ua)) return "android";
    if (/windows/i.test(ua)) return "windows";
    if (/linux|x11/i.test(ua)) return /aarch64|arm64/i.test(ua) ? "linux-arm64" : "linux-x64";
    return null;
}

function size(bytes: number): string {
    return bytes >= 1048576
        ? (bytes / 1048576).toFixed(1) + " MB"
        : Math.max(1, Math.round(bytes / 1024)) + " KB";
}

function el<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    props: Record<string, string> = {},
    ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
        if (k === "class") node.className = v;
        else node.setAttribute(k, v);
    }
    node.append(...children);
    return node;
}

function card(asset: ReleaseAsset, isMatch: boolean): HTMLAnchorElement {
    const link = el("a", {
        class: "dl" + (isMatch ? " dl--match" : ""),
        href: asset.download,
        download: ""
    },
        el("div", { class: "dl__icon", "aria-hidden": "true" }, ICONS[asset.platform] || "BIN"),
        el("div", { class: "dl__body" },
            el("strong", {}, asset.label),
            el("span", {}, `${asset.name} · ${size(asset.size)}`)),
        ...(isMatch ? [el("span", { class: "dl__tag" }, "Seu sistema")] : []),
        el("span", { class: "dl__arrow", "aria-hidden": "true" }, "↓")
    ) as HTMLAnchorElement;
    return link;
}

async function load(): Promise<void> {
    const lists = [$("downloads"), $("downloads-page")];
    try {
        const response = await fetch("/api/releases/latest", {
            headers: { Accept: "application/json" }
        });
        if (!response.ok) throw new Error("HTTP " + response.status);
        const release = (await response.json()) as Release;
        const mine = detectPlatform();
        const assets = [...release.assets].sort(
            (a, b) => Number(b.platform === mine) - Number(a.platform === mine)
        );

        for (const list of lists) list.replaceChildren(...assets.map(a => card(a, a.platform === mine)));
        if (!assets.length) throw new Error("sem arquivos");

        const date = release.publishedAt
            ? new Date(release.publishedAt).toLocaleDateString("pt-BR", {
                day: "2-digit",
                month: "long",
                year: "numeric"
            })
            : "";
        const releaseLine =
            `Versão ${release.version || release.tag}${date ? " · publicada em " + date : ""}`;
        $("release-line").textContent = releaseLine;
        $("release-line-page").textContent = releaseLine;
        $("hero-meta").textContent = `Última versão: ${release.version || release.tag}`;

        const primary = assets.find(a => a.platform === mine) || assets[0];
        const cta = $("hero-download") as HTMLAnchorElement;
        cta.href = primary.download;
        cta.textContent = mine
            ? `Baixar para ${primary.label.split(" (")[0]}`
            : "Baixar o Pandacord";

        if (release.repository) {
            const base = "https://github.com/" + release.repository;
            ($("link-repo") as HTMLAnchorElement).href = base;
            ($("link-issues") as HTMLAnchorElement).href = base + "/issues";
            ($("link-license") as HTMLAnchorElement).href = base + "/blob/main/LICENSE";
            ($("releases-link") as HTMLAnchorElement).href = base + "/releases/latest";
            ($("releases-link-page") as HTMLAnchorElement).href = base + "/releases/latest";
        }
    } catch {
        for (const list of lists) list.replaceChildren();
        ($("downloads-error") as HTMLElement).hidden = false;
        ($("downloads-error-page") as HTMLElement).hidden = false;
        $("release-line").textContent = "Não foi possível consultar a versão agora.";
        $("release-line-page").textContent = "Não foi possível consultar a versão agora.";
        $("hero-meta").textContent = "";
    }
}

async function loadStats(): Promise<void> {
    try {
        const response = await fetch("/api/stats");
        if (!response.ok) return;
        const { downloads } = (await response.json()) as { downloads: number };
        $("stat-downloads").textContent = new Intl.NumberFormat("pt-BR").format(downloads);
    } catch {
        /* silencioso */
    }
}

void load();
void loadStats();
