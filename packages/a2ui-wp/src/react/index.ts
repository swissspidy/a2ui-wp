export {
	A2UIRenderer,
	A2UISurface,
	useSurfaces,
	type A2UIRendererProps,
	type A2UISurfaceProps,
} from './renderer.js';
export {
	wordPressViews,
	implementComponents,
	createWordPressComponent,
	renderChild,
	renderChildren,
	getAccessibility,
	ErrorText,
	toText,
	SUPPORTED_ICON_NAMES,
	getWordPressIcon,
	type ChildRef,
	type CommonProps,
	type ResolvedAccessibility,
	type Validation,
	type View,
	type ViewProps,
} from './catalog/index.js';
export {
	parseMarkdownBlocks,
	renderInlineMarkdown,
	type MarkdownBlock,
} from './markdown.js';
// The binder API that custom components are built on.
export {
	createComponentImplementation,
	type ReactComponentImplementation,
	type ReactA2uiComponentProps,
} from '@a2ui/react';
