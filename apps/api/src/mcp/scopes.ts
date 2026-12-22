export const SCOPE_NAMES = ['read', 'write'] as const;
export type ScopeName = (typeof SCOPE_NAMES)[number];
