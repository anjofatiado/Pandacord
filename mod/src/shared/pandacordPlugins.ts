// Built-in PandaCord plugins have their own source directory, like Equicord plugins.
export function isPandacordPlugin(folderName?: string): boolean {
    return folderName?.startsWith("src/pandacordplugins/") ?? false;
}
