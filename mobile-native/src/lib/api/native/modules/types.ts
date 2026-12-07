export namespace RNModules {
    export interface MMKVManager {
        getItem: (key: string) => Promise<string | null>;
        removeItem: (key: string) => void;
        setItem: (key: string, value: string) => void;
        refresh: (exclude: string[]) => Promise<Record<string, string>>;
        clear: () => void;
    }

    export interface FileManager {
        fileExists: (path: string) => Promise<boolean>;
        getSize: (uri: string) => Promise<boolean>;
        readFile(path: string, encoding: "base64" | "utf8"): Promise<string>;
        saveFileToGallery?(uri: string, fileName: string, fileType: "PNG" | "JPEG"): Promise<string>;
        writeFile(storageDir: "cache" | "documents", path: string, data: string, encoding: "base64" | "utf8"): Promise<string>;
        removeFile(storageDir: "cache" | "documents", path: string): Promise<unknown>;
        clearFolder(storageDir: "cache" | "documents", path: string): Promise<boolean>;
        getConstants: () => {
            DocumentsDirPath: string;
            CacheDirPath: string;
        };
        DocumentsDirPath: string;
    }

    export interface ClientInfoModule {
        getConstants(): {
            SentryAlphaBetaDsn: string
            SentryStaffDsn: string
            SentryDsn: string
            DeviceVendorID: string
            Manifest: string
            Build: string
            Version: string
            ReleaseChannel: string
            OTABuild: string
            Identifier: string
        }
    }
}

export interface InitConfig {
    baseUrl: string;
    forceUpdate: boolean;
    skipUpdate: boolean;
    bundlePath: string | null;
    safeMode: boolean;
}

interface LoaderConstants {
    WINTRY_DIR: string;
    DEFAULT_BASE_URL: string;
}

interface LoaderModule {
    functions: {
        [functionName: string]: number;
    };
    constants: {
        [constantName: string]: any;
    };
}

interface LoaderModules {
    [moduleName: string]: LoaderModule;
}

export interface LoaderPayload {
    bundle: {
        revision: string;
    };
    loader: {
        name: string;
        version: string;
        initConfig: InitConfig;
        constants: LoaderConstants;
        modules: LoaderModules;
    };
}