# A2UI for WordPress

[![License](https://img.shields.io/github/license/swissspidy/a2ui-wp)](https://github.com/swissspidy/a2ui-wp/blob/main/LICENSE)

Renders agent-generated [A2UI](https://a2ui.org/) surfaces inside wp-admin with the WordPress component library. Proof of concept.

A2UI (Agent-to-User Interface) is a protocol that lets an agent describe a user interface as a flat, streamable JSON structure that the host renders with its own native components. This plugin is the "native components" half for WordPress: it takes A2UI v1.0 messages (v0.9.x streams are accepted too) and renders them with [`@wordpress/components`](https://github.com/WordPress/gutenberg/tree/trunk/packages/components), the same components wp-admin and the block editor use, so agent-generated UI looks and behaves like the rest of the admin.

## Quick Start

Install and activate the latest nightly build on your WordPress website, then open **Tools → A2UI**. Pick one of the bundled example streams, or paste your own, and click **Render all**. Everything the rendered UI would send back to an agent shows up in the log next to it.

If the site has an AI provider configured for the WordPress AI Client, **Ask the agent** builds a screen from a description instead, and answers the actions its buttons send.

[![Download latest nightly build](https://img.shields.io/badge/Download%20latest%20nightly-24282D?style=for-the-badge&logo=Files&logoColor=ffffff)](https://swissspidy.github.io/a2ui-wp/nightly.zip)

Note: Requires **WordPress 7.1+** and **PHP 8.0+**.

### Using WordPress Playground

Use [WordPress Playground](https://wordpress.org/playground/) to try this plugin directly in the browser, without installing it on your site:

[![Test on WordPress Playground](https://img.shields.io/badge/Test%20on%20WordPress%20Playground-3F57E1?style=for-the-badge&logo=WordPress&logoColor=ffffff)](https://playground.wordpress.net/?mode=seamless&blueprint-url=https://raw.githubusercontent.com/swissspidy/a2ui-wp/main/blueprints/playground.json)

## How it works

The plugin registers one admin page and one script. The renderer itself lives in [`packages/a2ui-wp`](./packages/a2ui-wp), which is also published to npm as [`@swissspidy/a2ui-wp`](https://www.npmjs.com/package/@swissspidy/a2ui-wp). The script contains three layers:

- `packages/a2ui-wp/src/core/` wraps [`@a2ui/web_core`](https://www.npmjs.com/package/@a2ui/web_core), the reference implementation of the A2UI renderer side. Message processing for v1.0 and v0.9.x, validation, the per-surface data model, data binding, the `${...}` expression syntax, the basic catalog's functions and the outgoing `action`, `error`, `callAgentFunction` and `rendererFunctionResponse` envelopes all come from there. The wrapper registers the WordPress catalogs, reports render-time expression errors back to the agent, and reads JSON Lines.
- `packages/a2ui-wp/src/react/` is the React layer, built on [`@a2ui/react`](https://www.npmjs.com/package/@a2ui/react), the official React renderer. Its `<A2uiSurface>` subscribes to the surface model, and its `createComponentImplementation()` binder resolves each component's dynamic properties, writes two-way bindings back to the data model, runs `@checks` and applies `@accessibility`. This package adds `<A2UIRenderer>` / `<A2UISurface>` for a whole processor, and the views that draw every basic catalog component with `@wordpress/components`.
- `src/admin/` is the playground page, with the example streams as hard-coded JSON.
- `inc/agent.php` is a small demo agent: a REST endpoint that asks the site's AI provider for A2UI messages.

The bundle is built with `@wordpress/scripts`, so `@wordpress/components`, `@wordpress/element` and `@wordpress/i18n` resolve to the copies WordPress already loads rather than being bundled. What ships is `@a2ui/web_core` (its Lit components are tree-shaken out), `@a2ui/react`, the WordPress views, and the playground.

### Component mapping

| A2UI (basic catalog v1.0) | `@wordpress/components` |
| --- | --- |
| `Text` (`body`, `caption`; Markdown headings, lists, emphasis and code; v0.9's `h1`–`h5`) | `Heading`, `Text`, lists in a `VStack` |
| `Image` (`icon`, `avatar`, `*Feature`, `header`) | `<img>` sized per variant |
| `Icon` | `Icon` with [`@wordpress/icons`](https://github.com/WordPress/gutenberg/tree/trunk/packages/icons) (see `packages/a2ui-wp/src/react/catalog/icons.ts` for the name map) |
| `Video` (with `posterUrl`), `AudioPlayer` | native `<video>` / `<audio>` |
| `Row`, `Column` | `HStack`, `VStack` (`justify` and `align` mapped to flexbox) |
| `List` (static or template children) | scrollable `VStack` / `HStack` |
| `Card` | `Card` + `CardBody` |
| `Tabs` | `TabPanel` |
| `Modal` | `Modal`, opened by a click on the `trigger` child |
| `Divider` | `Divider` |
| `Button` (`default`, `primary`, `borderless`) | `Button` (`secondary`, `primary`, `tertiary`); disabled while its `@checks` fail, with the failure as its description |
| `TextField` (`shortText`, `longText`, `number`, `obscured`) | `TextControl`, `TextareaControl` with `placeholder`; `@checks` (and v0.9's `validationRegexp`) shown once touched |
| `CheckBox` | `CheckboxControl` |
| `ChoicePicker` (`mutuallyExclusive` / `multipleSelection` × `checkbox` / `chips`, `filterable`) | `RadioControl`, `ToggleGroupControl`, `CheckboxControl` list, toggle `Button`s, plus `SearchControl` for filtering |
| `Slider` (`steps` for discrete values) | `RangeControl` |
| `DateTimeInput` | `DatePicker`, `TimePicker`, `DateTimePicker` inside a `Dropdown` |

Every component takes `weight`, which sets its flex grow inside a `Row` or `Column`, and `@accessibility`, which `@a2ui/react` applies as `aria-label`, `aria-description`, `aria-live` or `aria-hidden` on the component.

A2UI v1.0 dropped the `theme` parameter from `createSurface`. For v0.9.x surfaces it is still honoured where it maps onto the design system: `primaryColor` is applied through `--wp-admin-theme-color` and the `--wp-components-color-accent` variables on the surface wrapper, so buttons, focus rings and toggles pick it up.

### Using the renderer elsewhere

The `a2ui-wp-admin` script handle is registered on `init`, so another screen can enqueue it. To build your own screen, install [`@swissspidy/a2ui-wp`](./packages/a2ui-wp) from npm; it is what the playground itself uses:

```tsx
import { A2UIProcessor, A2UIRenderer } from '@swissspidy/a2ui-wp';

const processor = new A2UIProcessor();

// Feed it messages from whatever transport you use.
processor.processMessages( messagesFromTheAgent );

// Send actions, errors and function calls back to the agent.
processor.onRendererMessage( ( message ) => transport.send( message ) );

<A2UIRenderer processor={ processor } />;
```

`processor.getRendererCapabilities()` and `processor.getRendererDataModel()` give you the metadata the transport bindings ask for. Custom components are built with `createWordPressComponent()` (or `createComponentImplementation()` from `@a2ui/react`) and go through `new A2UIProcessor( { components } )`; `views` swaps the view of a basic catalog component, and `functions` adds renderer-side functions. See the [package README](./packages/a2ui-wp/README.md) for details.

## Architecture notes

**wp-admin is the host.** The plugin renders surfaces and produces `action` messages; the agent it ships is a demo. An external agent reaching a site through the WordPress MCP adapter is a different situation: those hosts speak MCP Apps (`ui://` resources rendered in an iframe), not A2UI, so A2UI payloads would be opaque to them. This renderer therefore serves in-admin agents first. The [A2UI and MCP Apps patterns](https://developers.googleblog.com/a2ui-and-mcp-apps/) leave room for a later bridge that wraps a surface rendered by this plugin as a `ui://` resource for external hosts.

**Streaming is optional.** A2UI is designed for progressive rendering over a stream, but nothing here needs it: `processMessages()` takes a complete array, which is what a REST round-trip returns. On typical WordPress hosting, where an agent runs in PHP and long-lived responses are awkward, a REST endpoint that returns the whole message list per turn is the pragmatic default. `processJsonl()` covers hosts that can stream. Out-of-order delivery works either way: components referenced before they are defined render nothing until they arrive, and nothing renders until the `root` component exists.

**The agent is a demo.** Each turn is one model call through the WordPress AI Client, with the A2UI basic catalog described in a system instruction ([`inc/agent-instructions.md`](./inc/agent-instructions.md)). The model has no tools and no access to the site's data: it builds screens from the request alone, and makes up sample data where it needs some. It shows the round trip, not a production agent.

## The agent

**Ask the agent** sends the request to `POST /wp-json/a2ui-wp/v1/agent`, which answers with a list of A2UI messages. The playground renders them. When a button in the result sends an event, the playground posts it back to the same endpoint, together with the original request, the messages so far and the data model, and applies the messages the agent answers with: usually a data model update and a changed component, such as a confirmation.

The endpoint is stateless and limited to users who can `manage_options`, since every request can cost money with the AI provider. Two filters change what it does:

- `a2ui_wp_agent_response` answers a request without the AI Client. Return a list of messages, or the JSON text of `{"messages": [...]}`, to plug in another agent. The end-to-end tests use it for a deterministic stub ([`tests/e2e/mu-plugins/stub-agent.php`](./tests/e2e/mu-plugins/stub-agent.php)).
- `a2ui_wp_agent_instructions` changes the system instruction, for example to describe a custom catalog.

## Status and known gaps

- Targets A2UI **v1.0**. Messages tagged `v0.9` and `v0.9.1` are accepted too, against the v0.9 basic catalog.
- `Text` renders a Markdown subset: headings, paragraphs, lists, emphasis, strikethrough and inline code. Links, images and raw HTML are not rendered.
- The demo agent does not answer `callAgentFunction` messages, so a function the renderer doesn't know fails after `@a2ui/web_core`'s timeout.
- `obscured` text fields are part of the data model sent with actions, like every other bound value.
- `Modal` opens on a click anywhere inside its `trigger`, so a trigger `Button` also fires its own action, matching the reference Lit renderer.
- `DateTimeInput` stores whatever the WordPress pickers emit (a local ISO-like string without a zone offset).
- The icon map covers the basic catalog's names with the closest `@wordpress/icons` equivalent; a few (`volume*`, `print`, `stop`) are approximations.
- Messages are validated by `@a2ui/web_core` against the basic catalog's schemas. Invalid messages and unknown component types are reported to the agent as `error` messages; missing references render nothing.
- The admin bundle is about 130 KB gzipped, most of it `zod` and `@a2ui/web_core`. Moving the React layer onto `@a2ui/react` added about 9 KB.

## What's next

- **Tools for the agent.** Give the model abilities from the WordPress Abilities API, so the screens it builds show the site's real posts, users and settings, and its actions change them.
- **Licensing.** Dual-licensing the plugin as Apache-2.0 or GPL-2.0-or-later, as the npm package already is under Apache-2.0, is in [#8](https://github.com/swissspidy/a2ui-wp/pull/8).
- **Graft.** [Graft](https://github.com/swissspidy/graft) compiles customizations into declarative UI builds for a host; A2UI is a candidate for that build format, with this renderer drawing it in wp-admin.

## License

GPL-2.0-or-later, like WordPress. See [`LICENSE`](./LICENSE).

The built JavaScript bundles [`@a2ui/web_core` and `@a2ui/react`](https://github.com/a2ui-project/a2ui), which are Apache-2.0 licensed. Apache-2.0 is compatible with version 3 of the GPL, so the built plugin is distributed under GPL-3.0-or-later terms, which GPL-2.0-or-later permits.
