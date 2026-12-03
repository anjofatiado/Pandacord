import { createServer } from "node:http";
import { readFile, writeFile, rename, mkdir, stat } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL(".", import.meta.url));
const PUBLIC_DIR = join(ROOT, "public");
const DATA_FILE = join(process.env.PANDACORD_DATA_DIR || join(ROOT, "data"), "stats.json");

function readBrandRepository() {
    try {
        return JSON.parse(readFileSync(join(ROOT, "..", "brand.json"), "utf8")).repository;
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

const MIME = {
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

export function classifyAsset(name) {
    if (/^PandacordInstaller\.exe$/i.test(name)) return { platform: "windows", label: "Windows (instalador)" };
    if (/^PandacordInstallerCli\.exe$/i.test(name)) return { platform: "windows-cli", label: "Windows (CLI)" };
    if (/^PandacordInstallerCli-Linux-x86_64$/i.test(name)) return { platform: "linux-x64", label: "Linux x86_64 (CLI)" };
    if (/^PandacordInstallerCli-Linux-aarch64$/i.test(name)) return { platform: "linux-arm64", label: "Linux ARM64 (CLI)" };
    if (/^PandacordMobile-.*\.apk$/i.test(name)) return { platform: "android", label: "Android (APK)" };
    if (/^desktop\.asar$/i.test(name)) return { platform: "asar", label: "desktop.asar (avançado)" };
    return null;
}

let releaseCache = { at: 0, value: null };

async function fetchLatestRelease() {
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
        const data = await response.json();
        const assets = (data.assets || [])
            .map(asset => {
                const kind = classifyAsset(asset.name);
                return kind && { ...kind, name: asset.name, size: asset.size, github: asset.browser_download_url };
            })
            .filter(Boolean);
        const value = {
            repository: config.repository,
            tag: data.tag_name,
            version: String(data.tag_name || "").replace(/^v/, ""),
            name: data.name,
            notes: data.body || "",
            publishedAt: data.published_at,
            url: data.html_url,
            assets
        };
        releaseCache = { at: now, value };
        return value;
    } catch (error) {
        
        if (releaseCache.value && now - releaseCache.at < config.staleMs) return releaseCache.value;
        throw error;
    }
}

export function resetReleaseCache() {
    releaseCache = { at: 0, value: null };
}


let stats = { downloads: {}, installs: 0, opens: 0, since: new Date().toISOString() };
let saveTimer = null;

function loadStats() {
    try {
        if (existsSync(DATA_FILE)) stats = { ...stats, ...JSON.parse(readFileSync(DATA_FILE, "utf8")) };
    } catch (error) {
        console.warn("Não foi possível ler stats.json:", error.message);
    }
}

function scheduleSave() {
    if (saveTimer) return;
    saveTimer = setTimeout(async () => {
        saveTimer = null;
        try {
            await mkdir(join(DATA_FILE, ".."), { recursive: true });
            const tmp = DATA_FILE + ".tmp";
            await writeFile(tmp, JSON.stringify(stats));
            await rename(tmp, DATA_FILE);
        } catch (error) {
            console.warn("Não foi possível salvar stats.json:", error.message);
        }
    }, 2000);
    saveTimer.unref?.();
}

loadStats();

const hits = new Map();
function rateLimited(ip, bucket, max, windowMs) {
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


const SECURITY_HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    "Content-Security-Policy":
        "default-src 'self'; img-src 'self' data:; style-src 'self' https://fonts.googleapis.com; " +
        "font-src https://fonts.gstatic.com; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
};

function send(res, status, body, headers = {}) {
    res.writeHead(status, { ...SECURITY_HEADERS, ...headers });
    res.end(body);
}

function sendJson(res, status, data, headers = {}) {
    send(res, status, JSON.stringify(data), {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        ...headers
    });
}

function clientIp(req) {
    return (req.headers["x-forwarded-for"] || "").split(",")[0].trim() || req.socket.remoteAddress || "unknown";
}

async function readJson(req, limit = 4096) {
    let size = 0;
    const chunks = [];
    for await (const chunk of req) {
        size += chunk.length;
        if (size > limit) throw Object.assign(new Error("Corpo da requisição grande demais."), { status: 413 });
        chunks.push(chunk);
    }
    if (!size) return {};
    try {
        return JSON.parse(Buffer.concat(chunks).toString("utf8"));
    } catch {
        throw Object.assign(new Error("JSON inválido."), { status: 400 });
    }
}

const PLATFORMS = new Set(["windows", "linux"]);
function validReport(body) {
    return PLATFORMS.has(body.platform) && typeof body.version === "string" && body.version.length <= 40;
}

// ---------- API ----------

async function handleApi(req, res, url) {
    const path = url.pathname;
    const ip = clientIp(req);

    if (path === "/api/health" && req.method === "GET") return sendJson(res, 200, { ok: true });

    if (path === "/api/releases/latest" && req.method === "GET") {
        try {
            const release = await fetchLatestRelease();
            const assets = release.assets.map(({ github, ...asset }) => ({ ...asset, download: `/api/download/${asset.platform}` }));
            return sendJson(res, 200, { ...release, assets }, { "Cache-Control": "public, max-age=60" });
        } catch (error) {
            return sendJson(res, 502, { error: "Não foi possível consultar a última versão agora.", detail: error.message });
        }
    }

    const download = path.match(/^\/api\/download\/([a-z0-9-]+)$/);
    if (download && (req.method === "GET" || req.method === "HEAD")) {
        if (rateLimited(ip, "download", 60, 60_000)) return sendJson(res, 429, { error: "Muitas requisições." });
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
            return sendJson(res, 502, { error: "Não foi possível consultar a última versão agora.", detail: error.message });
        }
    }

    if (path === "/api/stats" && req.method === "GET") {
        const total = Object.values(stats.downloads).reduce((a, b) => a + b, 0);
        return sendJson(res, 200, { downloads: total, byPlatform: stats.downloads, installs: stats.installs, since: stats.since }, { "Cache-Control": "public, max-age=60" });
    }

    // ----- Rotas usadas pelo cliente (instalador e plugin PandaBadges) -----

    if ((path === "/api/client/install" || path === "/api/client/open") && req.method === "POST") {
        if (rateLimited(ip, "report", 20, 60_000)) return sendJson(res, 429, { error: "Muitas requisições." });
        let body;
        try {
            body = await readJson(req);
        } catch (error) {
            return sendJson(res, error.status || 400, { error: error.message });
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
         
        return sendJson(res, 200, { profileId: profile[1], badges: [], layout: null, revision: 0 }, { "Cache-Control": "public, max-age=15" });
    }

    if (path.startsWith("/api/client/badge-layout")) {
        return sendJson(res, 501, { error: "O editor de layout de badges ainda não está disponível nesta API." });
    }

    return sendJson(res, 404, { error: "Rota não encontrada." });
}

// ---------- Arquivos estáticos ----------

async function serveStatic(req, res, url) {
    if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, "Método não permitido", { Allow: "GET, HEAD" });
    let pathname;
    try {
        pathname = decodeURIComponent(url.pathname);
    } catch {
        return send(res, 400, "Requisição inválida");
    }
    if (pathname.includes("\0")) return send(res, 400, "Requisição inválida");
    if (pathname.endsWith("/")) pathname += "index.html";
    const file = resolve(PUBLIC_DIR, "." + sep + normalize(pathname));
    if (file !== PUBLIC_DIR && !file.startsWith(PUBLIC_DIR + sep)) return send(res, 403, "Acesso negado");
    try {
        const info = await stat(file);
        if (!info.isFile()) throw new Error("not a file");
        const body = req.method === "HEAD" ? "" : await readFile(file);
        const ext = extname(file).toLowerCase();
        return send(res, 200, body, {
            "Content-Type": MIME[ext] || "application/octet-stream",
            "Content-Length": info.size,
            "Cache-Control": ext === ".html" ? "no-cache" : "public, max-age=3600"
        });
    } catch {
        try {
            const body = await readFile(join(PUBLIC_DIR, "404.html"));
            return send(res, 404, req.method === "HEAD" ? "" : body, { "Content-Type": MIME[".html"] });
        } catch {
            return send(res, 404, "Não encontrado");
        }
    }
}

export function createApp() {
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
