import React from "react";
import ReactDOM from "react-dom/client";
import {
  createBrowserRouter,
  createRoutesFromElements,
  RouterProvider,
} from "react-router-dom";
import App, { pageRoutes } from "./App";
import "./index.css";
const router = createBrowserRouter(
  [{ element: <App />, children: createRoutesFromElements(pageRoutes) }],
  { basename: import.meta.env.BASE_URL },
);

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <RouterProvider router={router} />
  </React.StrictMode>,
);
// @forge:code
// id: commercial_site_main
// name: Commercial Site Main
// description: Expose the package entry point and initialize its declared application or public
//   API.
// component: component:commercial_site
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
