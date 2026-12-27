import React from "react";
import ReactDOM from "react-dom/client";
import "./index.css";
import Root from "./Root";
import { StartupBoundary } from "./components/StartupBoundary";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <StartupBoundary><Root /></StartupBoundary>
  </React.StrictMode>
);
