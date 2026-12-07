 import { test, before, after } from "node:test";
import assert from "node:assert/strict";

const release = {
    tag_name: "v0.1.0",
    name: "Pandacord",
    body: "notas",
    published_at: "2026-12-01T12:00:00Z",
    html_url: "https://github.com/anjofatiado/Pandacord/releases/tag/v0.1.0",
    assets: [
        { name: "PandacordInstaller.exe", size: 5_000_000, browser_download_url: "https://example.test/PandacordInstaller.exe" },
        { name: "PandacordInstallerCli-Linux-x86_64", size: 4_000_000, browser_download_url: "https://example.test/linux" },
        { name: "PandacordMobile-1.0.apk", size: 9_000_000, browser_download_url: "https://example.test/app.apk" },
        { name: "LICENSE", size: 10, browser_download_url: "https://example.test/LICENSE" }
    ]
};

const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) =>
    String(url).startsWith("https://api.github.com/")
        ? new Response(JSON.stringify(release), { status: 200, headers: { "Content-Type": "application/json" } })
        : realFetch(url, init);

process.env.PANDACORD_DATA_DIR = new URL("./tmp-data/", import.meta.url).pathname;
const { createApp, classifyAsset } = await import("../dist-server/server.js");

let server, base;
before(async () => {
    server = createApp();
    await new Promise(r => server.listen(0, "127.0.0.1", r));
    base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

test("classifyAsset reconhece os arquivos da release", () => {
    assert.equal(classifyAsset("PandacordInstaller.exe").platform, "windows");
    assert.equal(classifyAsset("PandacordInstallerCli.exe").platform, "windows-cli");
    assert.equal(classifyAsset("PandacordInstallerCli-Linux-aarch64").platform, "linux-arm64");
    assert.equal(classifyAsset("LICENSE"), null);
});

test("GET /api/releases/latest lista só arquivos conhecidos e esconde a URL do GitHub", async () => {
    const data = await (await fetch(`${base}/api/releases/latest`)).json();
    assert.equal(data.version, "0.1.0");
    assert.deepEqual(data.assets.map(a => a.platform), ["windows", "linux-x64", "android"]);
    assert.equal(data.assets[0].download, "/api/download/windows");
    assert.equal("github" in data.assets[0], false);
});

test("GET /api/download/:platform redireciona e conta", async () => {
    const res = await fetch(`${base}/api/download/windows`, { redirect: "manual" });
    assert.equal(res.status, 302);
    assert.equal(res.headers.get("location"), "https://example.test/PandacordInstaller.exe");
    const stats = await (await fetch(`${base}/api/stats`)).json();
    assert.equal(stats.downloads, 1);
    assert.equal((await fetch(`${base}/api/download/nope`, { redirect: "manual" })).status, 404);
});

test("POST /api/client/install valida o corpo", async () => {
    const post = body => fetch(`${base}/api/client/install`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    assert.equal((await post({ platform: "windows", version: "0.1.0" })).status, 200);
    assert.equal((await post({ platform: "plan9", version: "1" })).status, 400);
    assert.equal((await fetch(`${base}/api/client/install`, { method: "POST", body: "{" })).status, 400);
});

test("GET perfil de badges devolve o formato esperado pelo cliente", async () => {
    const id = "123456789012345678";
    const data = await (await fetch(`${base}/api/client/profiles/${id}/badges`)).json();
    assert.deepEqual(data, { profileId: id, badges: [], layout: null, revision: 0 });
    assert.equal((await fetch(`${base}/api/client/profiles/abc/badges`)).status, 404);
});

test("rotas do site servem a página (SPA)", async () => {
    for (const path of ["/downloads", "/plugins", "/sobre"]) {
        const res = await fetch(`${base}${path}`);
        assert.equal(res.status, 200);
        assert.match(await res.text(), /Pandacord/);
    }
    assert.equal((await fetch(`${base}/rota-que-nao-existe`)).status, 404);
});

test("arquivos estáticos e proteção contra path traversal", async () => {
    const home = await fetch(`${base}/`);
    assert.equal(home.status, 200);
    assert.match(await home.text(), /Pandacord/);
    assert.equal((await fetch(`${base}/assets/logo.png`)).headers.get("content-type"), "image/png");
    assert.equal((await fetch(`${base}/nao-existe`)).status, 404);
    const raw = await new Promise(resolve => {
        import("node:net").then(({ connect }) => {
            const s = connect(Number(new URL(base).port), "127.0.0.1", () => s.write("GET /../server.mjs HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n"));
            let out = ""; s.on("data", d => (out += d)); s.on("end", () => resolve(out));
        });
    });
    assert.doesNotMatch(raw, /createServer/);
});
