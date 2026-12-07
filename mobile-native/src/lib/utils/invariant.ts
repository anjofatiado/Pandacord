export default function invariant(
    condition: any,
    message?: string | (() => string),
): asserts condition {
    if (condition) return;

    const resolvedMessage: string | undefined = typeof message === "function" ? message() : message;
    const prefix = "[Invariant Violation]";
    const value = resolvedMessage ? `${prefix}: ${resolvedMessage}` : prefix;

    throw new Error(value);
}
