export function chunk<T>(itemds: readonly T[], size: number): T[][] {
    if(size < 1) throw new RangeError('chunk size must be at least 1');
    const chunks: T[][] = [];
    for(let i = 0; i < itemds.length; i += size) {
        chunks.push(itemds.slice(i, i + size));
    }
    return chunks;
}
