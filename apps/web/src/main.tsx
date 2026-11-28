import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./readability.css";
import "./styles.css";
import { isAndroid, installNativeLifecycle } from "./native";
void installNativeLifecycle().catch(() => console.error('Native lifecycle initialization failed'));
const client = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: true } },
});
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={client}>
    <App />
  </QueryClientProvider>,
);
if (
  import.meta.env.PROD &&
  !isAndroid &&
  location.protocol !== "file:" &&
  "serviceWorker" in navigator
)
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(console.error);
  });
