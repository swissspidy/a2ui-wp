import type { ReactComponentImplementation } from '@a2ui/react';
import type { ComponentApi } from '@a2ui/web_core/v1_0';
import { AudioPlayer, Icon, Image, Text, Video } from './content.js';
import {
	Button,
	CheckBox,
	ChoicePicker,
	DateTimeInput,
	Modal,
	Slider,
	TextField,
} from './inputs.js';
import { Card, Column, Divider, List, Row, Tabs } from './layout.js';
import { createWordPressComponent, type View } from './shared.js';

/** The WordPress view of every basic catalog component, by component name. */
export const wordPressViews: Record< string, View > = {
	Text,
	Image,
	Icon,
	Video,
	AudioPlayer,
	Row,
	Column,
	List,
	Card,
	Tabs,
	Modal,
	Divider,
	Button,
	TextField,
	CheckBox,
	ChoicePicker,
	Slider,
	DateTimeInput,
};

/**
 * Implementations already built, so every processor shares them: each one
 * registers a custom element for its host, named after the component.
 */
const implementations = new WeakMap<
	ComponentApi,
	Map< View, ReactComponentImplementation >
>();

function implement( api: ComponentApi, view: View ) {
	let byView = implementations.get( api );
	if ( ! byView ) {
		byView = new Map();
		implementations.set( api, byView );
	}
	let implementation = byView.get( view );
	if ( ! implementation ) {
		implementation = createWordPressComponent( api, view );
		byView.set( view, implementation );
	}
	return implementation;
}

/**
 * Implements component APIs with the WordPress views of the same name.
 * @param apis  Component APIs, such as a basic catalog's `BASIC_COMPONENTS`.
 * @param views Views to use in place of the default ones, by component name.
 */
export function implementComponents(
	apis: readonly ComponentApi[],
	views: Record< string, View > = {}
): ReactComponentImplementation[] {
	const all = { ...wordPressViews, ...views };
	return apis.flatMap( ( api ) => {
		const view = all[ api.name ];
		return view ? [ implement( api, view ) ] : [];
	} );
}

export {
	createWordPressComponent,
	renderChild,
	renderChildren,
	getAccessibility,
	ErrorText,
	toText,
	type ChildRef,
	type CommonProps,
	type ResolvedAccessibility,
	type Validation,
	type View,
	type ViewProps,
} from './shared.js';
export { SUPPORTED_ICON_NAMES, getWordPressIcon } from './icons.js';
export * from './content.js';
export * from './inputs.js';
export * from './layout.js';
