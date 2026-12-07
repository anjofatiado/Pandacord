import { FluxDispatcher, FluxEvents } from "..";

type Callback = () => void;
type SyncCallback = () => boolean | void;


export type FluxEvent = any;

export type ActionHandler = (event: FluxEvent) => void;

export type ActionHandlers = Partial<Record<FluxEvents, ActionHandler>>;


export class FluxStore {

    constructor(dispatcher: FluxDispatcher, actionHandlers?: ActionHandlers, band?: number);


    getName(): string;


    addChangeListener(callback: Callback): void;

    addConditionalChangeListener(callback: () => boolean, preemptive?: boolean): void;

    addReactChangeListener(callback: Callback): void;
    removeChangeListener(callback: Callback): void;
    removeReactChangeListener(callback: Callback): void;


    doEmitChanges(event: FluxEvent): void;

    emitChange(): void;


    getDispatchToken(): string;

    initialize(): void;

    initializeIfNeeded(): void;

    mustEmitChanges(callback?: ActionHandler): void;

    registerActionHandlers(actionHandlers: ActionHandlers, band?: number): void;

    syncWith(stores: FluxStore[], callback: SyncCallback, timeout?: number): void;

    waitFor(...stores: FluxStore[]): void;


    static initialize(): void;

    static destroy(): void;

    static getAll(): FluxStore[];
}
