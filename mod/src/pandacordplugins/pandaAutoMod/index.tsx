/*
 * Pandacord, a Discord client mod
 * Copyright (c) 2026 Pandacord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// ─── PandaAutoMod ────────────────────────────────────────────────────────────
// Moderação automática do Pandacord, no lado do cliente.
//
// O que ele faz: filtra palavras e frases em PT-BR, convites do Discord,
// links suspeitos, CAPS excessivo, flood e spam — e age conforme as
// configurações: apagar a mensagem, avisar o usuário, banir do APLICATIVO
// Pandacord (nunca do servidor do Discord) e bloquear temporariamente o
// vídeo/transmissão do usuário sinalizado (só para quem roda o mod).
//
// O que ele NÃO faz (e nenhum mod de cliente faz):
// - Banir alguém de um servidor do Discord (isso é coisa de moderador do
//   servidor, com a permissão dele — o mod não tem esse poder).
// - Ban por IP no Discord (o IP não é exposto para clientes; o bloqueio por
//   IP vive no servidor da API do Pandacord).
// - Desligar a câmera ou a tela de outra pessoa no servidor (só dá para
//   esconder/mutar localmente, para quem roda o mod).
// Detalhes no README do plugin.
//
// Segurança: tudo aqui é defensivo — qualquer falha (sem permissão, sem
// rede, API fora do ar) vira log, nunca quebra o cliente.

import { DataStore } from "@api/index";
import { plugins as PluginsRegistry, stopPlugin } from "@api/PluginManager";
import { definePluginSettings, Settings } from "@api/Settings";
import { Button } from "@components/Button";
import { Paragraph } from "@components/Paragraph";
import { Toasts } from "@shared/nightcordCompat";
import definePlugin, { OptionType, type Plugin } from "@utils/types";
import type { RenderModalProps } from "@vencord/discord-types";
import { FluxDispatcher, MediaEngineStore, Modal, openModal, PermissionsBits, PermissionStore, React, RestAPI, UserStore } from "@webpack/common";

import { addAppBan, AppBanRecord, getAppBan, isAppBanned, listLocalBans, listSharedBans, loadLocalBans, PANDACORD_PLUGIN_NAMES, refreshSharedBans, removeAppBan } from "./appBan";
import { analyzeContent, AnalyzeOptions, Detection, FloodTracker, worstDetection } from "./detector";
import { StreamBlockList } from "./streamBlock";

const LOG_KEY = "pandaautomod-log-v1";
const MAX_LOG_ENTRIES = 200;
const WARN_COOLDOWN_MS = 5 * 60 * 1000;
const SELF_BAN_SWEEP_MS = 60_000;
const SHARED_BANS_REFRESH_MS = 10 * 60 * 1000;

// ─── Log de moderação (só local) ─────────────────────────────────────────────

export interface ModLogEntry {
    id: string;
    at: number;
    userId: string;
    userName: string;
    channelId: string;
    guildId: string;
    content: string;
    category: string;
    severity: number;
    matched: string;
    reason: string;
    action: string;
}

const logEntries: ModLogEntry[] = [];
const logListeners = new Set<() => void>();
function notifyLogListeners() { logListeners.forEach(fn => fn()); }

async function persistLog() {
    try {
        await DataStore.set(LOG_KEY, logEntries.slice(0, MAX_LOG_ENTRIES));
    } catch { /* log em memória continua valendo */ }
}

function addLogEntry(entry: Omit<ModLogEntry, "id" | "at">) {
    logEntries.unshift({ ...entry, id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, at: Date.now() });
    if (logEntries.length > MAX_LOG_ENTRIES) logEntries.length = MAX_LOG_ENTRIES;
    notifyLogListeners();
    void persistLog();
}

async function loadLog() {
    try {
        const saved = (await DataStore.get(LOG_KEY)) as ModLogEntry[] | null | undefined;
        if (Array.isArray(saved)) logEntries.push(...saved.slice(0, MAX_LOG_ENTRIES));
    } catch { /* começa vazio */ }
}

// ─── Configurações ───────────────────────────────────────────────────────────

export const settings = definePluginSettings({
    enabled: {
        type: OptionType.BOOLEAN,
        name: "Ativar o PandaAutoMod",
        description: "Liga ou desliga toda a moderação automática.",
        default: true,
    },
    observeMode: {
        type: OptionType.BOOLEAN,
        name: "Só observar (modo de teste)",
        description: "Quando ligado, o automod só registra no log — não apaga, não avisa, não bane e não bloqueia nada. Use para testar as regras sem risco antes de ligar as ações.",
        default: true,
    },
    wordFilter: {
        type: OptionType.BOOLEAN,
        name: "Filtro de palavras",
        description: "Sinaliza palavrões, ofensas e termos de ódio em PT-BR (por palavra inteira).",
        default: true,
    },
    inviteFilter: {
        type: OptionType.BOOLEAN,
        name: "Filtro de convites",
        description: "Sinaliza links de convite do Discord (discord.gg, discord.com/invite).",
        default: true,
    },
    linkFilter: {
        type: OptionType.BOOLEAN,
        name: "Filtro de links suspeitos",
        description: "Sinaliza links encurtados suspeitos (bit.ly, tinyurl e outros).",
        default: true,
    },
    antiFlood: {
        type: OptionType.BOOLEAN,
        name: "Anti-flood / anti-spam",
        description: "Sinaliza muitas mensagens em pouco tempo e mensagens repetidas do mesmo usuário.",
        default: true,
    },
    capsFilter: {
        type: OptionType.BOOLEAN,
        name: "Filtro de CAPS",
        description: "Sinaliza mensagens quase todas em maiúsculas (risadas como kkkk não contam).",
        default: true,
    },
    capsThreshold: {
        type: OptionType.SLIDER,
        name: "Limite de CAPS (%)",
        description: "Porcentagem mínima de letras maiúsculas para considerar CAPS excessivo.",
        markers: [50, 60, 70, 80, 90],
        default: 70,
        stickToMarkers: false,
    },
    floodMessages: {
        type: OptionType.SLIDER,
        name: "Flood: mensagens na janela",
        description: "Quantas mensagens na janela abaixo disparam o flood.",
        markers: [3, 4, 5, 6, 8, 10],
        default: 5,
        stickToMarkers: false,
    },
    floodWindowSec: {
        type: OptionType.SLIDER,
        name: "Flood: janela (segundos)",
        description: "Janela de tempo do anti-flood.",
        markers: [5, 10, 15, 20, 30],
        default: 10,
        stickToMarkers: false,
    },
    deleteMessage: {
        type: OptionType.BOOLEAN,
        name: "Apagar a mensagem",
        description: "Apaga mensagens sinalizadas quando você tiver permissão de gerenciar mensagens naquele canal. Sem permissão, só registra no log.",
        default: true,
    },
    warnUser: {
        type: OptionType.BOOLEAN,
        name: "Avisar o usuário no canal",
        description: "Posta um aviso curto no canal quando agir (no máximo 1 aviso por usuário a cada 5 minutos, para não virar spam).",
        default: false,
    },
    banApp: {
        type: OptionType.BOOLEAN,
        name: "Banir do aplicativo em infrações graves",
        description: "Em infrações de severidade 3, bane o usuário do APLICATIVO Pandacord (perde badges e serviços do Pandacord). NÃO é ban do servidor do Discord — isso o mod não faz.",
        default: false,
    },
    streamBlockEnabled: {
        type: OptionType.BOOLEAN,
        name: "Bloquear vídeo e transmissão (só para mim)",
        description: "Em infrações de severidade 2 ou mais, esconde o vídeo/câmera e muta o áudio daquele usuário SÓ PARA VOCÊ, por um tempo. Não desliga a câmera nem a tela dele no servidor — isso nenhum mod consegue.",
        default: true,
    },
    streamBlockMinutes: {
        type: OptionType.SLIDER,
        name: "Bloqueio de vídeo: duração (minutos)",
        description: "Por quanto tempo o vídeo e a transmissão do usuário sinalizado ficam bloqueados para você. Libera sozinho depois.",
        markers: [1, 5, 10, 15, 30, 60],
        default: 10,
        stickToMarkers: false,
    },
    allowedDomains: {
        type: OptionType.STRING,
        name: "Domínios permitidos",
        description: "Domínios que o filtro de links nunca sinaliza, separados por vírgula.",
        default: "github.com,raw.githubusercontent.com,youtube.com,youtu.be",
    },
    trustedUserIds: {
        type: OptionType.STRING,
        name: "IDs confiáveis",
        description: "IDs de usuários que o automod nunca modera, separados por vírgula (ex.: moderadores do servidor).",
        default: "",
    },
    apiUrl: {
        type: OptionType.STRING,
        name: "URL da API do Pandacord",
        description: "Opcional. URL do site/API do Pandacord (ex.: https://seu-site) para sincronizar a lista COMPARTILHADA de banidos. Vazio = só a lista local vale.",
        default: "",
    },
    notifySelf: {
        type: OptionType.BOOLEAN,
        name: "Me avisar quando agir",
        description: "Mostra um aviso para você quando o automod apagar, banir ou bloquear alguém.",
        default: true,
    },
    logPanel: {
        type: OptionType.COMPONENT,
        component: () => <ModLogPanel />,
    },
    bansPanel: {
        type: OptionType.COMPONENT,
        component: () => <BansPanel />,
    },
});

// ─── Painel do log (nas configurações) ───────────────────────────────────────

function ModLogPanel() {
    const [, tick] = React.useState(0);
    React.useEffect(() => {
        const fn = () => tick(n => n + 1);
        logListeners.add(fn);
        return () => { logListeners.delete(fn); };
    }, []);

    const shown = logEntries.slice(0, 30);
    const counts = new Map<string, number>();
    for (const e of logEntries) counts.set(e.category, (counts.get(e.category) ?? 0) + 1);

    return (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <Paragraph>
                Log de moderação — fica só no seu computador. {logEntries.length} registro(s)
                {counts.size > 0 && ` (${[...counts.entries()].map(([c, n]) => `${c}: ${n}`).join(", ")})`}.
            </Paragraph>
            {shown.length === 0 && <Paragraph>Nenhuma ação registrada ainda. Com o modo "Só observar" ligado, as detecções aparecem aqui sem agir.</Paragraph>}
            {shown.map(e => (
                <Paragraph key={e.id}>
                    {new Date(e.at).toLocaleString("pt-BR")} · {e.userName} · {e.category} (sev. {e.severity}) · {e.action} — {e.reason}
                </Paragraph>
            ))}
            {logEntries.length > 0 && (
                <Button
                    type="button"
                    variant="secondary"
                    onClick={() => { logEntries.length = 0; notifyLogListeners(); void persistLog(); }}
                >
                    Limpar log
                </Button>
            )}
        </div>
    );
}

// ─── Painel de banimentos do aplicativo (nas configurações) ──────────────────

function BansPanel() {
    const [, tick] = React.useState(0);
    const [newId, setNewId] = React.useState("");
    const [newReason, setNewReason] = React.useState("");
    const local = listLocalBans();
    const shared = listSharedBans();

    const refresh = () => tick(n => n + 1);

    return (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <Paragraph>
                Banimentos do APLICATIVO Pandacord. Quem está aqui perde as badges e os serviços do Pandacord — não é ban do servidor do Discord.
                A lista compartilhada vem do arquivo web/data/bans.json (só os responsáveis pelo projeto editam).
            </Paragraph>
            <div style={{ display: "flex", gap: 8 }}>
                <input
                    value={newId}
                    onChange={e => setNewId((e.target as HTMLInputElement).value)}
                    placeholder="ID do usuário"
                    style={{ flex: 1 }}
                />
                <input
                    value={newReason}
                    onChange={e => setNewReason((e.target as HTMLInputElement).value)}
                    placeholder="Motivo (opcional)"
                    style={{ flex: 2 }}
                />
                <Button
                    type="button"
                    onClick={async () => {
                        const id = newId.trim();
                        if (!/^\d{17,20}$/.test(id)) return;
                        await addAppBan(id, newReason.trim(), "manual");
                        setNewId("");
                        setNewReason("");
                        refresh();
                    }}
                >
                    Banir
                </Button>
            </div>
            {local.length === 0 && <Paragraph>Nenhum banimento local.</Paragraph>}
            {local.map(b => (
                <Paragraph key={b.id}>
                    {b.id} — {b.reason} ({new Date(b.date).toLocaleDateString("pt-BR")})
                    {" "}
                    <Button type="button" variant="secondary" onClick={async () => { await removeAppBan(b.id); refresh(); }}>Desbanir</Button>
                </Paragraph>
            ))}
            {shared.length > 0 && (
                <Paragraph>
                    Lista compartilhada ({shared.length}): {shared.map(b => `${b.id} (${b.reason})`).join(", ")}
                </Paragraph>
            )}
        </div>
    );
}

// ─── Tela de suspensão (quando QUEM RODA o mod está banido) ──────────────────

function BanModal({ ban, onClose, ...props }: RenderModalProps & { ban: AppBanRecord; }) {
    const date = ban.date ? new Date(ban.date).toLocaleDateString("pt-BR") : null;
    return (
        <Modal {...props} onClose={onClose} title="Conta suspensa no Pandacord" size="md">
            <Paragraph>
                Sua conta foi suspensa do Pandacord por infração.
            </Paragraph>
            <Paragraph>
                Motivo: {ban.reason || "Suspensão por infração às regras do Pandacord."}
                {date ? ` (desde ${date})` : ""}
            </Paragraph>
            <Paragraph>
                Enquanto durar a suspensão, os recursos do Pandacord ficam bloqueados para você: plugins próprios, badges e a API do Pandacord.
                Fechar este aviso não libera o uso do mod — a suspensão só termina quando o banimento for removido.
                O Discord em si continua funcionando normalmente, sem o Pandacord.
            </Paragraph>
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
                <Button type="button" onClick={onClose}>Entendi</Button>
            </div>
        </Modal>
    );
}

function showBanModal(ban: AppBanRecord) {
    // Mostra no máximo uma vez por banimento nesta sessão: o aviso é para
    // informar, não para travar o Discord (que continua funcionando sem o mod).
    const key = `${ban.id}:${ban.date}`;
    if (banModalShownFor === key) return;
    banModalShownFor = key;
    try {
        openModal(props => <BanModal {...props} ban={ban} />);
    } catch { /* o aviso é secundário: a suspensão continua valendo mesmo sem ele */ }
}

// ─── Estado interno ──────────────────────────────────────────────────────────

const floodTracker = new FloodTracker();
const streamBlocks = new StreamBlockList();
const streamTimers = new Map<string, ReturnType<typeof setTimeout>>();
const warnCooldowns = new Map<string, number>();

let selfBan: AppBanRecord | null = null;
let selfBanSweep: ReturnType<typeof setInterval> | null = null;
let sharedBansTimer: ReturnType<typeof setInterval> | null = null;
let banModalShownFor: string | null = null;

function parseList(value: string): string[] {
    return value.split(",").map(s => s.trim()).filter(Boolean);
}

function analyzeOpts(): AnalyzeOptions {
    return {
        wordFilter: settings.store.wordFilter,
        inviteFilter: settings.store.inviteFilter,
        linkFilter: settings.store.linkFilter,
        capsFilter: settings.store.capsFilter,
        capsThreshold: settings.store.capsThreshold,
        allowedDomains: parseList(settings.store.allowedDomains),
    };
}

function canManageMessages(channelId: string, guildId: string): boolean {
    try {
        return PermissionStore.can(PermissionsBits.MANAGE_MESSAGES, { id: channelId }, guildId);
    } catch { return false; }
}

function canSendMessages(channelId: string, guildId: string): boolean {
    try {
        return PermissionStore.can(PermissionsBits.SEND_MESSAGES, { id: channelId }, guildId);
    } catch { return false; }
}

function toastSelf(message: string, failure = false) {
    if (!settings.store.notifySelf) return;
    try {
        Toasts.show({ message, type: failure ? Toasts.Type.FAILURE : Toasts.Type.SUCCESS, id: Toasts.genId() });
    } catch { /* aviso é secundário */ }
}

// ─── Bloqueio temporário de vídeo/transmissão (só local) ─────────────────────

// Os setters (desligar vídeo/mutar) vivem na conexão de voz ativa, não na
// store — a store só tem os getters (isLocalVideoDisabled / isLocalMute).
// Sem conexão de voz não há stream para bloquear: o bloqueio fica registrado
// e vale quando você estiver em call.
function getVoiceConnection() {
    try {
        const engine = MediaEngineStore.getMediaEngine?.();
        if (!engine?.connections) return null;
        for (const conn of engine.connections) return conn;
        return null;
    } catch {
        return null;
    }
}

function applyStreamBlock(userId: string, reason: string) {
    try {
        const videoWasDisabled = typeof MediaEngineStore.isLocalVideoDisabled === "function"
            ? !!MediaEngineStore.isLocalVideoDisabled(userId)
            : false;
        const audioWasMuted = typeof MediaEngineStore.isLocalMute === "function"
            ? !!MediaEngineStore.isLocalMute(userId)
            : false;

        const durationMs = Math.max(1, settings.store.streamBlockMinutes) * 60_000;
        streamBlocks.block(userId, reason, durationMs, Date.now(), { videoWasDisabled, audioWasMuted });

        // Esconde o vídeo/câmera e muta o áudio SÓ PARA QUEM RODA O MOD.
        // Não desliga nada do lado da pessoa — isso nenhum mod consegue.
        const conn = getVoiceConnection();
        conn?.setLocalVideoDisabled(userId, true);
        conn?.setLocalMute(userId, true);

        const existing = streamTimers.get(userId);
        if (existing) clearTimeout(existing);
        streamTimers.set(userId, setTimeout(() => releaseStreamBlock(userId), durationMs));
    } catch { /* bloqueio é secundário: o log já registrou a detecção */ }
}

function releaseStreamBlock(userId: string) {
    const entry = streamBlocks.release(userId);
    const timer = streamTimers.get(userId);
    if (timer) {
        clearTimeout(timer);
        streamTimers.delete(userId);
    }
    if (!entry) return;
    try {
        // Só restaura o que fomos nós que mudamos — se já estava desligado/
        // mutado antes, deixa como estava.
        const conn = getVoiceConnection();
        if (!entry.videoWasDisabled) conn?.setLocalVideoDisabled(userId, false);
        if (!entry.audioWasMuted) conn?.setLocalMute(userId, false);
    } catch { /* nada a fazer */ }
}

// ─── Ações quando algo é detectado ───────────────────────────────────────────

interface AnyMessage {
    id: string;
    content: string;
    channel_id: string;
    guild_id?: string;
    author: { id: string; username?: string; global_name?: string; bot?: boolean; };
}

async function handleDetections(message: AnyMessage, detections: Detection[]) {
    const worst = worstDetection(detections);
    if (!worst) return;

    const userName = message.author.global_name ?? message.author.username ?? message.author.id;
    const actions: string[] = [];
    const observe = settings.store.observeMode;

    if (!observe) {
        // 1) Apagar a mensagem (só com permissão).
        if (settings.store.deleteMessage && canManageMessages(message.channel_id, message.guild_id ?? "")) {
            try {
                await RestAPI.del(`/channels/${message.channel_id}/messages/${message.id}`);
                actions.push("apagada");
            } catch {
                actions.push("apagar_falhou_sem_permissao");
            }
        }

        // 2) Avisar no canal (com cooldown para não virar spam).
        if (settings.store.warnUser && canSendMessages(message.channel_id, message.guild_id ?? "")) {
            const last = warnCooldowns.get(message.author.id) ?? 0;
            if (Date.now() - last > WARN_COOLDOWN_MS) {
                warnCooldowns.set(message.author.id, Date.now());
                try {
                    await RestAPI.post({
                        url: `/channels/${message.channel_id}/messages`,
                        body: { content: `⚠️ <@${message.author.id}> sua mensagem foi sinalizada pelo PandaAutoMod (${worst.reason}).` },
                    });
                    actions.push("avisado");
                } catch { /* aviso é secundário */ }
            }
        }

        // 3) Ban do APLICATIVO em infrações graves (severidade 3).
        if (settings.store.banApp && worst.severity >= 3 && !isAppBanned(message.author.id)) {
            await addAppBan(message.author.id, worst.reason, "PandaAutoMod");
            actions.push("banido_do_app");
        }

        // 4) Bloqueio temporário de vídeo/transmissão (severidade 2+).
        if (settings.store.streamBlockEnabled && worst.severity >= 2) {
            applyStreamBlock(message.author.id, worst.reason);
            actions.push(`video_bloqueado_${settings.store.streamBlockMinutes}min`);
        }
    }

    const actionLabel = observe ? "observado" : (actions.length > 0 ? actions.join("+") : "só_log");
    addLogEntry({
        userId: message.author.id,
        userName,
        channelId: message.channel_id,
        guildId: message.guild_id ?? "",
        content: message.content.slice(0, 120),
        category: worst.category,
        severity: worst.severity,
        matched: worst.matched,
        reason: worst.reason,
        action: actionLabel,
    });

    if (!observe && actions.length > 0) {
        toastSelf(`PandaAutoMod: ${userName} — ${worst.reason} (${actionLabel})`);
    } else if (observe && worst.severity >= 3) {
        toastSelf(`PandaAutoMod (observando): ${userName} — ${worst.reason}`);
    }
}

function onMessageCreate(event: { message?: AnyMessage; }) {
    try {
        if (!settings.store.enabled || selfBan) return;
        const message = event?.message;
        if (!message?.content || !message.author?.id) return;
        if (!message.guild_id) return; // só modera servidores, nunca DM
        const me = UserStore.getCurrentUser?.();
        if (me && message.author.id === me.id) return; // nunca modera a si mesmo
        if (parseList(settings.store.trustedUserIds).includes(message.author.id)) return;
        if (isAppBanned(message.author.id)) {
            // Usuário já banido do aplicativo: registra a atividade dele.
            addLogEntry({
                userId: message.author.id,
                userName: message.author.global_name ?? message.author.username ?? message.author.id,
                channelId: message.channel_id,
                guildId: message.guild_id ?? "",
                content: message.content.slice(0, 120),
                category: "banned_user",
                severity: 3,
                matched: message.author.id,
                reason: "Mensagem de usuário banido do aplicativo",
                action: "observado",
            });
            return;
        }

        const detections = analyzeContent(message.content, analyzeOpts());
        if (settings.store.antiFlood) {
            const flood = floodTracker.record(message.author.id, message.content, Date.now(), {
                maxMessages: settings.store.floodMessages,
                windowSec: settings.store.floodWindowSec,
                repeatCount: 3,
            });
            if (flood) detections.push(flood);
        }
        if (detections.length === 0) return;
        void handleDetections(message, detections);
    } catch {
        // Nunca quebra o cliente por causa do automod.
    }
}

// ─── Suspensão de quem roda o mod ────────────────────────────────────────────

function enforceSelfBan(ban: AppBanRecord) {
    // Para os plugins próprios (menos o próprio automod) e marca como
    // desligados, para não voltarem sozinhos. Fechar o aviso NÃO libera nada.
    for (const name of PANDACORD_PLUGIN_NAMES) {
        if (name === "PandaAutoMod") continue;
        try {
            const plugin = (PluginsRegistry as Record<string, Plugin | undefined>)[name];
            if (plugin?.started) stopPlugin(plugin);
            const entry = (Settings.plugins as Record<string, { enabled?: boolean }>)[name];
            if (entry) entry.enabled = false;
        } catch { /* segue para o próximo plugin */ }
    }
    floodTracker.reset();
    if (!selfBanSweep) {
        selfBanSweep = setInterval(() => {
            if (!selfBan) return;
            for (const name of PANDACORD_PLUGIN_NAMES) {
                if (name === "PandaAutoMod") continue;
                try {
                    const plugin = (PluginsRegistry as Record<string, Plugin | undefined>)[name];
                    if (plugin?.started) stopPlugin(plugin);
                } catch { /* segue */ }
            }
        }, SELF_BAN_SWEEP_MS);
    }
}

function clearSelfBanEnforcement() {
    if (selfBanSweep) {
        clearInterval(selfBanSweep);
        selfBanSweep = null;
    }
    // Os plugins NÃO voltam sozinhos: quem foi suspenso religa à mão quando
    // o banimento acabar. Isso evita que a suspensão "suma" por engano.
}

function checkSelfBan(showModal = false) {
    try {
        const me = UserStore.getCurrentUser?.();
        if (!me?.id) return;
        const ban = getAppBan(me.id);
        const wasBanned = !!selfBan;
        selfBan = ban;
        if (ban && !wasBanned) {
            enforceSelfBan(ban);
            if (showModal) showBanModal(ban);
        } else if (!ban && wasBanned) {
            clearSelfBanEnforcement();
        } else if (ban && showModal) {
            showBanModal(ban);
        }
    } catch { /* sem usuário logado ainda: tenta de novo na conexão */ }
}

function onConnectionOpen() {
    if (settings.store.apiUrl.trim()) void refreshSharedBans(settings.store.apiUrl);
    checkSelfBan(true);
}

export default definePlugin({
    name: "PandaAutoMod",
    description: "Moderação automática do Pandacord: filtra palavrões, ofensas e ódio em PT-BR, convites, links suspeitos, CAPS, flood e spam — com ações configuráveis, ban do aplicativo e bloqueio temporário de vídeo. Começa em modo 'só observar'.",
    authors: [{ name: "Haru", id: 1227436212982251533n }],
    settings,

    async start() {
        await loadLog();
        await loadLocalBans();
        if (settings.store.apiUrl.trim()) {
            await refreshSharedBans(settings.store.apiUrl);
            sharedBansTimer = setInterval(() => {
                void refreshSharedBans(settings.store.apiUrl);
            }, SHARED_BANS_REFRESH_MS);
        }
        // Se quem roda o mod está suspenso, mostra a tela e bloqueia os
        // recursos do Pandacord — o Discord continua funcionando sem o mod.
        checkSelfBan(true);
        FluxDispatcher.subscribe("MESSAGE_CREATE", onMessageCreate);
        FluxDispatcher.subscribe("CONNECTION_OPEN", onConnectionOpen);
    },

    stop() {
        FluxDispatcher.unsubscribe("MESSAGE_CREATE", onMessageCreate);
        FluxDispatcher.unsubscribe("CONNECTION_OPEN", onConnectionOpen);
        if (sharedBansTimer) {
            clearInterval(sharedBansTimer);
            sharedBansTimer = null;
        }
        clearSelfBanEnforcement();
        for (const userId of [...streamTimers.keys()]) releaseStreamBlock(userId);
        floodTracker.reset();
        selfBan = null;
    },
});
