---
'@swissspidy/a2ui-wp': minor
---

Target A2UI v1.0 and render surfaces with the official `@a2ui/react` binder.

- Messages tagged `1.0` are processed against the v1.0 basic catalog: `@path` / `@call`, `@checks`, `@accessibility`, `@index()`, inline `components` and `dataModel` in `createSurface`, `weight`, `TextField.placeholder`, `Slider.steps`, `Video.posterUrl`, and renderer and agent functions. v0.9 and v0.9.1 surfaces still render against the v0.9 basic catalog.
- `Text` renders a Markdown subset: headings, paragraphs, lists, emphasis, strikethrough and inline code.
- Invalid messages, unknown component types and render-time expression errors are sent to the agent as `error` messages through `onRendererMessage()`, together with `callAgentFunction` and `rendererFunctionResponse` messages.
- **Breaking:** the React layer is now `@a2ui/react`. The hooks (`useDynamicString()`, `useBoundValue()`, `useChecks()`, `useAction()` and the rest), the context hooks, `<A2UINode>`, `<A2UIChildren>`, `wordPressCatalog`, `createCatalog()` and the `catalog` prop are removed. Build components with `createWordPressComponent()` or `createComponentImplementation()` and pass them as `new A2UIProcessor( { components } )`, or replace basic views with `views`.
- **Breaking:** `processor.subscribe()`, `getVersion()`, `createScope()`, `setValue()` and `dispatchAction()` are removed; use `onSurfacesChanged()` or `useSurfaces()`. `createBasicCatalogs()` is now `createWordPressCatalogs()`.
- `onClientMessage()`, `getClientCapabilities()` and `getClientDataModel()` are deprecated in favour of `onRendererMessage()`, `getRendererCapabilities()` and `getRendererDataModel()`.
- `react-dom` is now a peer dependency, and `@a2ui/web_core` is updated to 0.18.
