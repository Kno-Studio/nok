/**
 * Product name and data-folder name live here and nowhere else,
 * so a rename touches one file (see docs/architecture.md, "Name").
 */
export const PRODUCT_NAME = "Nok";

/** Folder under the user's home directory, and under each repo, that holds Nok data. */
export const DATA_DIR_NAME = ".nok";

/** Default localhost port for the daemon's WebSocket server. */
export const DAEMON_DEFAULT_PORT = 4317;

/** Bumped on any breaking change to the wire protocol. */
export const PROTOCOL_VERSION = 1;
