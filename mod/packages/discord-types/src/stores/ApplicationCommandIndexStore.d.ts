import {
    ApplicationCommandHandlerType,
    ApplicationCommandInputType,
    ApplicationCommandOptionType,
    ApplicationCommandPermissionType,
    ApplicationCommandSectionType,
    ApplicationCommandType,
    ApplicationIntegrationType,
    ChannelType,
    InteractionContextType
} from "../../enums";
import { Application, Channel, FluxStore } from "..";
import { CommandArgument, CommandContext } from "../common/messages/Commands";


export type ApplicationCommandScoreMethod =
    | "none"
    | "application_only"
    | "command_only"
    | "command_or_application";


export type BuiltInCommandMode =
    | "allow"
    | "deny"
    | "only_text";


export interface ApplicationCommandIndexGuildTarget {
    type: "guild";
    guildId: string;
}


export interface ApplicationCommandIndexChannelTarget {
    type: "channel";
    channelId: string;
}


export interface ApplicationCommandIndexUserTarget {
    type: "user";
}


export interface ApplicationCommandIndexApplicationTarget {
    type: "application";
    applicationId: string;
}


export type ApplicationCommandIndexFetchTarget =
    | ApplicationCommandIndexGuildTarget
    | ApplicationCommandIndexChannelTarget
    | ApplicationCommandIndexUserTarget
    | ApplicationCommandIndexApplicationTarget;


export interface ApplicationCommandChannelContext {
    type: "channel";
    channel: Channel;
}


export interface ApplicationCommandContextlessContext {
    type: "contextless";
}


export type ApplicationCommandContext =
    | ApplicationCommandChannelContext
    | ApplicationCommandContextlessContext;


export interface ApplicationCommandIndexFetchStateIdle {
    fetching: false;
    retryAfter?: number;
}


export interface ApplicationCommandIndexFetchStateFetching {
    fetching: true;
    abort: AbortController;
    promise: Promise<void>;
}


export type ApplicationCommandIndexFetchState =
    | ApplicationCommandIndexFetchStateIdle
    | ApplicationCommandIndexFetchStateFetching;


export interface ApplicationCommandIndexResult {

    sections: Record<string, ApplicationCommandSection>;

    sectionIdsByBotId: Record<string, string>;

    version: symbol;
}


export interface ApplicationCommandIndexState {

    serverVersion: symbol;

    fetchState: ApplicationCommandIndexFetchState;

    result?: ApplicationCommandIndexResult;
}


export interface ApplicationCommandSection {

    descriptor: ApplicationCommandSectionDescriptor;

    commands: Record<string, ApplicationCommand>;
}


export interface ApplicationCommandSectionDescriptor {

    id: string;

    type: ApplicationCommandSectionType;

    name: string;

    icon?: string | null;

    application?: Application;

    isUserApp?: boolean;

    botId?: string;

    permissions?: ApplicationCommandPermission[] | Record<string, ApplicationCommandPermission>;
}


export interface ApplicationCommandPermission {

    type: ApplicationCommandPermissionType;

    id: string;

    permission: boolean;
}


export interface ApplicationCommandOption {

    type: ApplicationCommandOptionType;

    name: string;

    displayName?: string;

    serverLocalizedName?: string;

    description: string;

    displayDescription?: string;

    serverLocalizedDescription?: string;

    required?: boolean;

    choices?: ApplicationCommandOptionChoice[];

    options?: ApplicationCommandOption[];

    channel_types?: ChannelType[];

    min_value?: number;

    max_value?: number;

    min_length?: number;

    max_length?: number;

    autocomplete?: boolean;
}


export interface ApplicationCommandOptionChoice {

    name: string;

    name_localized?: string;

    value: string | number;
}


export interface RawApplicationCommand {
    id: string;
    application_id: string;
    version: string;
    guild_id?: string;
    type?: ApplicationCommandType;
    name: string;
    name_default?: string;
    name_localized?: string;
    description: string;
    description_default?: string;
    description_localized?: string;
    options?: ApplicationCommandOption[];
    default_member_permissions?: string | null;
    dm_permission?: boolean;
    nsfw?: boolean;
    contexts?: InteractionContextType[];
    integration_types?: ApplicationIntegrationType[];
    permissions?: ApplicationCommandPermission[];
    global_popularity_rank?: number;
    handler?: ApplicationCommandHandlerType;
}


export interface ApplicationCommand {

    version?: string;

    guildId?: string;

    id: string;

    untranslatedName: string;

    serverLocalizedName?: string;

    applicationId: string;

    type: ApplicationCommandType;

    inputType: ApplicationCommandInputType;

    untranslatedDescription: string;

    options: ApplicationCommandOption[];

    rootCommand?: RawApplicationCommand;

    subCommandPath?: ApplicationCommandOption[];

    defaultMemberPermissions?: bigint;

    dmPermission?: boolean;

    permissions?: ApplicationCommandPermission[] | Record<string, ApplicationCommandPermission>;

    displayName: string;

    displayDescription: string;

    nsfw?: boolean;

    contexts?: InteractionContextType[];

    integration_types?: ApplicationIntegrationType[];

    global_popularity_rank?: number;

    handler?: ApplicationCommandHandlerType;

    section?: ApplicationCommandSectionDescriptor;

    score?: number;

    predicate?(ctx: CommandContext): boolean;

    execute?(args: CommandArgument[], ctx: CommandContext): void;
}


export interface SectionedApplicationCommands {

    section: ApplicationCommandSectionDescriptor;

    data: ApplicationCommand[];
}


export interface ApplicationCommandQueryFilters {

    commandTypes: ApplicationCommandType[];

    text?: string;

    builtIns?: BuiltInCommandMode;

    applicationCommands?: boolean;
}


export interface ApplicationCommandQueryOptions {

    placeholderCount?: number;

    scoreMethod?: ApplicationCommandScoreMethod;

    allowEmptySections?: boolean;

    allowFetch?: boolean;

    allowApplicationState?: boolean;

    applicationId?: string;

    sortOptions?: ApplicationCommandSortOptions;

    installOnDemand?: boolean;
}


export interface ApplicationCommandSortOptions {

    applications: ApplicationCommandSortConfig;

    commands: ApplicationCommandSortConfig;
}


export interface ApplicationCommandSortConfig {

    useFrecency: boolean;

    useScore: boolean;
}


export interface ApplicationCommandQueryResult {

    descriptors: ApplicationCommandSectionDescriptor[];

    commands: ApplicationCommand[];

    sectionedCommands: SectionedApplicationCommands[];

    loading: boolean;
}


export interface ApplicationCommandContextStateParams {
    applicationId: string;
    channelId: string;
    guildId?: string;
}


export interface ApplicationCommandSectionInfo {

    descriptor?: ApplicationCommandSectionDescriptor;

    sectionCommands?: ApplicationCommand[];

    isGuildInstalled: boolean;

    isUserInstalled: boolean;
}


export class ApplicationCommandIndexStore extends FluxStore {

    indices: Record<string, ApplicationCommandIndexState>;

    getContextState(context: ApplicationCommandContext): ApplicationCommandIndexState;


    hasContextStateApplication(params: ApplicationCommandContextStateParams): boolean;


    getGuildState(guildId: string): ApplicationCommandIndexState;


    getUserState(): ApplicationCommandIndexState;


    hasUserStateApplication(applicationId: string): boolean;


    getApplicationState(applicationId: string): ApplicationCommandIndexState;


    getApplicationStates(): Map<string, ApplicationCommandIndexState>;


    hasApplicationState(applicationId: string): boolean;


    query(
        context: ApplicationCommandContext,
        filters: ApplicationCommandQueryFilters,
        options: ApplicationCommandQueryOptions
    ): ApplicationCommandQueryResult;


    queryInstallOnDemandApp(applicationId: string, channelId: string): void;
}
