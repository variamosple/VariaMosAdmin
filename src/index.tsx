import "bootstrap/dist/css/bootstrap.min.css";
// The Play font (latin subset only), served with the application rather than by Google
import "@fontsource/play/latin-400.css";
import "@fontsource/play/latin-700.css";
import React from "react";
import ReactDOM from "react-dom/client";

import "./index.css";
import "./shared/types/global.d.ts";
import App from "./app/App";
import { PageErrorBoundary } from "./shared/components/PageErrorBoundary";
import { reloadOnStaleFiles } from "./shared/infrastructure/StaleFilesReload";

reloadOnStaleFiles();

const container = document.getElementById("root");
if (!container) throw new Error("The page has no #root element.");
const root = ReactDOM.createRoot(container);
root.render(
  <React.StrictMode>
    <PageErrorBoundary>
      <App />
    </PageErrorBoundary>
  </React.StrictMode>,
);
