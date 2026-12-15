/**
 * Glue between `@a2ui/react` and the WordPress component views.
 *
 * Every view is a plain React component. `@a2ui/react`'s generic binder
 * resolves its props before it renders: dynamic values arrive as plain
 * values with a setter (`value` and `setValue`), actions as functions, child
 * lists as ids or template instances, and checks as `isValid` and
 * `validationErrors`. Its host element applies `@accessibility`.
 */

import { Fragment, forwardRef } from '@wordpress/element';
import type { ComponentType, ReactNode } from 'react';
import { __experimentalText as WPText } from '@wordpress/components';
import {
	createComponentImplementation,
	type ReactA2uiComponentProps,
	type ReactComponentImplementation,
} from '@a2ui/react';
import type { ComponentApi } from '@a2ui/web_core/v1_0';

/** A reference to a child: a component id, or an instance of a template. */
export type ChildRef = string | { id: string; basePath?: string };

/** What the binder adds to the props of a component with checks. */
export interface Validation {
	isValid?: boolean;
	validationErrors?: string[];
	validationResults?: Array< {
		valid: boolean;
		message: string;
		code?: string;
		severity: 'error' | 'warning' | 'info';
	} >;
}

/** Resolved accessibility attributes. The host element applies them. */
export interface ResolvedAccessibility {
	label?: string;
	description?: string;
	live?: 'off' | 'polite' | 'assertive';
	hidden?: boolean;
}

/** Props of a component in every catalog. */
export interface CommonProps {
	/** Flex grow factor inside a `Row` or `Column`. */
	weight?: number;
	accessibility?: ResolvedAccessibility;
	'@accessibility'?: ResolvedAccessibility;
}

/** What a WordPress view receives. */
export type ViewProps< P > = ReactA2uiComponentProps< P & CommonProps >;

export type View< P = any > = ComponentType< ViewProps< P > >;

/**
 * Renders a child reference.
 * @param buildChild The binder's child builder.
 * @param child      The child.
 */
export function renderChild(
	buildChild: ViewProps< unknown >[ 'buildChild' ],
	child: ChildRef | undefined
): ReactNode {
	if ( child === undefined || child === null ) {
		return null;
	}
	return typeof child === 'string'
		? buildChild( child )
		: buildChild( child.id, child.basePath );
}

/**
 * Renders a resolved child list.
 * @param buildChild The binder's child builder.
 * @param children   Child ids or template instances.
 */
export function renderChildren(
	buildChild: ViewProps< unknown >[ 'buildChild' ],
	children: ChildRef[] | undefined
): ReactNode[] {
	return ( Array.isArray( children ) ? children : [] ).map(
		( child, index ) => (
			<Fragment
				key={
					typeof child === 'string'
						? child
						: `${ child.id }@${ child.basePath ?? index }`
				}
			>
				{ renderChild( buildChild, child ) }
			</Fragment>
		)
	);
}

/**
 * The resolved accessibility attributes of a component.
 * @param props Resolved props.
 */
export function getAccessibility( props: CommonProps ): ResolvedAccessibility {
	return props[ '@accessibility' ] ?? props.accessibility ?? {};
}

/**
 * A bound value as display text. The binder passes data model values through
 * unchanged, so a `DynamicString` can arrive as a number, a boolean or an
 * object.
 * @param value Resolved value.
 */
export function toText( value: unknown ): string {
	if ( value === undefined || value === null ) {
		return '';
	}
	if ( typeof value === 'string' ) {
		return value;
	}
	if ( typeof value === 'object' ) {
		try {
			return JSON.stringify( value );
		} catch {
			return '';
		}
	}
	return String( value );
}

/**
 * Shows the messages of failed checks. Pass the binder's
 * `validationErrorsRef` as `ref`, so the input is described by them.
 */
export const ErrorText = forwardRef<
	HTMLElement,
	{
		/** Messages of checks that failed. */
		messages: string[] | undefined;
	}
>( function ErrorTextView( { messages }, ref ) {
	if ( ! messages || messages.length === 0 ) {
		return null;
	}
	return (
		<WPText
			ref={ ref }
			className="a2ui-wp-error"
			isDestructive
			size="small"
			as="p"
			style={ { margin: 0 } }
		>
			{ messages.join( ' ' ) }
		</WPText>
	);
} );

/**
 * Turns a view into a catalog entry for a component API: the binder
 * resolves the API's props, and a `weight` wraps the view in a flex item.
 * @param api  The component API, from a basic catalog or your own.
 * @param view The React view.
 */
export function createWordPressComponent(
	api: ComponentApi,
	view: View
): ReactComponentImplementation {
	const ViewComponent = view;
	return createComponentImplementation( api, ( viewProps ) => {
		const { weight } = viewProps.props as CommonProps;
		const rendered = (
			<ViewComponent { ...( viewProps as ViewProps< any > ) } />
		);
		if ( typeof weight === 'number' && weight > 0 ) {
			return (
				<div
					className="a2ui-wp-weighted"
					style={ { flex: `${ weight } 1 0`, minWidth: 0 } }
				>
					{ rendered }
				</div>
			);
		}
		return rendered;
	} );
}
