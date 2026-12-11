import React from "react";
import ReactDOM from "react-dom/client";

import App from "./components/App";
import { AppThemeProvider } from "./theme/AppThemeProvider";

import "react-json-view-lite/dist/index.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
        <AppThemeProvider>
            <App />
        </AppThemeProvider>
    </React.StrictMode>
);
