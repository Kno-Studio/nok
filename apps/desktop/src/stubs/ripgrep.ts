// Replaces @vscode/ripgrep in the bundle, whose import-time lookup fails outside node_modules.
// The desktop main passes the copied binary to the daemon instead.
export const rgPath = "rg";
