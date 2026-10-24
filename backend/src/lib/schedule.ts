//email i is sent at startTime + i * delayMs
export function computeSendTimes(
    start: Date,
    count: number,
    delayMs: number,
): Date[] {
    return Array.from(
        {length: count},
        (_, i) => new Date(start.getTime() + i * delayMs),
    );
}
