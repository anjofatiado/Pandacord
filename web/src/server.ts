import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { readFile, writeFile, rename, mkdir, stat, readdir } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL(".", import.meta.url));
// O servidor é compilado para dist-server/, um nível abaixo de web/.
// Em produção serve o build do Vite (web/dist); sem build, serve web/public.
const WEB_ROOT = resolve(ROOT, "..");
const DIST_DIR = join(WEB_ROOT, "dist");
const PUBLIC_DIR = join(WEB_ROOT, "public");
const STATIC_DIR = existsSync(DIST_DIR) ? DIST_DIR : PUBLIC_DIR;
const DATA_FILE = join(process.env.PANDACORD_DATA_DIR || join(WEB_ROOT, "data"), "stats.json");
// Lista de banimentos do aplicativo Pandacord (web/data/bans.json).
// Quem edita: os responsáveis pelo projeto, à mão ou por PR.
// O mod NUNCA escreve aqui: ele só lê (GET /api/bans) e mantém a própria
// lista local. IPs nunca são devolvidos pela API (só a contagem).
const BANS_FILE = join(process.env.PANDACORD_DATA_DIR || join(WEB_ROOT, "data"), "bans.json");

function readBrandRepository(): string | undefined {
    try {
        return (JSON.parse(readFileSync(join(WEB_ROOT, "..", "brand.json"), "utf8")) as { repository?: string }).repository;
    } catch {
        return undefined;
    }
}

export const config = {
    port: Number(process.env.PORT) || 3000,
    host: process.env.HOST || "0.0.0.0",
    repository: process.env.PANDACORD_REPOSITORY || readBrandRepository() || "anjofatiado/Pandacord",
    githubToken: process.env.GITHUB_TOKEN || "",
    cacheMs: 10 * 60 * 1000,
    staleMs: 24 * 60 * 60 * 1000
};

const MIME: Record<string, string> = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".png": "image/png",
    ".svg": "image/svg+xml",
    ".ico": "image/x-icon",
    ".webp": "image/webp",
    ".txt": "text/plain; charset=utf-8",
    ".xml": "application/xml; charset=utf-8"
};

export interface AssetKind {
    platform: string;
    label: string;
}

export function classifyAsset(name: string): (AssetKind & { name?: string; size?: number; github?: string }) | null {
    if (/^PandacordInstaller\.exe$/i.test(name)) return { platform: "windows", label: "Windows (instalador)" };
    if (/^PandacordInstallerCli\.exe$/i.test(name)) return { platform: "windows-cli", label: "Windows (CLI)" };
    if (/^PandacordInstallerCli-Linux-x86_64$/i.test(name)) return { platform: "linux-x64", label: "Linux x86_64 (CLI)" };
    if (/^PandacordInstallerCli-Linux-aarch64$/i.test(name)) return { platform: "linux-arm64", label: "Linux ARM64 (CLI)" };
    if (/^PandacordMobile-.*\.apk$/i.test(name)) return { platform: "android", label: "Android (APK)" };
    if (/^desktop\.asar$/i.test(name)) return { platform: "asar", label: "desktop.asar (avançado)" };
    return null;
}

interface ReleaseAsset extends AssetKind {
    name: string;
    size: number;
    github: string;
}

interface ReleaseInfo {
    repository: string;
    tag: string;
    version: string;
    name: string;
    notes: string;
    publishedAt: string;
    url: string;
    assets: ReleaseAsset[];
}

let releaseCache: { at: number; value: ReleaseInfo | null } = { at: 0, value: null };

async function fetchLatestRelease(): Promise<ReleaseInfo> {
    const now = Date.now();
    if (releaseCache.value && now - releaseCache.at < config.cacheMs) return releaseCache.value;
    try {
        const response = await fetch(`https://api.github.com/repos/${config.repository}/releases/latest`, {
            headers: {
                Accept: "application/vnd.github+json",
                "User-Agent": "Pandacord-Web",
                ...(config.githubToken ? { Authorization: `Bearer ${config.githubToken}` } : {})
            },
            signal: AbortSignal.timeout(10_000)
        });
        if (!response.ok) throw new Error(`GitHub respondeu ${response.status}`);
        const data = (await response.json()) as {
            tag_name?: string;
            name?: string;
            body?: string;
            published_at?: string;
            html_url?: string;
            assets?: { name: string; size: number; browser_download_url: string }[];
        };
        const assets = (data.assets || [])
            .map(asset => {
                const kind = classifyAsset(asset.name);
                return kind && { ...kind, name: asset.name, size: asset.size, github: asset.browser_download_url };
            })
            .filter((a): a is ReleaseAsset => Boolean(a));
        const value: ReleaseInfo = {
            repository: config.repository,
            tag: data.tag_name || "",
            version: String(data.tag_name || "").replace(/^v/, ""),
            name: data.name || "",
            notes: data.body || "",
            publishedAt: data.published_at || "",
            url: data.html_url || "",
            assets
        };
        releaseCache = { at: now, value };
        return value;
    } catch (error) {
        if (releaseCache.value && now - releaseCache.at < config.staleMs) return releaseCache.value;
        throw error;
    }
}

export function resetReleaseCache(): void {
    releaseCache = { at: 0, value: null };
}

// ---------- Lista de releases (com cache em memória) ----------

interface ReleaseListItem {
    tag: string;
    name: string;
    publishedAt: string;
    draft: boolean;
    prerelease: boolean;
    url: string;
}

let releasesListCache: { at: number; value: ReleaseListItem[] | null } = { at: 0, value: null };

async function fetchReleasesList(): Promise<ReleaseListItem[]> {
    const now = Date.now();
    if (releasesListCache.value && now - releasesListCache.at < config.cacheMs) return releasesListCache.value;
    const response = await fetch(`https://api.github.com/repos/${config.repository}/releases?per_page=100`, {
        headers: {
            Accept: "application/vnd.github+json",
            "User-Agent": "Pandacord-Web",
            ...(config.githubToken ? { Authorization: `Bearer ${config.githubToken}` } : {})
        },
        signal: AbortSignal.timeout(10_000)
    });
    if (!response.ok) throw new Error(`GitHub respondeu ${response.status}`);
    const data = (await response.json()) as {
        tag_name?: string;
        name?: string;
        published_at?: string;
        draft?: boolean;
        prerelease?: boolean;
        html_url?: string;
    }[];
    const value: ReleaseListItem[] = (Array.isArray(data) ? data : []).map(item => ({
        tag: item.tag_name || "",
        name: item.name || "",
        publishedAt: item.published_at || "",
        draft: Boolean(item.draft),
        prerelease: Boolean(item.prerelease),
        url: item.html_url || ""
    }));
    releasesListCache = { at: now, value };
    return value;
}

export function resetReleasesListCache(): void {
    releasesListCache = { at: 0, value: null };
}

// ---------- Plugins próprios do Pandacord (lidos do código do mod) ----------

const PLUGINS_DIR = join(WEB_ROOT, "..", "mod", "src", "pandacordplugins");

export interface OwnPlugin {
    id: string;
    name: string;
    description: string;
}

let pluginsCache: { at: number; value: OwnPlugin[] | null } = { at: 0, value: null };

async function fetchOwnPlugins(): Promise<OwnPlugin[]> {
    const now = Date.now();
    if (pluginsCache.value && now - pluginsCache.at < config.cacheMs) return pluginsCache.value;
    const entries = await readdir(PLUGINS_DIR, { withFileTypes: true });
    const plugins: OwnPlugin[] = [];
    for (const entry of entries) {
        if (!entry.isDirectory() || entry.name.startsWith("_")) continue;
        const dir = join(PLUGINS_DIR, entry.name);
        let source: string | null = null;
        for (const file of ["index.tsx", "index.ts"]) {
            try {
                source = await readFile(join(dir, file), "utf8");
                break;
            } catch {
                /* tenta o próximo nome de arquivo */
            }
        }
        if (!source) continue;
        const definition = source.slice(Math.max(0, source.indexOf("definePlugin({")));
        const name = definition.match(/name:\s*"([^"]+)"/)?.[1];
        const description = definition.match(/description:\s*"([^"]+)"/)?.[1];
        if (name && description) plugins.push({ id: entry.name, name, description });
    }
    plugins.sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
    pluginsCache = { at: now, value: plugins };
    return plugins;
}

export function resetPluginsCache(): void {
    pluginsCache = { at: 0, value: null };
}

// ---------- Banimentos do aplicativo Pandacord ----------

export interface AppBanUser {
    id: string;
    reason: string;
    date: string;
    bannedBy: string;
}

export interface AppBanIp {
    ip: string;
    reason: string;
    date: string;
    bannedBy: string;
}

interface AppBans {
    users: AppBanUser[];
    ips: AppBanIp[];
}

let bansCache: { at: number; value: AppBans | null } = { at: 0, value: null };

function loadBans(): AppBans {
    const now = Date.now();
    if (bansCache.value && now - bansCache.at < 60_000) return bansCache.value;
    let value: AppBans = { users: [], ips: [] };
    try {
        if (existsSync(BANS_FILE)) {
            const parsed = JSON.parse(readFileSync(BANS_FILE, "utf8")) as Partial<AppBans>;
            value = {
                users: Array.isArray(parsed.users) ? parsed.users.filter(u => typeof u?.id === "string") : [],
                ips: Array.isArray(parsed.ips) ? parsed.ips.filter(i => typeof i?.ip === "string") : [],
            };
        }
    } catch (error) {
        console.warn("Não foi possível ler bans.json:", (error as Error).message);
    }
    bansCache = { at: now, value };
    return value;
}

export function resetBansCache(): void {
    bansCache = { at: 0, value: null };
}

export function isUserBanned(userId: string): boolean {
    return loadBans().users.some(u => u.id === userId);
}

export function isIpBanned(ip: string): boolean {
    return loadBans().ips.some(i => i.ip === ip);
}

interface Stats {
    downloads: Record<string, number>;
    installs: number;
    opens: number;
    since: string;
}

let stats: Stats = { downloads: {}, installs: 0, opens: 0, since: new Date().toISOString() };
let saveTimer: ReturnType<typeof setTimeout> | null = null;

function loadStats(): void {
    try {
        if (existsSync(DATA_FILE)) stats = { ...stats, ...(JSON.parse(readFileSync(DATA_FILE, "utf8")) as Partial<Stats>) };
    } catch (error) {
        console.warn("Não foi possível ler stats.json:", (error as Error).message);
    }
}

function scheduleSave(): void {
    if (saveTimer) return;
    saveTimer = setTimeout(async () => {
        saveTimer = null;
        try {
            await mkdir(join(DATA_FILE, ".."), { recursive: true });
            const tmp = DATA_FILE + ".tmp";
            await writeFile(tmp, JSON.stringify(stats));
            await rename(tmp, DATA_FILE);
        } catch (error) {
            console.warn("Não foi possível salvar stats.json:", (error as Error).message);
        }
    }, 2000);
    saveTimer.unref?.();
}

loadStats();

const hits = new Map<string, { count: number; reset: number }>();
function rateLimited(ip: string, bucket: string, max: number, windowMs: number): boolean {
    const key = `${bucket}:${ip}`;
    const now = Date.now();
    const entry = hits.get(key);
    if (!entry || entry.reset < now) {
        hits.set(key, { count: 1, reset: now + windowMs });
        return false;
    }
    entry.count++;
    return entry.count > max;
}
setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of hits) if (entry.reset < now) hits.delete(key);
}, 60_000).unref();

const SECURITY_HEADERS: Record<string, string> = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    "Content-Security-Policy":
        "default-src 'self'; img-src 'self' data:; style-src 'self' https://fonts.googleapis.com; " +
        "font-src https://fonts.gstatic.com; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
};

function send(res: ServerResponse, status: number, body: string | Buffer, headers: Record<string, string> = {}): void {
    res.writeHead(status, { ...SECURITY_HEADERS, ...headers });
    res.end(body);
}

function sendJson(res: ServerResponse, status: number, data: unknown, headers: Record<string, string> = {}): void {
    send(res, status, JSON.stringify(data), {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        ...headers
    });
}

function clientIp(req: IncomingMessage): string {
    return ((req.headers["x-forwarded-for"] as string) || "").split(",")[0].trim() || req.socket.remoteAddress || "unknown";
}

async function readJson(req: IncomingMessage, limit = 4096): Promise<Record<string, unknown>> {
    let size = 0;
    const chunks: Buffer[] = [];
    for await (const chunk of req) {
        const buf = chunk as Buffer;
        size += buf.length;
        if (size > limit) throw Object.assign(new Error("Corpo da requisição grande demais."), { status: 413 });
        chunks.push(buf);
    }
    if (!size) return {};
    try {
        return JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<string, unknown>;
    } catch {
        throw Object.assign(new Error("JSON inválido."), { status: 400 });
    }
}

const PLATFORMS = new Set(["windows", "linux"]);
const KNOWN_PLATFORMS = ["windows", "windows-cli", "linux-x64", "linux-arm64", "android", "asar"];
function validReport(body: Record<string, unknown>): body is { platform: string; version: string } {
    return PLATFORMS.has(body.platform as string) && typeof body.version === "string" && body.version.length <= 40;
}

// ---------- API ----------

async function handleApi(req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
    const path = url.pathname;
    const ip = clientIp(req);

    if (path === "/api/health" && req.method === "GET") return sendJson(res, 200, { ok: true });

    if (path === "/api/releases/latest" && req.method === "GET") {
        try {
            const release = await fetchLatestRelease();
            const assets = release.assets.map(({ github: _github, ...asset }) => ({ ...asset, download: `/api/download/${asset.platform}` }));
            return sendJson(res, 200, { ...release, assets }, { "Cache-Control": "public, max-age=60" });
        } catch (error) {
            return sendJson(res, 502, { error: "Não foi possível consultar a última versão agora.", detail: (error as Error).message });
        }
    }

    if (path === "/api/releases" && req.method === "GET") {
        const rawLimit = Number(url.searchParams.get("limit") ?? "10");
        const limit = Number.isFinite(rawLimit) ? Math.min(100, Math.max(1, Math.floor(rawLimit))) : 10;
        try {
            const releases = await fetchReleasesList();
            return sendJson(res, 200, releases.slice(0, limit), { "Cache-Control": "public, max-age=60" });
        } catch (error) {
            return sendJson(res, 502, { error: "Não foi possível consultar as versões agora.", detail: (error as Error).message });
        }
    }

    if (path === "/api/changelog" && req.method === "GET") {
        try {
            const release = await fetchLatestRelease();
            return sendJson(res, 200, {
                tag: release.tag,
                name: release.name,
                body: release.notes,
                publishedAt: release.publishedAt,
                url: release.url
            }, { "Cache-Control": "public, max-age=60" });
        } catch (error) {
            return sendJson(res, 502, { error: "Não foi possível consultar a última versão agora.", detail: (error as Error).message });
        }
    }

    if (path === "/api/plugins" && req.method === "GET") {
        try {
            const plugins = await fetchOwnPlugins();
            return sendJson(res, 200, { count: plugins.length, plugins }, { "Cache-Control": "public, max-age=60" });
        } catch (error) {
            return sendJson(res, 502, { error: "Não foi possível listar os plugins agora.", detail: (error as Error).message });
        }
    }

    // Lista pública de banimentos do aplicativo. Os IPs nunca são expostos
    // aqui (só a contagem): IP é dado pessoal e a lista é pública.
    if (path === "/api/bans" && req.method === "GET") {
        const bans = loadBans();
        return sendJson(res, 200, { users: bans.users, ips: bans.ips.length }, { "Cache-Control": "public, max-age=60" });
    }

    const download = path.match(/^\/api\/download\/([a-z0-9-]+)$/);
    if (download && (req.method === "GET" || req.method === "HEAD")) {
        if (rateLimited(ip, "download", 60, 60_000)) return sendJson(res, 429, { error: "Muitas requisições." });
        if (!KNOWN_PLATFORMS.includes(download[1])) {
            return sendJson(res, 404, { error: `Plataforma desconhecida: ${download[1]}.`, platforms: KNOWN_PLATFORMS });
        }
        try {
            const release = await fetchLatestRelease();
            const asset = release.assets.find(a => a.platform === download[1]);
            if (!asset) return sendJson(res, 404, { error: "Arquivo não encontrado para esta plataforma." });
            if (req.method === "GET") {
                stats.downloads[asset.platform] = (stats.downloads[asset.platform] || 0) + 1;
                scheduleSave();
            }
            return send(res, 302, "", { Location: asset.github, "Cache-Control": "no-store" });
        } catch (error) {
            return sendJson(res, 502, { error: "Não foi possível consultar a última versão agora.", detail: (error as Error).message });
        }
    }

    if (path === "/api/stats" && req.method === "GET") {
        const total = Object.values(stats.downloads).reduce((a, b) => a + b, 0);
        return sendJson(res, 200, { downloads: total, byPlatform: stats.downloads, installs: stats.installs, since: stats.since }, { "Cache-Control": "public, max-age=60" });
    }

    // ----- Rotas usadas pelo cliente (instalador e plugin PandaBadges) -----
    // Serviços do Pandacord: IPs banidos recebem 403 em todas elas. O IP só
    // é conhecido quando o usuário usa os serviços do Pandacord — o mod não
    // tem acesso ao IP de ninguém no Discord.
    if (path.startsWith("/api/client/") && isIpBanned(ip)) {
        return sendJson(res, 403, { error: "Acesso negado." });
    }

    if ((path === "/api/client/install" || path === "/api/client/open") && req.method === "POST") {
        if (rateLimited(ip, "report", 20, 60_000)) return sendJson(res, 429, { error: "Muitas requisições." });
        let body: Record<string, unknown>;
        try {
            body = await readJson(req);
        } catch (error) {
            return sendJson(res, (error as { status?: number }).status || 400, { error: (error as Error).message });
        }
        if (!validReport(body)) return sendJson(res, 400, { error: "Dados inválidos." });
        if (path === "/api/client/install") stats.installs++;
        else stats.opens++;
        scheduleSave();
        return sendJson(res, 200, { ok: true });
    }

    const profile = path.match(/^\/api\/client\/profiles\/(\d{17,20})\/badges$/);
    if (profile && req.method === "GET") {
        if (rateLimited(ip, "profiles", 120, 60_000)) return sendJson(res, 429, { error: "Muitas requisições." });
        // Usuário banido do aplicativo: sem serviços do Pandacord (sem badges).
        if (isUserBanned(profile[1])) return sendJson(res, 403, { error: "Este usuário está banido do Pandacord." });
        return sendJson(res, 200, { profileId: profile[1], badges: [], layout: null, revision: 0 }, { "Cache-Control": "public, max-age=15" });
    }

    if (path.startsWith("/api/client/badge-layout")) {
        return sendJson(res, 501, { error: "O editor de layout de badges ainda não está disponível nesta API." });
    }

    return sendJson(res, 404, { error: "Rota não encontrada." });
}

// ---------- Arquivos estáticos ----------

// Rotas servidas pelo roteador do cliente (SPA). Caminhos fora desta lista
// que não correspondem a um arquivo continuam respondendo 404.
const SPA_ROUTES = new Set(["/", "/downloads", "/plugins", "/sobre"]);

async function serveStatic(req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
    if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, "Método não permitido", { Allow: "GET, HEAD" });
    let pathname: string;
    try {
        pathname = decodeURIComponent(url.pathname);
    } catch {
        return send(res, 400, "Requisição inválida");
    }
    if (pathname.includes("\0")) return send(res, 400, "Requisição inválida");
    // Rotas do site (SPA): servem o index.html para o roteador do cliente.
    // Qualquer outro caminho sem arquivo continua 404, como antes.
    if (SPA_ROUTES.has(pathname)) {
        try {
            const indexPath = join(STATIC_DIR, "index.html");
            const info = await stat(indexPath);
            const body = req.method === "HEAD" ? "" : await readFile(indexPath);
            return send(res, 200, body, {
                "Content-Type": MIME[".html"],
                "Content-Length": String(info.size),
                "Cache-Control": "no-cache"
            });
        } catch {
            /* sem index.html: cai no fluxo normal de 404 abaixo */
        }
    }
    if (pathname.endsWith("/")) pathname += "index.html";
    const file = resolve(STATIC_DIR, "." + sep + normalize(pathname));
    if (file !== STATIC_DIR && !file.startsWith(STATIC_DIR + sep)) return send(res, 403, "Acesso negado");
    try {
        const info = await stat(file);
        if (!info.isFile()) throw new Error("not a file");
        const body = req.method === "HEAD" ? "" : await readFile(file);
        const ext = extname(file).toLowerCase();
        return send(res, 200, body, {
            "Content-Type": MIME[ext] || "application/octet-stream",
            "Content-Length": String(info.size),
            "Cache-Control": ext === ".html" ? "no-cache" : "public, max-age=3600"
        });
    } catch {
        try {
            const body = await readFile(join(STATIC_DIR, "404.html"));
            return send(res, 404, req.method === "HEAD" ? "" : body, { "Content-Type": MIME[".html"] });
        } catch {
            return send(res, 404, "Não encontrado");
        }
    }
}

export function createApp(): Server {
    return createServer(async (req, res) => {
        try {
            const url = new URL(req.url || "/", "http://localhost");
            if (url.pathname.startsWith("/api/")) return await handleApi(req, res, url);
            return await serveStatic(req, res, url);
        } catch (error) {
            console.error(error);
            if (!res.headersSent) sendJson(res, 500, { error: "Erro interno." });
            else res.end();
        }
    });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    createApp().listen(config.port, config.host, () => {
        console.log(`Pandacord web em http://localhost:${config.port}  (repositório: ${config.repository})`);
    });
}
