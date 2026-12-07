import { ApplicationCommandOptionType } from "../../enums";
import { FluxStore, Message } from "..";


export type SlateNodeType =
    | "text"
    | "line"
    | "s"
    | "u"
    | "strong"
    | "em"
    | "image"
    | "emoji"
    | "customEmoji"
    | "link"
    | "url"
    | "autolink"
    | "highlight"
    | "paragraph"
    | "br"
    | "newline"
    | "escape"
    | "spoiler"
    | "blockQuote"
    | "inlineCode"
    | "codeBlock"
    | "mention"
    | "userMention"
    | "channelMention"
    | "channel"
    | "guild"
    | "attachmentLink"
    | "shopLink"
    | "soundboard"
    | "staticRouteLink"
    | "roleMention"
    | "commandMention"
    | "timestamp"
    | "timestampMentionInput"
    | "list"
    | "heading"
    | "subtext"
    | "silentPrefix"
    | "gameMention"
    | "gameMentionInput"
    | "textMention"
    | "applicationCommandOption";


export interface SlateTextNode {
    text: string;
}


export interface SlateBaseElement {
    type: string;
    children: SlateNode[];
}


export interface SlateLineElement extends SlateBaseElement {
    type: "line";
    codeBlockState?: {
        isInCodeBlock: boolean;
    };
}


export interface SlateBlockQuoteElement extends SlateBaseElement {
    type: "blockQuote";
}


export interface SlateEmojiElement extends SlateBaseElement {
    type: "emoji";
    emoji: {
        name: string;
        src?: string;
        surrogate: string;
        jumboable?: boolean;
    };
}


export interface SlateCustomEmojiElement extends SlateBaseElement {
    type: "customEmoji";
    emoji: {
        emojiId: string;
        name: string;
        animated: boolean;
        jumboable?: boolean;
    };
}


export interface SlateUserMentionElement extends SlateBaseElement {
    type: "userMention";
    userId: string;
}


export interface SlateChannelMentionElement extends SlateBaseElement {
    type: "channelMention";
    channelId: string;
}


export interface SlateRoleMentionElement extends SlateBaseElement {
    type: "roleMention";
    roleId: string;
}


export interface SlateTextMentionElement extends SlateBaseElement {
    type: "textMention";
    name: string;
}


export interface SlateSoundboardElement extends SlateBaseElement {
    type: "soundboard";
    guildId: string;
    soundId: string;
}


export type TimestampStyle = "t" | "T" | "d" | "D" | "f" | "F" | "R";


export interface ParsedTimestamp {

    timestamp: string;

    format: TimestampStyle | undefined;

    parsed: object;

    full: string;

    formatted: string;
}


export interface SlateTimestampElement extends SlateBaseElement {
    type: "timestamp";
    parsed: ParsedTimestamp;
}


export interface SlateStaticRouteLinkElement extends SlateBaseElement {
    type: "staticRouteLink";
    id: string;
    itemId?: string;
}


export interface SlateGameMentionElement extends SlateBaseElement {
    type: "gameMention";
    applicationId: string;
}


export interface SlateTimestampMentionInputElement extends SlateBaseElement {
    type: "timestampMentionInput";
}


export interface SlateGameMentionInputElement extends SlateBaseElement {
    type: "gameMentionInput";
}


export interface SlateApplicationCommandOptionElement extends SlateBaseElement {
    type: "applicationCommandOption";
    optionType: ApplicationCommandOptionType;
}


export type SlateElement =
    | SlateLineElement
    | SlateBlockQuoteElement
    | SlateEmojiElement
    | SlateCustomEmojiElement
    | SlateUserMentionElement
    | SlateChannelMentionElement
    | SlateRoleMentionElement
    | SlateTextMentionElement
    | SlateSoundboardElement
    | SlateTimestampElement
    | SlateTimestampMentionInputElement
    | SlateStaticRouteLinkElement
    | SlateGameMentionElement
    | SlateGameMentionInputElement
    | SlateApplicationCommandOptionElement
    | SlateBaseElement;


export type SlateNode = SlateElement | SlateTextNode;


export type SlateValue = SlateLineElement[];

export class EditMessageStore extends FluxStore {

    getEditActionSource(channelId: string): string | undefined;


    getEditingMessage(channelId: string): Message | null;


    getEditingMessageId(channelId: string): string | undefined;


    getEditingRichValue(channelId: string): SlateValue | undefined;


    getEditingTextValue(channelId: string): string | undefined;


    isEditing(channelId: string, messageId: string): boolean;


    isEditingAny(channelId: string): boolean;
}
