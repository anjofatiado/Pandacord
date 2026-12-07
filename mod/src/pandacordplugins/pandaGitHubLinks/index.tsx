/*
 * Pandacord, a Discord client mod
 * Copyright (c) 2026 Pandacord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { definePluginSettings } from "@api/Settings";
import definePlugin, { OptionType } from "@utils/types";
import { React, useEffect, useMemo, useState } from "@webpack/common";

const GITHUB_RE = /https?:\/\/(?:www\.)?github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)(?:[/?#]|$)/g;

// Caminhos do github.com que não são repositórios (ex.: github.com/settings).
const NON_REPO_OWNERS = new Set([
    "settings", "notifications", "marketplace", "explore", "topics",
    "collections", "orgs", "sponsors", "features", "about", "pricing",
    "login", "signup", "sessions", "dashboard", "issues", "pulls",
    "codespaces", "account", "new", "search", "trending", "showcases"
]);

const MAX_REPOS_PER_MESSAGE = 3;

interface RepoMeta {
    fullName: string;
    description: string | null;
    stars: number;
    url: string;
}

// Cache em memória: evita buscar o mesmo repositório várias vezes.
// null significa que a busca falhou ou o repositório não existe.
const metaCache = new Map<string, RepoMeta | null>();

export const settings = definePluginSettings({
    fetchDetails: {
        type: OptionType.BOOLEAN,
        name: "Buscar detalhes do repositório",
        description: "Busca a descrição e as estrelas nos dados públicos do GitHub (sem token). Desligado, mostra só o nome do repositório.",
        default: true,
    },
});

function extractRepos(content: string): string[] {
    const found = new Set<string>();
    for (const match of content.matchAll(GITHUB_RE)) {
        const owner = match[1];
        let repo = match[2];
        if (NON_REPO_OWNERS.has(owner.toLowerCase())) continue;
        if (repo.toLowerCase().endsWith(".git")) repo = repo.slice(0, -4);
        if (!repo) continue;
        found.add(`${owner}/${repo}`);
        if (found.size >= MAX_REPOS_PER_MESSAGE) break;
    }
    return [...found];
}

async function fetchRepoMeta(fullName: string): Promise<RepoMeta | null> {
    if (metaCache.has(fullName)) return metaCache.get(fullName) ?? null;
    try {
        const response = await fetch(`https://api.github.com/repos/${fullName}`, {
            headers: { Accept: "application/vnd.github+json" },
            signal: AbortSignal.timeout(8000)
        });
        if (!response.ok) {
            metaCache.set(fullName, null);
            return null;
        }
        const data = (await response.json()) as {
            full_name?: string;
            description?: string | null;
            stargazers_count?: number;
            html_url?: string;
        };
        const meta: RepoMeta = {
            fullName: data.full_name ?? fullName,
            description: data.description ?? null,
            stars: data.stargazers_count ?? 0,
            url: data.html_url ?? `https://github.com/${fullName}`
        };
        metaCache.set(fullName, meta);
        return meta;
    } catch {
        metaCache.set(fullName, null);
        return null;
    }
}

function ExternalLinkIcon() {
    return (
        <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
            <path fill="currentColor" d="M14 3h7v7h-2V6.41l-9.29 9.3-1.42-1.42L17.59 5H14V3zM5 5h6v2H7v10h10v-4h2v6H5V5z" />
        </svg>
    );
}

function GitHubLinksAccessory({ message }: { message?: { content?: string } }) {
    const content = typeof message?.content === "string" ? message.content : "";
    const repos = useMemo(() => extractRepos(content), [content]);
    const [metas, setMetas] = useState<Record<string, RepoMeta | null>>({});

    useEffect(() => {
        if (!settings.store.fetchDetails || !repos.length) return;
        let alive = true;
        const missing = repos.filter(repo => !metaCache.has(repo));
        if (!missing.length) return;
        Promise.all(missing.map(fetchRepoMeta)).then(() => {
            if (alive) setMetas({ ...Object.fromEntries(metaCache) });
        });
        return () => { alive = false; };
    }, [repos.join("|")]);

    if (!repos.length) return null;

    return (
        <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 6 }}>
            {repos.map(repo => {
                const meta = settings.store.fetchDetails
                    ? (metas[repo] ?? metaCache.get(repo) ?? undefined)
                    : undefined;
                return (
                    <a
                        key={repo}
                        href={`https://github.com/${repo}`}
                        style={{ display: "flex", alignItems: "center", gap: 6, textDecoration: "none", color: "var(--text-link)", fontSize: 14 }}
                    >
                        <ExternalLinkIcon />
                        <span style={{ fontWeight: 600 }}>{repo}</span>
                        {meta && (
                            <span style={{ color: "var(--text-muted)", fontWeight: 400 }}>
                                {meta.stars > 0 ? `★ ${meta.stars}` : ""}
                                {meta.description ? ` · ${meta.description}` : ""}
                            </span>
                        )}
                    </a>
                );
            })}
        </div>
    );
}

export default definePlugin({
    name: "PandaGitHubLinks",
    description: "Mensagens com links do GitHub ganham um cartão com o nome do repositório, as estrelas e a descrição, buscados nos dados públicos do GitHub.",
    authors: [{ name: "Haru", id: 1227436212982251533n }],
    settings,

    renderMessageAccessory: props =>
        !props.isMessageSnapshot
            ? <GitHubLinksAccessory message={props.message} />
            : null,
});
