import { DAEMON_DEFAULT_PORT, PRODUCT_NAME } from "@nok/contracts";
import { startServer } from "./server.ts";

const port = Number(process.env.NOK_PORT ?? DAEMON_DEFAULT_PORT);
const server = await startServer({ port });
console.log(`${PRODUCT_NAME} daemon listening on ws://127.0.0.1:${server.port}`);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    void server.close().then(() => process.exit(0));
  });
}
