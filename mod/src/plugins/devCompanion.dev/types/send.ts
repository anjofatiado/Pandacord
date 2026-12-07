/*
 * Vencord, a Discord client mod
 * Copyright (c) 2024 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { ReporterData } from "@debug/reporterData";

export type OutgoingMessage = Base<DiffModule | ExtractModule | ModuleList | RawId | I18nValue | VersionResponse | GenericOk>;
export type FullOutgoingMessage = OutgoingMessage & Nonce;

export type Base<T> = ({
    ok: true;
} & T) | ({
    ok: false;
    data: null;
    error: string;
} & Omit<T, "data">);

export type Nonce = {
    nonce: number;
};
export type ModuleResult = {
    moduleNumber: number;
    patchedBy: string[];
};

export type GenericOk = {
    type: "genericOk";
    data: {};
};

export type I18nValue = {
    type: "i18n";
    data: {
        value: string;
    };
};

export type Report = {
    type: "report";
    data: ReporterData;
};

export type DiffModule = {
    type: "diff";
    data: {
        source: string;
        patched: string;
    } & ModuleResult;
};

export type ExtractModule = {
    type: "extract";
    data: {
        module: string;
        find?: boolean;
    } & ModuleResult;
};

export type ModuleList = {
    type: "moduleList";
    data: {
        modules: string[];
    };
};
export type RawId = {
    type: "rawId";
    data: string;
};

export type VersionResponse = {
    type: "version";
    data: {
        clientVersion: readonly [number, number, number];
    };
};
