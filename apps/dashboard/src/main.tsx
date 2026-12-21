import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./style.css";
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
// @forge:code
// id: dashboard_workbench_main
// name: Dashboard Workbench Main
// description: Expose the package entry point and initialize its declared application or public
//   API.
// component: component:dashboard_workbench
// verification:
//   required: []
//   additional:
//   - type: system.happy
//     environment: live
//   exceptions:
//   - type: unit.happy
//     reason: This bootstrap delegates DOM mounting to React with no independent domain algorithm
//       or callable input contract. The actual built application entrypoint is exercised by the
//       connected browser journey.
//     owner: Forge maintainers
//     review_condition: The bootstrap gains independent parsing, validation or recovery logic.
//   - type: unit.negative
//     reason: This bootstrap delegates DOM mounting to React with no independent domain algorithm
//       or callable input contract. The actual built application entrypoint is exercised by the
//       connected browser journey.
//     owner: Forge maintainers
//     review_condition: The bootstrap gains independent parsing, validation or recovery logic.
// @forge:end
