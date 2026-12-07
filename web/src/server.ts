import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { timingSafeEqual } from "node:crypto";
import { readFile, writeFile, rename, mkdir, stat, readdir } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import { isIP } from "node:net";
import { dirname, extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL(".", import.meta.url));
const WEB_ROOT = resolve(ROOT, "..");
const DIST_DIR = join(WEB_ROOT, "dist");
const PUBLIC_DIR = join(WEB_ROOT, "public");
const STATIC_DIR = existsSync(DIST_DIR) ? DIST_DIR : PUBLIC_DIR;
const DATA_FILE = join(process.env.PANDACORD_DATA_DIR || join(WEB_ROOT, "data"), "stats.json");
// O mod NUNCA escreve aqui: ele só lê (GET /api/bans) e mantém a própria
// lista local. IPs nunca são devolvidos pela API (só a contagem).
const BANS_FILE = join(process.env.PANDACORD_DATA_DIR || join(WEB_ROOT, "data"), "bans.json");
const PROFILES_FILE = join(process.env.PANDACORD_DATA_DIR || join(WEB_ROOT, "data"), "profiles.json");

function readPackageVersion(): string {
    try {
        return (JSON.parse(readFileSync(join(WEB_ROOT, "package.json"), "utf8")) as { version?: string }).version || "";
    } catch {
        return "";
    }
}

export const version = readPackageVersion();
const startedAt = new Date();

/** Log estruturado (uma linha JSON por evento) no stdout. */
function log(level: "info" | "warn" | "error", msg: string, fields: Record<string, unknown> = {}): void {
    const line = JSON.stringify({ ts: new Date().toISOString(), level, msg, ...fields });
    if (level === "error") console.error(line);
    else console.log(line);
}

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
    if (/^PandacordManager-.*\.apk$/i.test(name)) return { platform: "android-manager", label: "Android (Pandacord Manager)" };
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
    try {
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
    } catch (error) {
        // Mesmo fallback de fetchLatestRelease: se o GitHub falhar, serve a
        // lista em cache por até 24h em vez de devolver 502 de imediato.
        if (releasesListCache.value && now - releasesListCache.at < config.staleMs) return releasesListCache.value;
        throw error;
    }
}

export function resetReleasesListCache(): void {
    releasesListCache = { at: 0, value: null };
}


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
        log("warn", "Não foi possível ler bans.json", { error: (error as Error).message });
    }
    bansCache = { at: now, value };
    return value;
}

export function resetBansCache(): void {
    bansCache = { at: 0, value: null };
}

async function saveBans(value: AppBans): Promise<void> {
    await mkdir(dirname(BANS_FILE), { recursive: true });
    const tmp = BANS_FILE + ".tmp";
    await writeFile(tmp, JSON.stringify(value));
    await rename(tmp, BANS_FILE);
    bansCache = { at: Date.now(), value };
}

// ─── Perfis de badges (PandaBadges) ──────────────────────────────────────────
// As badges são registros arbitrários { id, name, description, icon } servidos
// por GET /api/client/profiles/:id/badges. Não existe catálogo fixo de badges
// no Pandacord: a staff define cada badge. O cliente só exibe ícones
// "data:image/webp;base64,..." (filtro do PandaBadges), por isso o servidor
// valida o ícone nesse formato — badge com outro formato seria descartada
// silenciosamente no cliente. Perfis ficam em web/data/profiles.json.
export interface StoredBadge {
    id: string;
    name: string;
    description: string;
    icon: string;
}

export interface BadgeLayout {
    revision: number;
    order: string[];
    hidden: string[];
    updatedAt?: number;
}

export interface StoredProfile {
    profileId: string;
    badges: StoredBadge[];
    layout: BadgeLayout | null;
    revision: number;
    updatedAt: string;
}

export const BADGE_ICON_RE = /^data:image\/webp;base64,[A-Za-z0-9+/=]+$/;
const MAX_BADGES_PER_PROFILE = 128;
const MAX_BADGE_ICON_CHARS = 512_000;

export function validBadge(value: unknown): value is StoredBadge {
    if (!value || typeof value !== "object") return false;
    const b = value as Record<string, unknown>;
    return (
        typeof b.id === "string" && /^[A-Za-z0-9_-]{1,80}$/.test(b.id) &&
        typeof b.name === "string" && b.name.trim().length >= 1 && b.name.length <= 200 &&
        typeof b.description === "string" && b.description.trim().length >= 1 && b.description.length <= 200 &&
        typeof b.icon === "string" && b.icon.length <= MAX_BADGE_ICON_CHARS && BADGE_ICON_RE.test(b.icon)
    );
}

let profilesCache: { at: number; value: Map<string, StoredProfile> | null } = { at: 0, value: null };

export function loadProfiles(): Map<string, StoredProfile> {
    const now = Date.now();
    if (profilesCache.value && now - profilesCache.at < 60_000) return profilesCache.value;
    const value = new Map<string, StoredProfile>();
    try {
        if (existsSync(PROFILES_FILE)) {
            const parsed = JSON.parse(readFileSync(PROFILES_FILE, "utf8")) as { profiles?: Record<string, unknown> };
            const records = parsed && typeof parsed.profiles === "object" && parsed.profiles !== null ? parsed.profiles : {};
            for (const [key, raw] of Object.entries(records)) {
                if (!/^\d{17,20}$/.test(key) || !raw || typeof raw !== "object") continue;
                const p = raw as Record<string, unknown>;
                const badges = Array.isArray(p.badges) ? p.badges.filter(validBadge).slice(0, MAX_BADGES_PER_PROFILE) : [];
                value.set(key, {
                    profileId: key,
                    badges,
                    layout: null,
                    revision: Number.isSafeInteger(p.revision) ? (p.revision as number) : 0,
                    updatedAt: typeof p.updatedAt === "string" ? p.updatedAt : ""
                });
            }
        }
    } catch (error) {
        log("warn", "Não foi possível ler profiles.json", { error: (error as Error).message });
    }
    profilesCache = { at: now, value };
    return value;
}

export function resetProfilesCache(): void {
    profilesCache = { at: 0, value: null };
}

async function saveProfiles(value: Map<string, StoredProfile>): Promise<void> {
    await mkdir(dirname(PROFILES_FILE), { recursive: true });
    const tmp = PROFILES_FILE + ".tmp";
    await writeFile(tmp, JSON.stringify({ profiles: Object.fromEntries(value) }));
    await rename(tmp, PROFILES_FILE);
    profilesCache = { at: Date.now(), value };
}

export function getStoredProfile(userId: string): StoredProfile | null {
    return loadProfiles().get(userId) ?? null;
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
        if (existsSync(DATA_FILE)) {
            const parsed = JSON.parse(readFileSync(DATA_FILE, "utf8")) as Partial<Stats>;
            // Valida o formato: um stats.json corrompido (ex.: downloads como
            // string) quebrava /api/stats e a contagem de downloads com 500.
            const downloads: Record<string, number> = {};
            if (parsed.downloads && typeof parsed.downloads === "object") {
                for (const [k, v] of Object.entries(parsed.downloads)) {
                    if (typeof v === "number" && Number.isFinite(v) && v >= 0) downloads[k] = v;
                }
            }
            stats = {
                downloads,
                installs: typeof parsed.installs === "number" && Number.isFinite(parsed.installs) && parsed.installs >= 0 ? parsed.installs : 0,
                opens: typeof parsed.opens === "number" && Number.isFinite(parsed.opens) && parsed.opens >= 0 ? parsed.opens : 0,
                since: typeof parsed.since === "string" && parsed.since ? parsed.since : stats.since
            };
        }
    } catch (error) {
        log("warn", "Não foi possível ler stats.json", { error: (error as Error).message });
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
            log("warn", "Não foi possível salvar stats.json", { error: (error as Error).message });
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
const KNOWN_PLATFORMS = ["windows", "windows-cli", "linux-x64", "linux-arm64", "android", "android-manager", "asar"];
function validReport(body: Record<string, unknown>): body is { platform: string; version: string } {
    return PLATFORMS.has(body.platform as string) && typeof body.version === "string" && body.version.length <= 40;
}

// ─── Autenticação do painel staff ────────────────────────────────────────────
// Token simples via variável de ambiente STAFF_TOKEN (nunca no código).
// Se a variável não estiver definida, os endpoints funcionam sem token, mas
// o painel mostra um aviso visível de que está aberto. Token aceito no
// header Authorization: Bearer <token> ou X-Staff-Token.
export function staffAuthEnabled(): boolean {
    return Boolean(process.env.STAFF_TOKEN);
}

function staffAuthorized(req: IncomingMessage): boolean {
    const token = process.env.STAFF_TOKEN;
    if (!token) return true;
    const auth = req.headers.authorization || "";
    const provided = auth.startsWith("Bearer ") ? auth.slice("Bearer ".length) : (req.headers["x-staff-token"] as string) || "";
    if (!provided) return false;
    const a = Buffer.from(provided);
    const b = Buffer.from(token);
    return a.length === b.length && timingSafeEqual(a, b);
}

function today(): string {
    return new Date().toISOString().slice(0, 10);
}


async function handleApi(req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
    const path = url.pathname;
    const ip = clientIp(req);

    if (path === "/api/health" && req.method === "GET") return sendJson(res, 200, { ok: true });

    if (path === "/api/diagnostics" && req.method === "GET") {
        const github: { reachable: boolean; status: number | null; error: string | null; checkedAt: string } = {
            reachable: false,
            status: null,
            error: null,
            checkedAt: new Date().toISOString()
        };
        try {
            const response = await fetch(`https://api.github.com/repos/${config.repository}`, {
                headers: {
                    Accept: "application/vnd.github+json",
                    "User-Agent": "Pandacord-Web",
                    ...(config.githubToken ? { Authorization: `Bearer ${config.githubToken}` } : {})
                },
                signal: AbortSignal.timeout(5000)
            });
            github.reachable = response.ok;
            github.status = response.status;
            if (!response.ok) github.error = `GitHub respondeu ${response.status}`;
        } catch (error) {
            github.error = (error as Error).message;
        }
        let plugins: { count: number; error: string | null } = { count: 0, error: null };
        try {
            plugins.count = (await fetchOwnPlugins()).length;
        } catch (error) {
            plugins.error = (error as Error).message;
        }
        const bans = loadBans();
        return sendJson(res, 200, {
            version,
            repository: config.repository,
            startedAt: startedAt.toISOString(),
            uptimeSeconds: Math.floor(process.uptime()),
            github,
            plugins,
            bans: { users: bans.users.length, ips: bans.ips.length },
            staffAuthEnabled: staffAuthEnabled()
        });
    }

    // ─── Painel staff ────────────────────────────────────────────────────────
    if (path === "/api/staff/bans" && req.method === "GET") {
        if (!staffAuthorized(req)) return sendJson(res, 401, { error: "Token de staff inválido ou ausente." });
        const bans = loadBans();
        return sendJson(res, 200, { authEnabled: staffAuthEnabled(), users: bans.users, ips: bans.ips });
    }

    if (path === "/api/staff/bans" && req.method === "POST") {
        if (!staffAuthorized(req)) return sendJson(res, 401, { error: "Token de staff inválido ou ausente." });
        if (rateLimited(ip, "staff", 60, 60_000)) return sendJson(res, 429, { error: "Muitas requisições." });
        let body: Record<string, unknown>;
        try {
            body = await readJson(req);
        } catch (error) {
            return sendJson(res, (error as { status?: number }).status || 400, { error: (error as Error).message });
        }
        const type = body.type === "user" || body.type === "ip" ? body.type : null;
        const id = typeof body.id === "string" ? body.id.trim() : "";
        const reason = typeof body.reason === "string" ? body.reason.trim() : "";
        const date = typeof body.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.date) ? body.date : today();
        const bannedBy = typeof body.bannedBy === "string" && body.bannedBy.trim() ? body.bannedBy.trim().slice(0, 80) : "staff";
        if (!type || !id || !reason || reason.length > 200) {
            return sendJson(res, 400, { error: "Dados inválidos: informe type (user|ip), id e reason." });
        }
        if (type === "user" && !/^\d{17,20}$/.test(id)) return sendJson(res, 400, { error: "ID de usuário inválido: 17 a 20 dígitos." });
        if (type === "ip" && isIP(id) === 0) return sendJson(res, 400, { error: "IP inválido." });
        const bans = loadBans();
        if (type === "user" && bans.users.some(u => u.id === id)) return sendJson(res, 409, { error: "Usuário já banido." });
        if (type === "ip" && bans.ips.some(i => i.ip === id)) return sendJson(res, 409, { error: "IP já banido." });
        const entry = type === "user"
            ? { id, reason, date, bannedBy }
            : { ip: id, reason, date, bannedBy };
        const next: AppBans = type === "user"
            ? { users: [...bans.users, entry as AppBanUser], ips: bans.ips }
            : { users: bans.users, ips: [...bans.ips, entry as AppBanIp] };
        try {
            await saveBans(next);
        } catch (error) {
            return sendJson(res, 500, { error: "Não foi possível salvar bans.json.", detail: (error as Error).message });
        }
        return sendJson(res, 201, entry);
    }

    const staffBanDelete = path.match(/^\/api\/staff\/bans\/(user|ip)\/(.+)$/);
    if (staffBanDelete && req.method === "DELETE") {
        if (!staffAuthorized(req)) return sendJson(res, 401, { error: "Token de staff inválido ou ausente." });
        if (rateLimited(ip, "staff", 60, 60_000)) return sendJson(res, 429, { error: "Muitas requisições." });
        let id: string;
        try {
            id = decodeURIComponent(staffBanDelete[2]);
        } catch {
            return sendJson(res, 400, { error: "ID inválido." });
        }
        const bans = loadBans();
        const next: AppBans = staffBanDelete[1] === "user"
            ? { users: bans.users.filter(u => u.id !== id), ips: bans.ips }
            : { users: bans.users, ips: bans.ips.filter(i => i.ip !== id) };
        const removed = staffBanDelete[1] === "user" ? next.users.length < bans.users.length : next.ips.length < bans.ips.length;
        if (!removed) return sendJson(res, 404, { error: "Ban não encontrado." });
        try {
            await saveBans(next);
        } catch (error) {
            return sendJson(res, 500, { error: "Não foi possível salvar bans.json.", detail: (error as Error).message });
        }
        return sendJson(res, 200, { ok: true });
    }

    if (path === "/api/staff/profiles" && req.method === "GET") {
        if (!staffAuthorized(req)) return sendJson(res, 401, { error: "Token de staff inválido ou ausente." });
        const profiles = [...loadProfiles().values()].map(p => ({
            profileId: p.profileId,
            badges: p.badges.length,
            revision: p.revision,
            updatedAt: p.updatedAt
        }));
        return sendJson(res, 200, { authEnabled: staffAuthEnabled(), profiles });
    }

    const staffProfile = path.match(/^\/api\/staff\/profiles\/(\d{17,20})\/badges$/);
    if (staffProfile && (req.method === "GET" || req.method === "PUT" || req.method === "DELETE")) {
        if (!staffAuthorized(req)) return sendJson(res, 401, { error: "Token de staff inválido ou ausente." });
        if (req.method !== "GET" && rateLimited(ip, "staff", 60, 60_000)) return sendJson(res, 429, { error: "Muitas requisições." });
        const userId = staffProfile[1];
        if (req.method === "GET") {
            const profile = getStoredProfile(userId);
            if (!profile) return sendJson(res, 404, { error: "Usuário sem badges registradas." });
            return sendJson(res, 200, { ...profile, authEnabled: staffAuthEnabled() });
        }
        if (req.method === "DELETE") {
            const profiles = loadProfiles();
            if (!profiles.has(userId)) return sendJson(res, 404, { error: "Usuário sem badges registradas." });
            profiles.delete(userId);
            try {
                await saveProfiles(profiles);
            } catch (error) {
                return sendJson(res, 500, { error: "Não foi possível salvar profiles.json.", detail: (error as Error).message });
            }
            return sendJson(res, 200, { ok: true });
        }
        // PUT: substitui a lista de badges do usuário.
        let body: Record<string, unknown>;
        try {
            body = await readJson(req, 1024 * 1024);
        } catch (error) {
            return sendJson(res, (error as { status?: number }).status || 400, { error: (error as Error).message });
        }
        if (!Array.isArray(body.badges) || body.badges.length > MAX_BADGES_PER_PROFILE) {
            return sendJson(res, 400, { error: `Informe badges como lista de no máximo ${MAX_BADGES_PER_PROFILE} itens.` });
        }
        const seen = new Set<string>();
        for (const badge of body.badges) {
            if (!validBadge(badge)) {
                return sendJson(res, 400, { error: "Badge inválida: cada badge precisa de id (letras, números, _ ou -, até 80), name e description (até 200 caracteres) e icon como data:image/webp;base64,..." });
            }
            if (seen.has((badge as StoredBadge).id)) return sendJson(res, 400, { error: `Badge duplicada: ${(badge as StoredBadge).id}.` });
            seen.add((badge as StoredBadge).id);
        }
        const profiles = loadProfiles();
        const previous = profiles.get(userId);
        const profile: StoredProfile = {
            profileId: userId,
            badges: body.badges as StoredBadge[],
            layout: previous?.layout ?? null,
            revision: (previous?.revision ?? 0) + 1,
            updatedAt: new Date().toISOString()
        };
        profiles.set(userId, profile);
        try {
            await saveProfiles(profiles);
        } catch (error) {
            return sendJson(res, 500, { error: "Não foi possível salvar profiles.json.", detail: (error as Error).message });
        }
        return sendJson(res, 200, profile);
    }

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
        if (isUserBanned(profile[1])) return sendJson(res, 403, { error: "Este usuário está banido do Pandacord." });
        const stored = getStoredProfile(profile[1]);
        return sendJson(res, 200, {
            profileId: profile[1],
            badges: stored?.badges ?? [],
            layout: stored?.layout ?? null,
            revision: stored?.revision ?? 0
        }, { "Cache-Control": "public, max-age=15" });
    }

    if (path.startsWith("/api/client/badge-layout")) {
        return sendJson(res, 501, { error: "O editor de layout de badges ainda não está disponível nesta API." });
    }

    return sendJson(res, 404, { error: "Rota não encontrada." });
}


const SPA_ROUTES = new Set(["/", "/downloads", "/plugins", "/sobre", "/staff"]);

async function serveStatic(req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
    if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, "Método não permitido", { Allow: "GET, HEAD" });
    let pathname: string;
    try {
        pathname = decodeURIComponent(url.pathname);
    } catch {
        return send(res, 400, "Requisição inválida");
    }
    if (pathname.includes("\0")) return send(res, 400, "Requisição inválida");
    // Rotas SPA também valem com barra final (/downloads/ é /downloads).
    const spaPath = pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
    if (SPA_ROUTES.has(spaPath)) {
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
        const started = Date.now();
        let url: URL;
        try {
            url = new URL(req.url || "/", "http://localhost");
        } catch {
            url = new URL("/", "http://localhost");
        }
        try {
            if (url.pathname.startsWith("/api/")) await handleApi(req, res, url);
            else await serveStatic(req, res, url);
        } catch (error) {
            log("error", "Erro interno ao atender requisição", { method: req.method, path: url.pathname, error: (error as Error).message });
            if (!res.headersSent) sendJson(res, 500, { error: "Erro interno." });
            else res.end();
        } finally {
            log("info", "request", { method: req.method, path: url.pathname, status: res.statusCode, ms: Date.now() - started });
        }
    });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    createApp().listen(config.port, config.host, () => {
        console.log(`Pandacord web em http://localhost:${config.port}  (repositório: ${config.repository})`);
    });
}
