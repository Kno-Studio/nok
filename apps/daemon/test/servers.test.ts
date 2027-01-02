import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { createServer as createTcp } from "node:net";
import { expect, it } from "vitest";
import { createServerList, probeHttp } from "../src/servers/list.ts";
import { readFolders, readListeners } from "../src/servers/lsof.ts";

it("reads what lsof prints", () => {
  const out = "p12\nf10\nn*:3000\nf11\nn*:3000\np40\nf6\nn127.0.0.1:6379\nf7\nn[::1]:6380\n";
  expect(readListeners(out)).toEqual([
    { pid: 12, port: 3000 },
    { pid: 40, port: 6379 },
    { pid: 40, port: 6380 },
  ]);
  expect(readFolders("p12\nfcwd\nn/dev/shop web\np40\nfcwd\nn/\n")).toEqual(
    new Map([
      [12, "/dev/shop web"],
      [40, "/"],
    ]),
  );
});

it("keeps the web servers of these repos, and says whose copy each is", async () => {
  const probed: number[] = [];
  const list = createServerList({
    find: async () => [
      { pid: 1, port: 5173, cwd: "/dev/shop-web/apps/site" },
      { pid: 2, port: 5174, cwd: "/dev/shop-web/.trees/fix" },
      { pid: 3, port: 5432, cwd: "/dev/shop-web" },
      { pid: 4, port: 3000, cwd: "/dev/shop-web-old" },
    ],
    probe: async (port) => {
      probed.push(port);
      return port === 5432 ? null : { title: "Shop" };
    },
  });
  const places = [
    { name: "shop-web", path: "/dev/shop-web/.trees/fix", elsewhere: false },
    { name: "shop-web", path: "/dev/shop-web", elsewhere: true },
  ];
  const servers = await list(places);
  expect(servers.map((s) => [s.port, s.elsewhere])).toEqual([
    [5173, true],
    [5174, false],
  ]);
  await list(places);
  expect(probed.sort()).toEqual([5173, 5174, 5432]);
});

it("tells a web server from anything else", async () => {
  const web = createServer((_req, res) => {
    res.setHeader("content-type", "text/html");
    res.end("<title>Salt &amp; Co</title>");
  }).listen(0);
  const other = createTcp((socket) => socket.end("-ERR\r\n")).listen(0);
  const port = (s: typeof web | typeof other) => (s.address() as AddressInfo).port;
  expect(await probeHttp(port(web))).toEqual({ title: "Salt & Co" });
  expect(await probeHttp(port(other))).toBeNull();
  web.close();
  other.close();
});
