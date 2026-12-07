/*
 * Pandacord, a Discord client mod
 * Copyright (c) 2026 Pandacord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { HeaderBarButton } from "@api/HeaderBar";
import { DataStore } from "@api/index";
import { definePluginSettings } from "@api/Settings";
import { Button } from "@components/Button";
import { Paragraph } from "@components/Paragraph";
import { t, Toasts } from "@shared/nightcordCompat";
import definePlugin, { OptionType } from "@utils/types";
import { Modal, openModal, React, TextInput } from "@webpack/common";

import type { RenderModalProps } from "@vencord/discord-types";

const DS_KEY = "pandareminders-v1";
const MAX_TEXT_LENGTH = 200;

interface Reminder {
    id: string;
    text: string;
    at: number;
}

type RemindersMap = Record<string, Reminder>;

const reminders = new Map<string, Reminder>();
const timers = new Map<string, ReturnType<typeof setTimeout>>();

const DURATION_OPTIONS = [5, 10, 15, 30, 60, 120];

export const settings = definePluginSettings({
    defaultMinutes: {
        type: OptionType.SELECT,
        name: "Duração padrão",
        description: "Duração padrão de um lembrete novo.",
        options: [
            { label: "5 minutos", value: 5, default: true },
            { label: "10 minutos", value: 10 },
            { label: "15 minutos", value: 15 },
            { label: "30 minutos", value: 30 },
            { label: "1 hora", value: 60 },
            { label: "2 horas", value: 120 }
        ]
    }
});

async function persist() {
    const obj: RemindersMap = {};
    for (const [id, reminder] of reminders) obj[id] = reminder;
    await DataStore.set(DS_KEY, obj);
}

async function fire(reminder: Reminder) {
    reminders.delete(reminder.id);
    const timer = timers.get(reminder.id);
    if (timer) {
        clearTimeout(timer);
        timers.delete(reminder.id);
    }
    await persist();
    Toasts.show({ message: t("Lembrete: {}").replace("{}", reminder.text), type: Toasts.Type.SUCCESS, id: Toasts.genId() });
}

function schedule(reminder: Reminder) {
    const delay = reminder.at - Date.now();
    if (delay <= 0) {
        void fire(reminder);
        return;
    }
    timers.set(reminder.id, setTimeout(() => void fire(reminder), delay));
}

async function createReminder(text: string, minutes: number): Promise<boolean> {
    const trimmed = text.trim().slice(0, MAX_TEXT_LENGTH);
    if (!trimmed || minutes <= 0) return false;
    const reminder: Reminder = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        text: trimmed,
        at: Date.now() + minutes * 60_000
    };
    reminders.set(reminder.id, reminder);
    await persist();
    schedule(reminder);
    return true;
}

async function deleteReminder(id: string) {
    reminders.delete(id);
    const timer = timers.get(id);
    if (timer) {
        clearTimeout(timer);
        timers.delete(id);
    }
    await persist();
}

function formatRemaining(at: number): string {
    const ms = at - Date.now();
    if (ms <= 0) return "agora";
    const totalMinutes = Math.ceil(ms / 60_000);
    if (totalMinutes < 60) return `em ${totalMinutes} min`;
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return minutes ? `em ${hours} h ${minutes} min` : `em ${hours} h`;
}

function BellIcon() {
    return (
        <svg width="18" height="18" viewBox="0 0 24 24">
            <path fill="currentColor" d="M12 22c1.1 0 2-.9 2-2h-4c0 1.1.9 2 2 2zm6-6v-5c0-3.07-1.63-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.64 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z" />
        </svg>
    );
}

function RemindersModal({ onClose, ...props }: RenderModalProps) {
    const [text, setText] = React.useState("");
    const [minutes, setMinutes] = React.useState(settings.store.defaultMinutes);
    const [feedback, setFeedback] = React.useState("");
    const [, setTick] = React.useState(0);

    React.useEffect(() => {
        const interval = setInterval(() => setTick(n => n + 1), 1000);
        return () => clearInterval(interval);
    }, []);

    async function create() {
        const ok = await createReminder(text, minutes);
        if (!ok) {
            setFeedback("Escreva o lembrete antes de criar.");
            return;
        }
        setText("");
        setFeedback("Lembrete criado.");
    }

    const list = [...reminders.values()].sort((a, b) => a.at - b.at);

    return (
        <Modal {...props} onClose={onClose} title="Lembretes do Pandacord" size="md">
            <Paragraph>Crie um lembrete e receba um aviso quando o tempo acabar. Os lembretes ficam salvos no seu computador e continuam valendo mesmo se você fechar o Discord.</Paragraph>
            <TextInput
                value={text}
                onChange={setText}
                placeholder="Ex.: responder o Felipe, postar o vídeo..."
                maxLength={MAX_TEXT_LENGTH}
            />
            <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                <select
                    value={minutes}
                    onChange={e => setMinutes(Number(e.currentTarget.value))}
                    style={{ flex: 1, padding: "10px", borderRadius: 4, background: "var(--background-tertiary)", color: "var(--text-normal)", border: "1px solid var(--background-modifier-accent)" }}
                >
                    {DURATION_OPTIONS.map(m => (
                        <option key={m} value={m}>{m < 60 ? `${m} minutos` : `${m / 60} hora${m > 60 ? "s" : ""}`}</option>
                    ))}
                </select>
                <Button type="button" onClick={create}>Criar lembrete</Button>
            </div>
            <Paragraph>{feedback}</Paragraph>
            {list.length > 0 && (
                <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 8 }}>
                    {list.map(reminder => (
                        <div key={reminder.id} style={{ display: "flex", alignItems: "center", gap: 8, justifyContent: "space-between" }}>
                            <span>{reminder.text} · {formatRemaining(reminder.at)}</span>
                            <Button type="button" variant="secondary" onClick={() => void deleteReminder(reminder.id)}>Apagar</Button>
                        </div>
                    ))}
                </div>
            )}
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 16 }}>
                <Button type="button" variant="secondary" onClick={onClose}>Fechar</Button>
            </div>
        </Modal>
    );
}

function openRemindersModal() {
    openModal(props => <RemindersModal {...props} />);
}

function RemindersButton() {
    return (
        <HeaderBarButton
            icon={BellIcon}
            tooltip={t("Lembretes do Pandacord")}
            onClick={() => openRemindersModal()}
        />
    );
}

export default definePlugin({
    name: "PandaReminders",
    description: "Crie lembretes rápidos dentro do Discord e receba um aviso quando o tempo acabar. Os lembretes ficam salvos e continuam valendo mesmo se você fechar o Discord.",
    authors: [{ name: "Haru", id: 1227436212982251533n }],
    settings,

    headerBarButton: {
        icon: BellIcon,
        render: RemindersButton,
        priority: 4,
    },

    async start() {
        const saved = await DataStore.get(DS_KEY) as RemindersMap | null | undefined;
        if (saved) {
            for (const [id, reminder] of Object.entries(saved)) {
                if (reminder?.text && reminder?.at) {
                    reminders.set(id, reminder);
                    schedule(reminder);
                }
            }
        }
    },

    stop() {
        for (const timer of timers.values()) clearTimeout(timer);
        timers.clear();
        reminders.clear();
    },
});
