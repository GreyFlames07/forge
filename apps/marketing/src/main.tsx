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
// @forge:end
