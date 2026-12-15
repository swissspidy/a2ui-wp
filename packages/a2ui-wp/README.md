# @swissspidy/a2ui-wp

Render [A2UI](https://a2ui.org/) surfaces with the WordPress component library.

A2UI lets an AI agent describe a user interface as JSON that the host renders with its own native components. This package is a renderer for WordPress: it processes A2UI v1.0 messages with [`@a2ui/web_core`](https://www.npmjs.com/package/@a2ui/web_core), renders surfaces with the official [`@a2ui/react`](https://www.npmjs.com/package/@a2ui/react) binder, and draws every component of the basic catalog with `@wordpress/components`, so agent-generated UI looks like the rest of wp-admin and the block editor.

## Installation

```sh
npm install @swissspidy/a2ui-wp
```

`@wordpress/components`, `@wordpress/element`, `@wordpress/i18n`, `@wordpress/icons`, `react` and `react-dom` are peer dependencies. In a plugin built with `@wordpress/scripts`, the WordPress packages and React come from WordPress at runtime.

## Usage

```tsx
import { A2UIProcessor, A2UIRenderer } from '@swissspidy/a2ui-wp';

const processor = new A2UIProcessor();

// Send actions, errors and function calls back to the agent. Register this
// before processing, so errors about the first messages reach the agent too.
processor.onRendererMessage( ( message ) => transport.send( message ) );

// Feed it messages from whatever transport you use. An invalid message
// throws after its `error` has been sent.
processor.processMessages( messagesFromTheAgent );

<A2UIRenderer processor={ processor } />;
```

- `processor.processJsonl( text )` reads a JSON Lines stream and returns the lines it could not process instead of throwing.
- `processor.onAction()` only receives `action` messages; `onRendererMessage()` also receives `error`, `callAgentFunction` and `rendererFunctionResponse` messages, which an agent needs to see too.
- `processor.getRendererCapabilities()` and `processor.getRendererDataModel()` return the metadata the transport bindings ask for.
- `<A2UISurface processor={ processor } surfaceId="…" />` renders a single surface, and `useSurfaces( processor )` returns the current ones.

`A2UIProcessor` needs no DOM, so it also runs headless, for example in Node. It does load React and the WordPress views, which build its default catalog.

## Custom components

Components are built on the `@a2ui/react` binder: describe the properties with a zod schema, using `CommonSchemas` from `@a2ui/web_core/v1_0` for dynamic values, and write a view that receives them resolved. `createWordPressComponent()` is `createComponentImplementation()` plus support for `weight`:

```tsx
import { z } from 'zod';
import { CommonSchemas } from '@a2ui/web_core/v1_0';
import { A2UIProcessor, createWordPressComponent } from '@swissspidy/a2ui-wp';

const Badge = createWordPressComponent(
	{ name: 'Badge', schema: z.object( { label: CommonSchemas.DynamicString } ) },
	( { props } ) => <mark>{ props.label }</mark>
);

const processor = new A2UIProcessor( { components: [ Badge ] } );
```

A view gets `props` (dynamic values resolved, a setter such as `setValue` for every two-way binding, actions as functions, `isValid` and `validationErrors` from `@checks`), `buildChild( id, basePath? )` to render children (`renderChild()` and `renderChildren()` handle both static and template children), and `accessibilityRef` / `validationErrorsRef` to tell the binder where `@accessibility` and error descriptions belong.

`views` replaces the view of a basic catalog component, for example `new A2UIProcessor( { views: { Text: MyText } } )`, and `functions` adds renderer-side functions built with `createFunctionImplementation()` from `@a2ui/web_core/v1_0`. To combine the WordPress catalog with others, pass `createWordPressCatalog( options )` and your own `Catalog`s as `catalogs`.

## Migrating from 0.2

0.3 supports A2UI v1.0 only, and replaces this package's own React layer with `@a2ui/react`. The surface model is now subscribed to by `<A2uiSurface>` from `@a2ui/react`, so the change counter and `useSyncExternalStore` store, the scope context and the hooks are gone.

| 0.2 | 0.3 |
| --- | --- |
| Catalog components as `( { id, props } ) => …` with `useDynamicString()`, `useBoundValue()`, `useChecks()`, `useAction()`, `useAccessibility()` and the other hooks | `createWordPressComponent( api, view )`: the binder resolves the props, injects setters and runs the checks |
| `<A2UINode>`, `<A2UIChildren>` | `buildChild()`, or `renderChild()` / `renderChildren()` |
| `wordPressCatalog`, `createCatalog()`, `<A2UIRenderer catalog={ … }>` | `new A2UIProcessor( { components, views } )` |
| `createBasicCatalogs()`, `BASIC_CATALOG_IDS`, `DEFAULT_PROTOCOL_VERSION` | `createWordPressCatalog()`, `BASIC_CATALOG_ID`, `PROTOCOL_VERSION` |
| `useProcessor()`, `useSurface()`, `useScopePath()`, `useCatalog()`, `useResolveScope()` | Not needed: the binder passes the surface context to each view |
| `processor.subscribe()`, `processor.getVersion()` | For surfaces being created and deleted: `processor.onSurfacesChanged()`, or `useSurfaces()`. For changes inside a surface: `surface.dataModel.subscribe( path, … )` for data, `surface.componentsModel.onCreated` / `onDeleted` for components added or removed, and each component's `onUpdated` for property changes: subscribe to it on every existing component, and on each component `onCreated` reports later. `<A2UISurface>` needs neither. |
| `processor.setValue()`, `processor.dispatchAction()`, `processor.createScope()` | `setValue` / action props in the view, or the `@a2ui/web_core` surface model |
| `onClientMessage()`, `getClientCapabilities()`, `getClientDataModel()`, `ClientMessage` | `onRendererMessage()`, `getRendererCapabilities()`, `getRendererDataModel()`, `RendererMessage` |
| `theme.primaryColor` on the surface | Removed: A2UI v1.0 has no `theme` |

v0.9 messages are rejected with an `error` message, so agents have to emit v1.0. See the [A2UI v1.0 specification](https://a2ui.org/): `@path` and `@call` instead of `path` and `call`, `@checks` and `@accessibility`, Markdown headings in `Text` instead of `h1`–`h5`, and no hyphens in component ids.

## License

Apache-2.0
