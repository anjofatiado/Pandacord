
export type Emoji = CustomEmoji | UnicodeEmoji;


export interface CustomEmoji {

    type: 1;

    animated: boolean;

    available: boolean;

    guildId: string;

    id: string;

    managed: boolean;

    name: string;

    originalName?: string;

    require_colons: boolean;

    roles: string[];

    version?: number;
}


export interface UnicodeEmoji {

    type: 0;

    diversityChildren: Record<string, UnicodeEmoji>;

    emojiObject: EmojiObject;

    index: number;

    surrogates: string;

    uniqueName: string;

    useSpriteSheet: boolean;

    originalName?: string;

    id?: string;

    guildId?: string;

    get allNamesString(): string;

    get animated(): false;

    get defaultDiversityChild(): UnicodeEmoji | undefined;

    get hasDiversity(): boolean | undefined;

    get hasDiversityParent(): boolean | undefined;

    get hasMultiDiversity(): boolean | undefined;

    get hasMultiDiversityParent(): boolean | undefined;

    get managed(): true;

    get name(): string;

    get names(): string[];

    get optionallyDiverseSequence(): string | undefined;

    get unicodeVersion(): number;

    get url(): string;

    forEachDiversity(callback: (emoji: UnicodeEmoji) => void): void;

    forEachName(callback: (name: string) => void): void;
}


export interface EmojiObject {

    names: string[];

    surrogates: string;

    unicodeVersion: number;

    spriteIndex?: number;

    hasMultiDiversity?: boolean;

    hasMultiDiversityParent?: boolean;

    diversity?: string[];

    diversityChildren?: number[];
}
