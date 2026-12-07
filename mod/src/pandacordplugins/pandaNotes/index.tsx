/*
 * Pandacord, a Discord client mod
 * Copyright (c) 2026 Pandacord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { addProfileBadge, BadgePosition, notifyBadgeUpdates, ProfileBadge, removeProfileBadge } from "@api/Badges";
import { addContextMenuPatch, NavContextMenuPatchCallback, removeContextMenuPatch } from "@api/ContextMenu";
import { DataStore } from "@api/index";
import { definePluginSettings } from "@api/Settings";
import { Button } from "@components/Button";
import { Paragraph } from "@components/Paragraph";
import { t, Toasts } from "@shared/nightcordCompat";
import definePlugin, { OptionType } from "@utils/types";
import { Menu, Modal, openModal, React, TextArea, UserStore } from "@webpack/common";

import type { RenderModalProps } from "@vencord/discord-types";

const DS_KEY = "pandanotes-v1";
const MAX_NOTE_LENGTH = 500;

const NOTE_ICON = "data:image/svg+xml;utf8," + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><path fill="#5865F2" d="M6 2h12a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm1 5v2h10V7H7zm0 4v2h10v-2H7zm0 4v2h7v-2H7z"/></svg>'
);

interface NoteEntry {
    text: string;
    updatedAt: number;
}

type NotesMap = Record<string, NoteEntry>;

const notes = new Map<string, NoteEntry>();

export const settings = definePluginSettings({
    showBadge: {
        type: OptionType.BOOLEAN,
        name: "Mostrar anotação no perfil",
        description: "Exibe um ícone de anotação no perfil de usuários que têm uma anotação sua.",
        default: true,
    },
});

async function persist() {
    const obj: NotesMap = {};
    for (const [id, entry] of notes) obj[id] = entry;
    await DataStore.set(DS_KEY, obj);
}

async function deleteNote(userId: string) {
    notes.delete(userId);
    await persist();
    notifyBadgeUpdates();
    Toasts.show({ message: t("Anotação apagada."), type: Toasts.Type.SUCCESS, id: Toasts.genId() });
}

function NoteModal({ userId, userName, onClose, ...props }: RenderModalProps & { userId: string; userName: string; }) {
    const existing = notes.get(userId);
    const [text, setText] = React.useState(existing?.text ?? "");
    const [feedback, setFeedback] = React.useState("");

    async function save() {
        const trimmed = text.trim().slice(0, MAX_NOTE_LENGTH);
        if (!trimmed) {
            setFeedback("Escreva alguma coisa antes de salvar.");
            return;
        }
        notes.set(userId, { text: trimmed, updatedAt: Date.now() });
        await persist();
        notifyBadgeUpdates();
        Toasts.show({ message: t("Anotação salva."), type: Toasts.Type.SUCCESS, id: Toasts.genId() });
        onClose();
    }

    async function remove() {
        await deleteNote(userId);
        onClose();
    }

    return (
        <Modal {...props} onClose={onClose} title={`Anotação sobre ${userName}`} size="md">
            <Paragraph>Anote qualquer coisa sobre essa pessoa. Só você vê essa anotação — ela fica salva no seu computador.</Paragraph>
            <TextArea
                value={text}
                onChange={setText}
                placeholder="Ex.: conheci no servidor de jogos, gosta de RPG..."
                maxLength={MAX_NOTE_LENGTH}
                rows={4}
            />
            <Paragraph>{feedback || `${text.length}/${MAX_NOTE_LENGTH}`}</Paragraph>
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
                {existing && <Button type="button" variant="dangerPrimary" onClick={remove}>Apagar</Button>}
                <Button type="button" variant="secondary" onClick={onClose}>Cancelar</Button>
                <Button type="button" onClick={save}>Salvar</Button>
            </div>
        </Modal>
    );
}

function openNoteModal(userId: string) {
    const user = UserStore.getUser(userId);
    const name = user?.globalName ?? user?.username ?? userId;
    openModal(props => <NoteModal {...props} userId={userId} userName={name} />);
}

const provider: ProfileBadge = {
    id: "pandanotes_note",
    position: BadgePosition.END,
    getBadges: ({ userId }) => {
        if (!settings.store.showBadge) return [];
        const note = notes.get(userId);
        if (!note) return [];
        return [{
            id: `pandanotes_${userId}`,
            name: "Anotação do Pandacord",
            description: note.text,
            detail: note.text,
            infoLabel: "PandaNotes",
            iconSrc: NOTE_ICON,
        }];
    },
};

const ctxPatch: NavContextMenuPatchCallback = (children, props) => {
    const userId: string | undefined = props?.user?.id;
    if (!userId) return;
    const hasNote = notes.has(userId);
    children.push(
        <Menu.MenuItem
            id="pandanotes-edit"
            label={hasNote ? t("Editar anotação") : t("Adicionar anotação")}
            action={() => openNoteModal(userId)}
        />
    );
    if (hasNote) {
        children.push(
            <Menu.MenuItem
                id="pandanotes-delete"
                label={t("Apagar anotação")}
                action={() => deleteNote(userId)}
            />
        );
    }
};

export default definePlugin({
    name: "PandaNotes",
    description: "Anote coisas sobre outros usuários e veja a anotação no perfil deles, como uma badge. Botão direito em um usuário → Anotar. As anotações ficam salvas só no seu computador.",
    authors: [{ name: "Haru", id: 1227436212982251533n }],
    settings,

    async start() {
        const saved = await DataStore.get(DS_KEY) as NotesMap | null | undefined;
        if (saved) {
            for (const [id, entry] of Object.entries(saved)) {
                if (entry?.text) notes.set(id, entry);
            }
        }
        addProfileBadge(provider);
        addContextMenuPatch("user-context", ctxPatch);
        addContextMenuPatch("user-profile-actions", ctxPatch);
    },

    stop() {
        removeProfileBadge(provider);
        removeContextMenuPatch("user-context", ctxPatch);
        removeContextMenuPatch("user-profile-actions", ctxPatch);
    },
});
