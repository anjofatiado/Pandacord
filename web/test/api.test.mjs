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
        { name: "PandacordManager-0.1.1.apk", size: 8_000_000, browser_download_url: "https://example.test/manager.apk" },
        { name: "LICENSE", size: 10, browser_download_url: "https://example.test/LICENSE" }
    ]
};

const release2 = {
    tag_name: "v0.0.9",
    name: "Pandacord 0.0.9",
    body: "notas antigas",
    published_at: "2026-11-01T12:00:00Z",
    draft: false,
    prerelease: false,
    html_url: "https://github.com/anjofatiado/Pandacord/releases/tag/v0.0.9",
    assets: []
};

const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
    const u = String(url);
    if (u.startsWith("https://api.github.com/")) {
        if (u.includes("/releases/latest")) {
            return new Response(JSON.stringify(release), { status: 200, headers: { "Content-Type": "application/json" } });
        }
        if (u.includes("/releases")) {
            return new Response(JSON.stringify([release, release2]), { status: 200, headers: { "Content-Type": "application/json" } });
        }
    }
    return realFetch(url, init);
};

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
    assert.equal(classifyAsset("PandacordManager-0.1.1.apk").platform, "android-manager");
    assert.equal(classifyAsset("LICENSE"), null);
});

test("GET /api/releases/latest lista só arquivos conhecidos e esconde a URL do GitHub", async () => {
    const data = await (await fetch(`${base}/api/releases/latest`)).json();
    assert.equal(data.version, "0.1.0");
    assert.deepEqual(data.assets.map(a => a.platform), ["windows", "linux-x64", "android", "android-manager"]);
    assert.equal(data.assets[0].download, "/api/download/windows");
    assert.equal("github" in data.assets[0], false);
    const manager = await fetch(`${base}/api/download/android-manager`, { method: "HEAD", redirect: "manual" });
    assert.equal(manager.status, 302);
    assert.equal(manager.headers.get("location"), "https://example.test/manager.apk");
});

test("GET /api/releases lista as releases com ?limit=", async () => {
    const data = await (await fetch(`${base}/api/releases`)).json();
    assert.equal(data.length, 2);
    assert.equal(data[0].tag, "v0.1.0");
    assert.equal(data[0].name, "Pandacord");
    assert.equal(data[0].draft, false);
    assert.equal(data[0].prerelease, false);
    assert.equal(data[0].publishedAt, "2026-12-01T12:00:00Z");
    assert.equal(data[1].tag, "v0.0.9");
    const one = await (await fetch(`${base}/api/releases?limit=1`)).json();
    assert.equal(one.length, 1);
    assert.equal(one[0].tag, "v0.1.0");
});

test("GET /api/changelog devolve as notas da última release", async () => {
    const data = await (await fetch(`${base}/api/changelog`)).json();
    assert.equal(data.tag, "v0.1.0");
    assert.equal(data.name, "Pandacord");
    assert.equal(data.body, "notas");
});

test("GET /api/plugins lista os plugins próprios lidos do código", async () => {
    const data = await (await fetch(`${base}/api/plugins`)).json();
    assert.equal(data.count, data.plugins.length);
    assert.ok(data.count >= 16);
    const names = data.plugins.map(p => p.name);
    for (const name of ["PandaNotes", "PandaCopy", "PandaVoiceTimer", "PandaLocalTime", "PandaReminders", "PandaGitHubLinks"]) {
        assert.ok(names.includes(name), `falta o plugin ${name}`);
    }
    const notes = data.plugins.find(p => p.name === "PandaNotes");
    assert.match(notes.description, /anota/i);
});

test("GET /api/download/:platform devolve erro claro para plataforma desconhecida", async () => {
    const res = await fetch(`${base}/api/download/plan9`, { redirect: "manual" });
    assert.equal(res.status, 404);
    const data = await res.json();
    assert.match(data.error, /plan9/);
    assert.ok(data.platforms.includes("windows"));
    assert.ok(data.platforms.includes("android"));
    assert.ok(data.platforms.includes("asar"));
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
    // Isola o teste: um run anterior pode ter deixado bans.json com este
    // usuário banido (o teste de bans usa o mesmo ID).
    const { writeFile, mkdir } = await import("node:fs/promises");
    const { resetBansCache } = await import("../dist-server/server.js");
    const dir = new URL("./tmp-data/", import.meta.url).pathname;
    await mkdir(dir, { recursive: true });
    await writeFile(`${dir}bans.json`, JSON.stringify({ users: [], ips: [] }));
    resetBansCache();
    const id = "123456789012345678";
    const data = await (await fetch(`${base}/api/client/profiles/${id}/badges`)).json();
    assert.deepEqual(data, { profileId: id, badges: [], layout: null, revision: 0 });
    assert.equal((await fetch(`${base}/api/client/profiles/abc/badges`)).status, 404);
});

test("banimentos do aplicativo: GET /api/bans e 403 para banidos", async () => {
    const { writeFile, mkdir } = await import("node:fs/promises");
    const { resetBansCache } = await import("../dist-server/server.js");
    const dir = new URL("./tmp-data/", import.meta.url).pathname;
    await mkdir(dir, { recursive: true });
    // Começa com a lista vazia (o arquivo pode existir de um run anterior).
    await writeFile(`${dir}bans.json`, JSON.stringify({ users: [], ips: [] }));
    resetBansCache();
    // Sem bans: lista vazia e serviços liberados.
    const empty = await (await fetch(`${base}/api/bans`)).json();
    assert.deepEqual(empty.users, []);
    assert.equal(empty.ips, 0);

    // Com um usuário e um IP banidos: a API lista o usuário (sem expor o IP)
    // e nega os serviços para os dois.
    await writeFile(`${dir}bans.json`, JSON.stringify({
        users: [{ id: "123456789012345678", reason: "spam", date: "2026-12-07", bannedBy: "PandaAutoMod" }],
        ips: [{ ip: "203.0.113.99", reason: "abuso", date: "2026-12-07", bannedBy: "PandaAutoMod" }]
    }));
    resetBansCache();
    const listed = await (await fetch(`${base}/api/bans`)).json();
    assert.equal(listed.users.length, 1);
    assert.equal(listed.users[0].id, "123456789012345678");
    assert.equal(listed.users[0].reason, "spam");
    assert.equal(listed.ips, 1); // só a contagem: IPs não são expostos
    assert.doesNotMatch(JSON.stringify(listed), /203\.0\.113\.99/);

    const bannedProfile = await fetch(`${base}/api/client/profiles/123456789012345678/badges`);
    assert.equal(bannedProfile.status, 403);
    assert.match((await bannedProfile.json()).error, /banido/);

    const bannedIp = await fetch(`${base}/api/client/install`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Forwarded-For": "203.0.113.99" },
        body: JSON.stringify({ platform: "windows", version: "0.1.0" })
    });
    assert.equal(bannedIp.status, 403);

    // Quem não está banido continua com os serviços normais.
    const okProfile = await fetch(`${base}/api/client/profiles/999999999999999999/badges`);
    assert.equal(okProfile.status, 200);
    const okInstall = await fetch(`${base}/api/client/install`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Forwarded-For": "198.51.100.7" },
        body: JSON.stringify({ platform: "windows", version: "0.1.0" })
    });
    assert.equal(okInstall.status, 200);
});

test("rotas do site servem a página (SPA)", async () => {
    for (const path of ["/downloads", "/plugins", "/sobre", "/staff"]) {
        const res = await fetch(`${base}${path}`);
        assert.equal(res.status, 200);
        assert.match(await res.text(), /Pandacord/);
    }
    assert.equal((await fetch(`${base}/rota-que-nao-existe`)).status, 404);
});

test("rotas SPA com barra final servem a página", async () => {
    for (const path of ["/downloads/", "/plugins/", "/sobre/", "/staff/"]) {
        const res = await fetch(`${base}${path}`);
        assert.equal(res.status, 200, path);
        assert.match(await res.text(), /Pandacord/);
    }
    const staff = await (await fetch(`${base}/staff`)).text();
    assert.match(staff, /Painel staff/);
});

test("GET /api/diagnostics devolve o estado real do servidor", async () => {
    const data = await (await fetch(`${base}/api/diagnostics`)).json();
    assert.equal(data.version, "0.1.1");
    assert.equal(data.repository, "anjofatiado/Pandacord");
    assert.equal(typeof data.uptimeSeconds, "number");
    assert.ok(data.uptimeSeconds >= 0);
    assert.equal(typeof data.github.reachable, "boolean");
    assert.equal(typeof data.github.status, "number");
    assert.ok(data.plugins.count >= 16);
    assert.equal(data.plugins.error, null);
    assert.equal(typeof data.bans.users, "number");
    assert.equal(typeof data.bans.ips, "number");
    assert.equal(data.staffAuthEnabled, false);
});

test("staff bans: CRUD sem STAFF_TOKEN (modo aberto)", async () => {
    const { writeFile, mkdir } = await import("node:fs/promises");
    const { resetBansCache } = await import("../dist-server/server.js");
    const dir = new URL("./tmp-data/", import.meta.url).pathname;
    await mkdir(dir, { recursive: true });
    await writeFile(`${dir}bans.json`, JSON.stringify({ users: [], ips: [] }));
    resetBansCache();
    delete process.env.STAFF_TOKEN;

    const empty = await (await fetch(`${base}/api/staff/bans`)).json();
    assert.equal(empty.authEnabled, false);
    assert.deepEqual(empty.users, []);
    assert.deepEqual(empty.ips, []);

    const post = (body, headers = {}) => fetch(`${base}/api/staff/bans`, {
        method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body)
    });
    assert.equal((await post({ type: "user", id: "abc", reason: "x" })).status, 400);
    assert.equal((await post({ type: "user", id: "333333333333333333", reason: "" })).status, 400);
    const created = await post({ type: "user", id: "333333333333333333", reason: "spam", bannedBy: "teste" });
    assert.equal(created.status, 201);
    assert.equal((await created.json()).id, "333333333333333333");
    assert.equal((await post({ type: "user", id: "333333333333333333", reason: "spam" })).status, 409);
    const createdIp = await post({ type: "ip", id: "203.0.113.100", reason: "abuso" });
    assert.equal(createdIp.status, 201);
    assert.equal((await post({ type: "ip", id: "999.999.999.999", reason: "x" })).status, 400);

    const listed = await (await fetch(`${base}/api/staff/bans`)).json();
    assert.equal(listed.users.length, 1);
    assert.equal(listed.users[0].reason, "spam");
    assert.equal(listed.ips.length, 1);
    assert.equal(listed.ips[0].ip, "203.0.113.100");
    // O ban passou a valer de verdade: o usuário perde os serviços.
    assert.equal((await fetch(`${base}/api/client/profiles/333333333333333333/badges`)).status, 403);

    assert.equal((await fetch(`${base}/api/staff/bans/user/333333333333333333`, { method: "DELETE" })).status, 200);
    assert.equal((await fetch(`${base}/api/staff/bans/user/333333333333333333`, { method: "DELETE" })).status, 404);
    assert.equal((await fetch(`${base}/api/staff/bans/ip/203.0.113.100`, { method: "DELETE" })).status, 200);
    const cleared = await (await fetch(`${base}/api/staff/bans`)).json();
    assert.deepEqual(cleared.users, []);
    assert.deepEqual(cleared.ips, []);
    // E os serviços voltam.
    assert.equal((await fetch(`${base}/api/client/profiles/333333333333333333/badges`)).status, 200);
});

test("staff: com STAFF_TOKEN, sem token dá 401 e com token funciona", async () => {
    const { writeFile, mkdir } = await import("node:fs/promises");
    const { resetBansCache } = await import("../dist-server/server.js");
    const dir = new URL("./tmp-data/", import.meta.url).pathname;
    await mkdir(dir, { recursive: true });
    await writeFile(`${dir}bans.json`, JSON.stringify({ users: [], ips: [] }));
    resetBansCache();
    process.env.STAFF_TOKEN = "token-de-teste";
    try {
        assert.equal((await fetch(`${base}/api/staff/bans`)).status, 401);
        assert.equal((await fetch(`${base}/api/staff/bans`, { headers: { Authorization: "Bearer errado" } })).status, 401);
        const ok = await fetch(`${base}/api/staff/bans`, { headers: { "X-Staff-Token": "token-de-teste" } });
        assert.equal(ok.status, 200);
        assert.equal((await ok.json()).authEnabled, true);
        const created = await fetch(`${base}/api/staff/bans`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: "Bearer token-de-teste" },
            body: JSON.stringify({ type: "user", id: "111111111111111111", reason: "teste" })
        });
        assert.equal(created.status, 201);
        assert.equal((await fetch(`${base}/api/staff/bans/user/111111111111111111`, { method: "DELETE" })).status, 401);
        assert.equal((await fetch(`${base}/api/staff/bans/user/111111111111111111`, {
            method: "DELETE", headers: { Authorization: "Bearer token-de-teste" }
        })).status, 200);
    } finally {
        delete process.env.STAFF_TOKEN;
    }
});

test("staff badges: salvar e servir badges, com validação", async () => {
    const { writeFile, mkdir } = await import("node:fs/promises");
    const { resetProfilesCache } = await import("../dist-server/server.js");
    const dir = new URL("./tmp-data/", import.meta.url).pathname;
    await mkdir(dir, { recursive: true });
    await writeFile(`${dir}profiles.json`, JSON.stringify({ profiles: {} }));
    resetProfilesCache();
    delete process.env.STAFF_TOKEN;

    const userId = "222222222222222222";
    const icon = "data:image/webp;base64,AAAA";
    const put = (badges, headers = {}) => fetch(`${base}/api/staff/profiles/${userId}/badges`, {
        method: "PUT", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify({ badges })
    });
    // Ícone fora do formato que o cliente aceita é recusado.
    assert.equal((await put([{ id: "x", name: "X", description: "x", icon: "https://example.test/x.png" }])).status, 400);
    // Id duplicado é recusado.
    assert.equal((await put([
        { id: "dup", name: "A", description: "a", icon },
        { id: "dup", name: "B", description: "b", icon }
    ])).status, 400);
    assert.equal((await fetch(`${base}/api/staff/profiles/${userId}/badges`)).status, 404);

    const saved = await put([{ id: "fundador", name: "Fundador", description: "Criou o Pandacord", icon }]);
    assert.equal(saved.status, 200);
    const savedData = await saved.json();
    assert.equal(savedData.revision, 1);
    assert.equal(savedData.badges[0].name, "Fundador");

    // O endpoint do cliente passa a servir as badges salvas.
    const client = await (await fetch(`${base}/api/client/profiles/${userId}/badges`)).json();
    assert.deepEqual(client, { profileId: userId, badges: [{ id: "fundador", name: "Fundador", description: "Criou o Pandacord", icon }], layout: null, revision: 1 });

    const list = await (await fetch(`${base}/api/staff/profiles`)).json();
    assert.equal(list.profiles.length, 1);
    assert.equal(list.profiles[0].profileId, userId);
    assert.equal(list.profiles[0].badges, 1);

    // Segunda gravação incrementa a revisão.
    assert.equal((await put([
        { id: "fundador", name: "Fundador", description: "Criou o Pandacord", icon },
        { id: "staff", name: "Staff", description: "Equipe", icon }
    ])).status, 200);
    assert.equal((await (await fetch(`${base}/api/client/profiles/${userId}/badges`)).json()).revision, 2);

    assert.equal((await fetch(`${base}/api/staff/profiles/${userId}/badges`, { method: "DELETE" })).status, 200);
    assert.equal((await fetch(`${base}/api/staff/profiles/${userId}/badges`, { method: "DELETE" })).status, 404);
    assert.deepEqual((await (await fetch(`${base}/api/client/profiles/${userId}/badges`)).json()).badges, []);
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
