---
'@swissspidy/a2ui-wp': minor
---

Target A2UI v1.0 only, and render surfaces with the official `@a2ui/react` binder.

- Messages tagged `1.0` are processed against the v1.0 basic catalog: `@path` / `@call`, `@checks`, `@accessibility`, `@index()`, inline `components` and `dataModel` in `createSurface`, `weight`, `TextField.placeholder`, `Slider.steps`, `Video.posterUrl`, and renderer and agent functions.
- `Text` renders a Markdown subset: headings, paragraphs, lists, emphasis, strikethrough and inline code.
- Invalid messages, unknown component types and render-time expression errors are sent to the agent as `error` messages through `onRendererMessage()`, together with `callAgentFunction` and `rendererFunctionResponse` messages.
- **Breaking:** the React layer is now `@a2ui/react`. The hooks (`useDynamicString()`, `useBoundValue()`, `useChecks()`, `useAction()` and the rest), the context hooks, `<A2UINode>`, `<A2UIChildren>`, `wordPressCatalog`, `createCatalog()` and the `catalog` prop are removed. Build components with `createWordPressComponent()` or `createComponentImplementation()` and pass them as `new A2UIProcessor( { components } )`, or replace basic views with `views`.
- **Breaking:** `processor.subscribe()`, `getVersion()`, `createScope()`, `setValue()` and `dispatchAction()` are removed; use `onSurfacesChanged()` or `useSurfaces()` for the surface list, and the surface model for changes inside a surface: `dataModel.subscribe()` for data, `componentsModel.onCreated` / `onDeleted` for components added or removed, and each component's `onUpdated` for property changes (subscribe on every existing component and on each one `onCreated` reports later).
- **Breaking:** A2UI v0.9 and v0.9.1 are no longer supported: their messages are rejected with an `error` message, and the v0.9 `theme`, `h1`–`h5` text variants and `validationRegexp` are gone. `BASIC_CATALOG_IDS`, `DEFAULT_PROTOCOL_VERSION` and `createBasicCatalogs()` are replaced by `BASIC_CATALOG_ID`, `PROTOCOL_VERSION` and `createWordPressCatalog()`.
- **Breaking:** `onClientMessage()`, `getClientCapabilities()`, `getClientDataModel()` and `ClientMessage` are renamed to `onRendererMessage()`, `getRendererCapabilities()`, `getRendererDataModel()` and `RendererMessage`, the A2UI v1.0 names.
- `react-dom` is now a peer dependency, and `@a2ui/web_core` is updated to 0.18.
