import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

const SHOP = (frame: string) => `<!doctype html><title>Shop</title>
<style>#menu{display:none} #more:hover #menu{display:block} .box{width:80px;height:40px;border:1px solid}</style>
<meta name="viewport" content="width=device-width">
<h1>Shop</h1><p id="screen"></p>
<button id="buy">Buy</button> <button id="ask">Delete</button> <button id="tell">Tell</button>
<button id="late">Load</button> <button id="pick">Choose a file</button>
<label><input type="checkbox" id="gift" style="position:absolute;opacity:0;width:0;height:0">Gift wrap</label>
<div id="more" tabindex="0" role="button">More<div id="menu">Secret menu</div></div>
<form id="find"><input name="q" placeholder="Search" value="old"></form>
<input type="date" aria-label="Day"> <select aria-label="Size"><option>Small<option>Large</select>
<div contenteditable="true" aria-label="Note">before</div>
<input type="file" id="file" aria-label="Photo"><input type="file" id="hidden" hidden>
<div class="box" draggable="true" role="button" id="card">Card</div>
<div class="box" role="button" id="done">Done</div>
<div style="position:relative"><button>Under</button><div style="position:absolute;inset:0;background:#fff">Cookie notice</div></div>
<iframe src="${frame}/pay" width="300" height="80" style="border:3px solid;padding:5px"></iframe>
<iframe srcdoc="<button>Inline</button>" width="200" height="60"></iframe>
<button id="ping">Ping</button>
<button id="signin">Sign in</button> <a href="/help" target="_blank">Help</a>
<ul id="log"></ul><div style="height:2000px"></div><p>The end</p>
<script>
const log = (t) => { const li = document.createElement("li"); li.textContent = t; document.getElementById("log").append(li); };
const on = (id, type, run) => document.getElementById(id).addEventListener(type, run);
on("buy", "click", (e) => log("bought, real " + e.isTrusted));
on("buy", "dblclick", () => log("bought twice"));
on("buy", "contextmenu", (e) => { e.preventDefault(); log("right-clicked"); });
on("ask", "click", () => log("deleted: " + confirm("Delete it?")));
on("tell", "click", () => { alert("Hello"); log("told"); });
on("late", "click", () => setTimeout(() => log("Loaded at last"), 900));
on("signin", "click", () => open("/signin", "signin", "width=400,height=500"));
addEventListener("message", (e) => log("signed in as " + e.data));
on("pick", "click", () => document.getElementById("hidden").click());
for (const id of ["hidden", "file"]) on(id, "change", (e) => log(id + " has " + e.target.files[0].name));
on("gift", "change", (e) => log("gift " + e.target.checked));
on("find", "submit", (e) => { e.preventDefault(); log("searched for " + e.target.q.value); });
on("card", "dragstart", (e) => e.dataTransfer.setData("text/plain", "card"));
on("done", "dragover", (e) => e.preventDefault());
on("done", "drop", (e) => { e.preventDefault(); log("dropped " + e.dataTransfer.getData("text/plain")); });
on("ping", "click", () => { console.warn("careful"); fetch("/api/cart?token=abc&page=2").then((r) => r.json()).then((c) => log("cart of " + c.items)); fetch("/api/missing"); fetch("http://127.0.0.1:1/").catch(() => {}); });
addEventListener("keydown", (e) => { if (e.key === "k" && (e.metaKey || e.ctrlKey)) log("shortcut"); });
const dark = matchMedia("(prefers-color-scheme: dark)");
const tell = () => { document.getElementById("screen").textContent = innerWidth + " wide, " + (dark.matches ? "dark" : "light"); };
tell(); addEventListener("resize", tell); dark.addEventListener("change", tell);
addEventListener("scroll", () => { if (scrollY > 1000) document.title = "Scrolled"; });
</script>`;

const PAY = `<!doctype html><button onclick="this.textContent='Paid, real '+event.isTrusted">Pay</button>`;

const SIGN_IN = `<!doctype html><title>Sign in</title>
<button onclick="opener.postMessage('ada','*');window.close()">Continue as Ada</button>`;

/** A page with the things that are hard to use by script alone. */
export async function serveSite(at = 0) {
  const server = createServer((req, res) => {
    const port = (server.address() as AddressInfo).port;
    res.setHeader("content-type", "text/html");
    // Another host is another site, so Chromium gives its frame a process of its own.
    if (req.url?.startsWith("/api/")) {
      res.statusCode = req.url.startsWith("/api/cart") ? 200 : 404;
      res.setHeader("content-type", "application/json");
      return res.end('{"items":3}');
    }
    const others: Record<string, string> = {
      "/pay": PAY,
      "/signin": SIGN_IN,
      "/help": "<!doctype html><title>Help</title><h1>Help</h1>",
    };
    res.end(others[req.url ?? ""] ?? SHOP(`http://127.0.0.1:${port}`));
  });
  await new Promise<void>((done) => server.listen(at, done));
  const { port } = server.address() as AddressInfo;
  return { url: `http://localhost:${port}/`, close: () => server.close() };
}
