/* Pandacord — PandaBadges para mobile (Kettu). GPL-3.0-or-later.
 *
 * Porte do plugin pandaBadges do Pandacord de desktop para a API do Kettu.
 * Busca as insígnias do perfil na API do Pandacord
 * (GET {apiUrl}/api/client/profiles/:id/badges) e as exibe no perfil,
 * seguindo o mesmo padrão do plugin core "bunny.badges".
 *
 * A URL base da API é configurável nas configurações do plugin. Sem ela
 * (padrão vazio), o plugin não faz nada: a API do Pandacord ainda não tem
 * um endereço público fixo.
 */
import { after } from "@lib/api/patcher";
import { onJsxCreate } from "@lib/api/react/jsx";
import { findByNameLazy } from "@metro";
import { FluxDispatcher } from "@metro/common";
import { Stack, TextInput } from "@metro/common/components";
import { createMMKVBackend, createStorage, wrapSync } from "@core/vendetta/storage";
import { useState } from "react";
import { Text } from "react-native";
import { defineCorePlugin } from "..";

interface RemoteBadge {
    id: string;
    name: string;
    description: string;
    icon: string;
}

interface ProfilePayload {
    profileId: string;
    badges: RemoteBadge[];
    layout?: unknown;
    revision?: number;
}

interface Badge {
    label: string;
    source: { uri: string };
}

const store = wrapSync(createStorage<{ apiUrl: string }>(createMMKVBackend("PANDACORD_BADGES", { apiUrl: "" })));

const useBadgesModule = findByNameLazy("useBadges", false);

const badgesCache = new Map<string, Badge[]>();
const badgeProps = new Map<string, Record<string, any>>();
const pendingRequests = new Set<string>();

export default defineCorePlugin({
    manifest: {
        id: "pandacord.badges",
        version: "0.1.1",
        type: "plugin",
        spec: 3,
        main: "",
        display: {
            name: "PandaBadges",
            description: "Mostra as insígnias do Pandacord no perfil (API do Pandacord)",
            authors: [{ name: "Haru" }, { name: "anjofatiado" }],
        },
    },

    SettingsComponent() {
        const [apiUrl, setApiUrl] = useState(store.apiUrl);
        return (
            <Stack spacing={8} style={{ padding: 12 }}>
                <Text>URL base da API do Pandacord (ex.: https://pandacord.exemplo.com). Sem ela, nenhuma insígnia é carregada.</Text>
                <TextInput
                    placeholder="https://..."
                    size="md"
                    defaultValue={apiUrl}
                    onChange={(v: string) => {
                        setApiUrl(v);
                        store.apiUrl = v.trim().replace(/\/+$/, "");
                    }}
                />
            </Stack>
        );
    },

    start() {
        onJsxCreate("ProfileBadge", (component, ret) => {
            if (ret.props.id?.startsWith("pandacord-")) {
                const cachedProps = badgeProps.get(ret.props.id);
                if (cachedProps) {
                    ret.props.source = cachedProps.source;
                    ret.props.label = cachedProps.label;
                    ret.props.id = cachedProps.id;
                }
            }
        });

        onJsxCreate("RenderedBadge", (component, ret) => {
            if (ret.props.id?.startsWith("pandacord-")) {
                const cachedProps = badgeProps.get(ret.props.id);
                if (cachedProps) {
                    Object.assign(ret.props, cachedProps);
                }
            }
        });

        const fetchBadges = async (userId: string) => {
            if (pendingRequests.has(userId) || !store.apiUrl) return;
            pendingRequests.add(userId);

            try {
                const res = await fetch(`${store.apiUrl}/api/client/profiles/${userId}/badges`);
                if (!res.ok) return;
                const payload = (await res.json()) as ProfilePayload;
                if (payload.profileId !== userId || !Array.isArray(payload.badges)) return;

                const badges: Badge[] = payload.badges
                    .slice(0, 128)
                    .filter(
                        (b) =>
                            b &&
                            typeof b.id === "string" &&
                            typeof b.name === "string" &&
                            typeof b.icon === "string" &&
                            /^data:image\/webp;base64,[A-Za-z0-9+/=]+$/.test(b.icon),
                    )
                    .map((b) => ({ label: b.description || b.name, source: { uri: b.icon } }));

                badgesCache.set(userId, badges);
                badges.forEach((badge, i) => {
                    const badgeId = `pandacord-${userId}-${i}`;
                    badgeProps.set(badgeId, { id: badgeId, source: badge.source, label: badge.label, userId });
                });

                FluxDispatcher.dispatch({ type: "USER_UPDATE", user: { id: userId } });
            } catch {
                // Sem rede ou API fora do ar: mantém o cache (vazio) e tenta de novo
                // na próxima vez que o perfil for aberto.
            } finally {
                pendingRequests.delete(userId);
            }
        };

        after("default", useBadgesModule, ([user], result) => {
            if (!user) return;

            const userId = user.userId;
            const cached = badgesCache.get(userId);

            if (!cached) {
                if (!pendingRequests.has(userId)) {
                    fetchBadges(userId);
                }
                return;
            }

            cached.forEach((badge, i) => {
                const badgeId = `pandacord-${userId}-${i}`;
                result.unshift({
                    id: badgeId,
                    description: badge.label,
                    icon: " _",
                });
            });
        });
    },
});
