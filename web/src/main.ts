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


interface Route {
    page: string;
    title: string;
}

const ROUTES: Record<string, Route> = {
    "/": { page: "home", title: "Pandacord — um mod para Discord, rápido e fácil de instalar" },
    "/downloads": { page: "downloads", title: "Downloads — Pandacord" },
    "/plugins": { page: "plugins", title: "Plugins — Pandacord" },
    "/sobre": { page: "about", title: "Sobre — Pandacord" },
    "/staff": { page: "staff", title: "Staff — Pandacord" }
};

function currentRoute(): Route {
    const path = location.pathname.replace(/\/+$/, "") || "/";
    return ROUTES[path] || ROUTES["/"];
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
    if (route.page === "staff") void refreshStaff();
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

// ─── Painel staff (/staff) ───────────────────────────────────────────────────
// O token (STAFF_TOKEN) é digitado no campo da página e guardado só na
// memória desta aba — nunca em localStorage nem no código.
interface StaffBadge {
    id: string;
    name: string;
    description: string;
    icon: string;
}

interface StaffProfile {
    profileId: string;
    badges: StaffBadge[];
    layout: { revision: number; order: string[]; hidden: string[]; updatedAt?: number } | null;
    revision: number;
    updatedAt: string;
}

const BADGE_ICON_RE = /^data:image\/webp;base64,[A-Za-z0-9+/=]+$/;
let draftBadges: StaffBadge[] = [];
let draftUserId = "";

function staffToken(): string {
    return ($("staff-token") as HTMLInputElement).value.trim();
}

function staffHeaders(): Record<string, string> {
    const token = staffToken();
    return token ? { Authorization: `Bearer ${token}` } : {};
}

async function staffFetch(path: string, init: RequestInit = {}): Promise<unknown> {
    const response = await fetch(path, {
        ...init,
        headers: { "Content-Type": "application/json", ...staffHeaders(), ...((init.headers as Record<string, string>) || {}) }
    });
    const data = (await response.json().catch(() => ({}))) as { error?: string };
    if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
    return data;
}

function setText(id: string, text: string): void {
    $(id).textContent = text;
}

async function refreshStaff(): Promise<void> {
    try {
        const diag = (await staffFetch("/api/diagnostics")) as {
            version?: string;
            repository?: string;
            uptimeSeconds?: number;
            github?: { reachable?: boolean; status?: number | null; error?: string | null };
            plugins?: { count?: number; error?: string | null };
            bans?: { users?: number; ips?: number };
            staffAuthEnabled?: boolean;
        };
        setText("staff-version", diag.version ? `v${diag.version}` : "—");
        setText("staff-repo", diag.repository || "—");
        setText("staff-uptime", typeof diag.uptimeSeconds === "number"
            ? `${Math.floor(diag.uptimeSeconds / 3600)}h ${Math.floor((diag.uptimeSeconds % 3600) / 60)}min`
            : "—");
        setText("staff-github", diag.github?.reachable ? `alcançável (HTTP ${diag.github.status ?? ""})` : `fora do ar${diag.github?.error ? ` — ${diag.github.error}` : ""}`);
        setText("staff-plugins-count", String(diag.plugins?.count ?? "—"));
        setText("staff-bans-count", `${diag.bans?.users ?? 0} usuários · ${diag.bans?.ips ?? 0} IPs`);
        ($("staff-auth-warning") as HTMLElement).hidden = diag.staffAuthEnabled !== false;
        setText("staff-auth-state", diag.staffAuthEnabled ? "protegido por STAFF_TOKEN" : "ABERTO — sem STAFF_TOKEN");
    } catch (error) {
        setText("staff-diag-error", `Não foi possível carregar o diagnóstico: ${(error as Error).message}`);
        ($("staff-diag-error") as HTMLElement).hidden = false;
    }
    try {
        const release = (await staffFetch("/api/releases/latest")) as { version?: string; tag?: string; publishedAt?: string };
        setText("staff-release", `Versão atual: ${release.version || release.tag || "—"}${release.publishedAt ? ` · publicada em ${new Date(release.publishedAt).toLocaleDateString("pt-BR")}` : ""}`);
    } catch {
        setText("staff-release", "Não foi possível consultar a versão atual.");
    }
    try {
        const { plugins } = (await staffFetch("/api/plugins")) as { plugins: { id: string; name: string; description: string }[] };
        $("staff-plugins-list").replaceChildren(...plugins.map(p =>
            el("li", {}, el("strong", {}, p.name), ` — ${p.description}`)));
    } catch {
        setText("staff-plugins-list", "Não foi possível listar os plugins.");
    }
    await refreshBans();
    await refreshStaffProfiles();
}

async function refreshBans(): Promise<void> {
    try {
        const { users, ips } = (await staffFetch("/api/staff/bans")) as {
            users: { id: string; reason: string; date: string; bannedBy: string }[];
            ips: { ip: string; reason: string; date: string; bannedBy: string }[];
        };
        $("staff-bans-users").replaceChildren(...users.map(u =>
            el("tr", {},
                el("td", {}, el("code", {}, u.id)),
                el("td", {}, u.reason),
                el("td", {}, u.date),
                el("td", {}, u.bannedBy),
                el("td", {}, deleteButton(() => removeBan("user", u.id))))));
        $("staff-bans-ips").replaceChildren(...ips.map(b =>
            el("tr", {},
                el("td", {}, el("code", {}, b.ip)),
                el("td", {}, b.reason),
                el("td", {}, b.date),
                el("td", {}, b.bannedBy),
                el("td", {}, deleteButton(() => removeBan("ip", b.ip))))));
        setText("staff-bans-msg", users.length || ips.length ? "" : "Nenhum banimento registrado.");
    } catch (error) {
        setText("staff-bans-msg", `Não foi possível carregar os bans: ${(error as Error).message}`);
    }
}

function deleteButton(onClick: () => void): HTMLButtonElement {
    const button = el("button", { class: "btn btn--ghost btn--sm", type: "button" }, "Remover") as HTMLButtonElement;
    button.addEventListener("click", onClick);
    return button;
}

async function removeBan(type: "user" | "ip", id: string): Promise<void> {
    if (!window.confirm(`Remover o ban de ${id}?`)) return;
    try {
        await staffFetch(`/api/staff/bans/${type}/${encodeURIComponent(id)}`, { method: "DELETE" });
        setText("staff-bans-msg", "Ban removido.");
        await refreshBans();
    } catch (error) {
        setText("staff-bans-msg", `Erro ao remover: ${(error as Error).message}`);
    }
}

async function refreshStaffProfiles(): Promise<void> {
    try {
        const { profiles } = (await staffFetch("/api/staff/profiles")) as {
            profiles: { profileId: string; badges: number; revision: number; updatedAt: string }[];
        };
        $("staff-profiles-list").replaceChildren(...profiles.map(p => {
            const button = el("button", { class: "btn btn--ghost btn--sm", type: "button" }, "Abrir") as HTMLButtonElement;
            button.addEventListener("click", () => {
                ($("badge-user-id") as HTMLInputElement).value = p.profileId;
                void loadBadges();
            });
            return el("li", {}, el("code", {}, p.profileId), ` — ${p.badges} badge(s) · revisão ${p.revision} `, button);
        }));
        if (!profiles.length) setText("staff-profiles-list", "Nenhum usuário com badges registradas.");
    } catch (error) {
        setText("staff-profiles-list", `Não foi possível listar os perfis: ${(error as Error).message}`);
    }
}

function renderDraftBadges(): void {
    const list = $("badge-current");
    list.replaceChildren(...draftBadges.map(badge => {
        const remove = el("button", { class: "btn btn--ghost btn--sm", type: "button" }, "Remover") as HTMLButtonElement;
        remove.addEventListener("click", () => {
            draftBadges = draftBadges.filter(b => b.id !== badge.id);
            renderDraftBadges();
        });
        const img = el("img", { class: "staff__badge-icon", src: badge.icon, alt: "" }) as HTMLImageElement;
        return el("li", { class: "staff__badge" }, img,
            el("div", {}, el("strong", {}, badge.name), el("span", {}, ` (${badge.id}) — ${badge.description}`)), remove);
    }));
    if (!draftBadges.length) setText("badge-current", "Sem badges. Adicione uma abaixo e salve.");
}

async function loadBadges(): Promise<void> {
    const userId = ($("badge-user-id") as HTMLInputElement).value.trim();
    if (!/^\d{17,20}$/.test(userId)) {
        setText("badge-msg", "ID do Discord inválido: 17 a 20 dígitos.");
        return;
    }
    draftUserId = userId;
    try {
        const profile = (await staffFetch(`/api/staff/profiles/${userId}/badges`)) as StaffProfile;
        draftBadges = profile.badges;
        setText("badge-msg", `Perfil carregado: ${profile.badges.length} badge(s) · revisão ${profile.revision}.` +
            (profile.layout ? ` Layout do usuário: ordem [${(profile.layout.order || []).join(", ")}], ocultas [${(profile.layout.hidden || []).join(", ")}].` : " Sem layout publicado pelo usuário."));
    } catch (error) {
        draftBadges = [];
        setText("badge-msg", `Sem badges registradas para esse usuário (${(error as Error).message}). Você pode adicionar e salvar.`);
    }
    renderDraftBadges();
}

async function fileToWebpDataUrl(file: File): Promise<string> {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 256 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Não foi possível processar a imagem.");
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return canvas.toDataURL("image/webp", 0.9);
}

function wireStaff(): void {
    const tokenInput = $("staff-token") as HTMLInputElement;
    tokenInput.addEventListener("change", () => void refreshStaff());
    ($("ban-add") as HTMLButtonElement).addEventListener("click", async () => {
        const type = ($("ban-type") as HTMLSelectElement).value as "user" | "ip";
        const id = ($("ban-id") as HTMLInputElement).value.trim();
        const reason = ($("ban-reason") as HTMLInputElement).value.trim();
        if (!id || !reason) {
            setText("ban-msg", "Informe o ID/IP e o motivo.");
            return;
        }
        try {
            await staffFetch("/api/staff/bans", { method: "POST", body: JSON.stringify({ type, id, reason }) });
            setText("ban-msg", "Ban adicionado.");
            ($("ban-id") as HTMLInputElement).value = "";
            ($("ban-reason") as HTMLInputElement).value = "";
            await refreshBans();
        } catch (error) {
            setText("ban-msg", `Erro ao adicionar: ${(error as Error).message}`);
        }
    });
    ($("badge-load") as HTMLButtonElement).addEventListener("click", () => void loadBadges());
    ($("badge-icon-file") as HTMLInputElement).addEventListener("change", async event => {
        const file = (event.target as HTMLInputElement).files?.[0];
        if (!file) return;
        try {
            const dataUrl = await fileToWebpDataUrl(file);
            ($("badge-icon-text") as HTMLTextAreaElement).value = dataUrl;
            ($("badge-icon-preview") as HTMLImageElement).src = dataUrl;
            ($("badge-icon-preview") as HTMLImageElement).hidden = false;
            setText("badge-msg", `Imagem convertida para WebP (${(dataUrl.length / 1024).toFixed(0)} KB em base64).`);
        } catch {
            setText("badge-msg", "Não foi possível converter essa imagem. Envie um PNG ou JPG.");
        }
    });
    ($("badge-icon-text") as HTMLTextAreaElement).addEventListener("input", event => {
        const value = (event.target as HTMLTextAreaElement).value.trim();
        const preview = $("badge-icon-preview") as HTMLImageElement;
        if (BADGE_ICON_RE.test(value)) {
            preview.src = value;
            preview.hidden = false;
        } else {
            preview.hidden = true;
        }
    });
    ($("badge-add") as HTMLButtonElement).addEventListener("click", () => {
        if (!draftUserId) {
            setText("badge-msg", "Carregue um usuário primeiro.");
            return;
        }
        const badge: StaffBadge = {
            id: ($("badge-id") as HTMLInputElement).value.trim(),
            name: ($("badge-name") as HTMLInputElement).value.trim(),
            description: ($("badge-desc") as HTMLInputElement).value.trim(),
            icon: ($("badge-icon-text") as HTMLTextAreaElement).value.trim()
        };
        if (!/^[A-Za-z0-9_-]{1,80}$/.test(badge.id) || !badge.name || !badge.description || !BADGE_ICON_RE.test(badge.icon)) {
            setText("badge-msg", "Badge inválida: id (letras, números, _ ou -, até 80), nome e descrição são obrigatórios, e o ícone precisa ser data:image/webp;base64,... (use o campo de arquivo para converter uma imagem).");
            return;
        }
        if (draftBadges.some(b => b.id === badge.id)) {
            setText("badge-msg", `Já existe uma badge com o id ${badge.id} neste perfil.`);
            return;
        }
        draftBadges = [...draftBadges, badge];
        for (const id of ["badge-id", "badge-name", "badge-desc", "badge-icon-text"]) {
            ($(id) as HTMLInputElement).value = "";
        }
        ($("badge-icon-preview") as HTMLImageElement).hidden = true;
        ($("badge-icon-file") as HTMLInputElement).value = "";
        renderDraftBadges();
    });
    ($("badge-save") as HTMLButtonElement).addEventListener("click", async () => {
        if (!draftUserId) {
            setText("badge-msg", "Carregue um usuário primeiro.");
            return;
        }
        try {
            const profile = (await staffFetch(`/api/staff/profiles/${draftUserId}/badges`, {
                method: "PUT",
                body: JSON.stringify({ badges: draftBadges })
            })) as StaffProfile;
            setText("badge-msg", `Badges salvas (revisão ${profile.revision}). O cliente passa a recebê-las em GET /api/client/profiles/${draftUserId}/badges.`);
            await refreshStaffProfiles();
        } catch (error) {
            setText("badge-msg", `Erro ao salvar: ${(error as Error).message}`);
        }
    });
    ($("badge-clear") as HTMLButtonElement).addEventListener("click", async () => {
        if (!draftUserId || !window.confirm(`Remover TODAS as badges de ${draftUserId}?`)) return;
        try {
            await staffFetch(`/api/staff/profiles/${draftUserId}/badges`, { method: "DELETE" });
            draftBadges = [];
            renderDraftBadges();
            setText("badge-msg", "Badges removidas.");
            await refreshStaffProfiles();
        } catch (error) {
            setText("badge-msg", `Erro ao remover: ${(error as Error).message}`);
        }
    });
}

try {
    wireStaff();
} catch {
    /* a seção staff só existe na página completa */
}
