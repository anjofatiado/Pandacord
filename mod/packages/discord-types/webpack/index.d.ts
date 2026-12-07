/*
 * @vencord/discord-types
 * Copyright (c) 2024 Vendicated, Nuckyz and contributors
 * SPDX-License-Identifier: LGPL-3.0-or-later
 */

export type ModuleExports = any;

export type Module = {
    id?: PropertyKey;
    loaded?: boolean;
    exports: ModuleExports;
};


export type ModuleFactory = (this: ModuleExports, module: Module, exports: ModuleExports, require: WebpackRequire) => void;


export type AsyncModulePromise = Promise<ModuleExports> & {
    "__webpack_queues__": (fnQueue: ((queue: any[]) => any)) => any;
    "__webpack_exports__": ModuleExports;
    "__webpack_error__"?: any;
};

export type AsyncModuleBody = (
    handleAsyncDependencies: (deps: AsyncModulePromise[]) =>
        Promise<() => ModuleExports[]> | (() => ModuleExports[]),
    asyncResult: (error?: any) => void
) => Promise<void>;

export type EnsureChunkHandlers = {

    j: (this: EnsureChunkHandlers, chunkId: PropertyKey, promises: Promise<void[]>) => void;

    css: (this: EnsureChunkHandlers, chunkId: PropertyKey, promises: Promise<void[]>) => void;

    prefetch: (this: EnsureChunkHandlers, chunkId: PropertyKey, promises: Promise<void[]>) => void;
};

export type PrefetchChunkHandlers = {

    j: (this: PrefetchChunkHandlers, chunkId: PropertyKey) => void;
};

export type ScriptLoadDone = (event: Event) => void;

export type OnChunksLoaded = ((this: WebpackRequire, result: any, chunkIds: PropertyKey[] | undefined | null, callback: () => any, priority: number) => any) & {

    j: (this: OnChunksLoaded, chunkId: PropertyKey) => boolean;
};

export type WebpackRequire = ((moduleId: PropertyKey) => ModuleExports) & {

    m: Record<PropertyKey, ModuleFactory>;

    c: Record<PropertyKey, Module>;


    a: (this: WebpackRequire, module: Module, body: AsyncModuleBody, hasAwaitAfterDependencies?: boolean) => void;

    n: (this: WebpackRequire, exports: any) => () => ModuleExports;

    t: (this: WebpackRequire, value: any, mode: number) => any;

    d: (this: WebpackRequire, exports: Record<PropertyKey, any>, getters?: Record<PropertyKey, () => ModuleExports>, values?: Record<PropertyKey, ModuleExports>) => void;

    f: EnsureChunkHandlers;

    e: (this: WebpackRequire, chunkId: PropertyKey) => Promise<void[]>;

    F: PrefetchChunkHandlers;

    E: (this: WebpackRequire, chunkId: PropertyKey) => void;

    k: (this: WebpackRequire, chunkId: PropertyKey) => string;

    u: (this: WebpackRequire, chunkId: PropertyKey) => string;

    g: typeof globalThis;

    hmd: (this: WebpackRequire, module: Module) => any;

    o: typeof Object.prototype.hasOwnProperty;

    l: (this: WebpackRequire, url: string, done: ScriptLoadDone, key?: string | number, chunkId?: PropertyKey) => void;

    r: (this: WebpackRequire, exports: ModuleExports) => void;

    nmd: (this: WebpackRequire, module: Module) => any;

    O: OnChunksLoaded;

    v: (this: WebpackRequire, exports: ModuleExports, wasmModuleId: any, wasmModuleHash: string, importsObj?: WebAssembly.Imports) => Promise<any>;

    p: string;

    j: string;

    b: string;


    rv: (this: WebpackRequire) => string;

    ruid: string;
};
