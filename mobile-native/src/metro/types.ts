import { Nullish } from "@lib/utils/types";

export namespace Metro {
    export type DependencyMap = Array<ModuleID> & {
        readonly paths?: Readonly<Record<ModuleID, string>> | undefined;
    };


    export type InverseDependencyMap = Record<ModuleID, ModuleID[]>;

    export type FactoryFn = (
        global: object,
        require: RequireFn,
        metroImportDefault: RequireFn,
        metroImportAll: RequireFn,
        moduleObject: {
            exports: any;
        },
        exports: any,
        dependencyMap: DependencyMap | Nullish,
    ) => void;


    export interface HotModuleReloadingData {
        _acceptCallback: (() => void) | Nullish;
        _disposeCallback: (() => void) | Nullish;
        _didAccept: boolean;
        accept: (callback?: (() => void) | undefined) => void;
        dispose: (callback?: (() => void) | undefined) => void;
    }

    export type ModuleID = number;

    export interface Module {
        id?: ModuleID | undefined;
        exports: any;
        hot?: HotModuleReloadingData | undefined;
    }

    export interface ModuleDefinition {
        dependencyMap: DependencyMap | Nullish;
        error?: any;
        factory: FactoryFn | undefined;
        hasError: boolean;

        hot?: HotModuleReloadingData | undefined;
        importedAll: any;
        importedDefault: any;
        isInitialized: boolean;

        path?: string | undefined;
        publicModule: Module;

        verboseName?: string | undefined;

        __filePath?: string;
    }

    export type ModuleList = Record<ModuleID, ModuleDefinition | Nullish>;

    export type RequireFn = (id: ModuleID) => any;

    export type DefineFn = (
        factory: FactoryFn,
        moduleId: ModuleID,
        dependencyMap?: DependencyMap | undefined,

        verboseName?: string | undefined,

        inverseDependencies?: InverseDependencyMap | undefined
    ) => void;

    export type ModuleDefiner = (moduleId: ModuleID) => void;

    export type ClearFn = () => ModuleList;

    export type RegisterSegmentFn = (
        segmentId: number,
        moduleDefiner: ModuleDefiner,
        moduleIds: Readonly<ModuleID[]> | Nullish
    ) => void;

    export interface Require extends RequireFn {
        importDefault: RequireFn;
        importAll: RequireFn;
        context: () => never;
        resolveWeak: () => never;
        unpackModuleId: (moduleId: ModuleID) => {
            localId: number;
            segmentId: number;
        };
        packModuleId: (value: {
            localId: number;
            segmentId: number;
        }) => ModuleID;
    }
}


export type ModuleExports = any;
export type FilterCheckDef<A extends unknown[]> = (
    args: A,
    module: any,
    modulesId: number,
    defaultCheck: boolean
) => boolean;

export interface FilterFn<A extends unknown[]> {
    (m: any, id: number, defaultCheck: boolean): boolean;
    filter: FilterCheckDef<A>;
    raw: boolean;
    uniq: string;
}

export interface FilterDefinition<A extends unknown[]> {
    (...args: A): FilterFn<A>;
    byRaw(...args: A): FilterFn<A>;
    uniqMaker(args: A): string;
}

export interface LazyModuleContext<A extends unknown[] = unknown[]> {
    filter: FilterFn<A>;
    indexed: boolean;
    moduleId?: number;
    getExports(cb: (exports: any) => void): () => void;
    subscribe(cb: (exports: any) => void): () => void;
    forceLoad(): any;
    get cache(): any;
}
