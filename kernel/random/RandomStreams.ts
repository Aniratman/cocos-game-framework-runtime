import { SeededRandom } from './SeededRandom';

export class RandomStreams {
    public constructor(private readonly seed: number) {}

    public fork(domain: string): SeededRandom {
        return new SeededRandom((this.seed ^ hashString(domain)) >>> 0);
    }
}

function hashString(value: string): number {
    let hash = 0x811c9dc5;

    for (let index = 0; index < value.length; index += 1) {
        hash ^= value.charCodeAt(index);
        hash = Math.imul(hash, 0x01000193);
    }

    return hash >>> 0;
}
