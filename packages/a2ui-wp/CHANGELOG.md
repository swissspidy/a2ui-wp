# @swissspidy/a2ui-wp

## 0.4.0

### Minor Changes

- [#39](https://github.com/swissspidy/a2ui-wp/pull/39) [`9c03ac5`](https://github.com/swissspidy/a2ui-wp/commit/9c03ac54e9ed58318fbf21afc7e6e0b7d0af9d61) Thanks [@dependabot](https://github.com/apps/dependabot)! - Requires `@a2ui/web_core` 0.19 (was 0.18) and `@a2ui/react` 0.17.3. Apps that build catalogs with web_core themselves must move to 0.19 too, so both resolve to one copy.

## 0.3.0

### Minor Changes

- [#34](https://github.com/swissspidy/a2ui-wp/pull/34) [`97d097c`](https://github.com/swissspidy/a2ui-wp/commit/97d097cf9386936d96594464a9bca2ffbeefdd35) Thanks [@swissspidy](https://github.com/swissspidy)! - Target A2UI v1.0 only, and render surfaces with the official `@a2ui/react` binder.

  - Messages tagged `1.0` are processed against the v1.0 basic catalog: `@path` / `@call`, `@checks`, `@accessibility`, `@index()`, inline `components` and `dataModel` in `createSurface`, `weight`, `TextField.placeholder`, `Slider.steps`, `Video.posterUrl`, and renderer and agent functions.
  - `Text` renders a Markdown subset: headings, paragraphs, lists, emphasis, strikethrough and inline code.
  - Invalid messages, unknown component types and render-time expression errors are sent to the agent as `error` messages through `onRendererMessage()`, together with `callAgentFunction` and `rendererFunctionResponse` messages.
  - **Breaking:** the React layer is now `@a2ui/react`. The hooks (`useDynamicString()`, `useBoundValue()`, `useChecks()`, `useAction()` and the rest), the context hooks, `<A2UINode>`, `<A2UIChildren>`, `wordPressCatalog`, `createCatalog()` and the `catalog` prop are removed. Build components with `createWordPressComponent()` or `createComponentImplementation()` and pass them as `new A2UIProcessor( { components } )`, or replace basic views with `views`.
  - **Breaking:** `processor.subscribe()`, `getVersion()`, `createScope()`, `setValue()` and `dispatchAction()` are removed; use `onSurfacesChanged()` or `useSurfaces()` for the surface list, and the surface model for changes inside a surface: `dataModel.subscribe()` for data, `componentsModel.onCreated` / `onDeleted` for components added or removed, and each component's `onUpdated` for property changes (subscribe on every existing component and on each one `onCreated` reports later).
  - **Breaking:** A2UI v0.9 and v0.9.1 are no longer supported: their messages are rejected with an `error` message, and the v0.9 `theme`, `h1`–`h5` text variants and `validationRegexp` are gone. `BASIC_CATALOG_IDS`, `DEFAULT_PROTOCOL_VERSION` and `createBasicCatalogs()` are replaced by `BASIC_CATALOG_ID`, `PROTOCOL_VERSION` and `createWordPressCatalog()`.
  - **Breaking:** `onClientMessage()`, `getClientCapabilities()`, `getClientDataModel()` and `ClientMessage` are renamed to `onRendererMessage()`, `getRendererCapabilities()`, `getRendererDataModel()` and `RendererMessage`, the A2UI v1.0 names.
  - `react-dom` is now a peer dependency, and `@a2ui/web_core` is updated to 0.18.

### Patch Changes

- [#24](https://github.com/swissspidy/a2ui-wp/pull/24) [`3e35a8b`](https://github.com/swissspidy/a2ui-wp/commit/3e35a8b4f5a1c9e39ce14daa78157024cfe5d314) Thanks [@dependabot](https://github.com/apps/dependabot)! - Peer ranges now also allow `@wordpress/components` 44–45 and `@wordpress/icons` 20–21. The `notifications` icon falls back to the plain bell on `@wordpress/icons` 21, which dropped `bellUnread`.

## 0.2.0

### Minor Changes

- [#21](https://github.com/swissspidy/a2ui-wp/pull/21) [`172cb2f`](https://github.com/swissspidy/a2ui-wp/commit/172cb2ff9bacedb2fa62261f7fa720a886e82acd) Thanks [@swissspidy](https://github.com/swissspidy)! - Requires `@a2ui/web_core` 0.14 (was 0.12). Apps that build catalogs with web_core themselves must move to 0.14 too, so both resolve to one copy. Peer ranges now also allow `@wordpress/components` 42–43, `@wordpress/element` 9–10, `@wordpress/i18n` 7 and `@wordpress/icons` 18–19.

## 0.1.1

### Patch Changes

- [#12](https://github.com/swissspidy/a2ui-wp/pull/12) [`1c5496b`](https://github.com/swissspidy/a2ui-wp/commit/1c5496b18bd8fbe2124db3bbd1cf71abcf0495c9) Thanks [@swissspidy](https://github.com/swissspidy)! - Ship `dist/`: 0.1.0 was published without its build. The package now builds before every pack or publish (`prepack`).

- [#12](https://github.com/swissspidy/a2ui-wp/pull/12) [`1c5496b`](https://github.com/swissspidy/a2ui-wp/commit/1c5496b18bd8fbe2124db3bbd1cf71abcf0495c9) Thanks [@swissspidy](https://github.com/swissspidy)! - Label long text fields: `TextareaControl` labels its own instance id, so the `id` a2ui-wp passed reached the textarea but not its label.
