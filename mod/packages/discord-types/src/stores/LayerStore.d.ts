import { FluxStore } from "..";

export class LayerStore extends FluxStore {
    hasLayers(): boolean;

    getLayers(): string[];
}
