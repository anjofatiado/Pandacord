import { extname } from 'node:path';

export function packageManagerCommand(manager, node = process.execPath) {
    if (/^\.(?:cjs|mjs|js)$/i.test(extname(manager))) {
        return { executable: node, args: [manager] };
    }
    return { executable: manager, args: [] };
}
