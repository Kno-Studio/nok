import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { initWindowButtons } from "./lib/window-buttons";
import "./styles/index.css";

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element");

initWindowButtons();
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
