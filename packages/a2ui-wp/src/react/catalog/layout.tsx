import { useId } from '@wordpress/element';
import type { CSSProperties } from 'react';
import {
	__experimentalHStack as HStack,
	__experimentalVStack as VStack,
	__experimentalDivider as WPDivider,
	Card as WPCard,
	CardBody,
	TabPanel,
} from '@wordpress/components';
import {
	getAccessibility,
	renderChild,
	renderChildren,
	type ChildRef,
	type ViewProps,
} from './shared.js';

type Justify =
	| 'start'
	| 'center'
	| 'end'
	| 'spaceBetween'
	| 'spaceAround'
	| 'spaceEvenly'
	| 'stretch';
type Align = 'start' | 'center' | 'end' | 'stretch';

const JUSTIFY: Record< Justify, CSSProperties[ 'justifyContent' ] > = {
	start: 'flex-start',
	center: 'center',
	end: 'flex-end',
	spaceBetween: 'space-between',
	spaceAround: 'space-around',
	spaceEvenly: 'space-evenly',
	stretch: 'stretch',
};

const ALIGN: Record< Align, CSSProperties[ 'alignItems' ] > = {
	start: 'flex-start',
	center: 'center',
	end: 'flex-end',
	stretch: 'stretch',
};

export interface RowProps {
	children?: ChildRef[];
	justify?: Justify;
	align?: Align;
}

export function Row( { props, buildChild }: ViewProps< RowProps > ) {
	return (
		<HStack
			className="a2ui-wp-row"
			spacing={ 3 }
			wrap
			justify={ JUSTIFY[ props.justify ?? 'start' ] }
			alignment={ ALIGN[ props.align ?? 'stretch' ] }
		>
			{ renderChildren( buildChild, props.children ) }
		</HStack>
	);
}

export type ColumnProps = RowProps;

export function Column( { props, buildChild }: ViewProps< ColumnProps > ) {
	return (
		<VStack
			className="a2ui-wp-column"
			spacing={ 3 }
			justify={ JUSTIFY[ props.justify ?? 'start' ] }
			alignment={ ALIGN[ props.align ?? 'stretch' ] }
		>
			{ renderChildren( buildChild, props.children ) }
		</VStack>
	);
}

export interface ListProps {
	children?: ChildRef[];
	direction?: 'vertical' | 'horizontal';
	align?: Align;
}

export function List( { props, buildChild }: ViewProps< ListProps > ) {
	const horizontal = props.direction === 'horizontal';
	const Stack = horizontal ? HStack : VStack;
	return (
		<div
			className={ `a2ui-wp-list is-${ horizontal ? 'horizontal' : 'vertical' }` }
			style={ {
				overflow: 'auto',
				maxHeight: horizontal ? undefined : '60vh',
			} }
		>
			<Stack
				spacing={ 3 }
				wrap={ false }
				alignment={ ALIGN[ props.align ?? 'stretch' ] }
				justify="flex-start"
			>
				{ renderChildren( buildChild, props.children ) }
			</Stack>
		</div>
	);
}

export interface CardProps {
	child?: ChildRef;
}

export function Card( { props, buildChild }: ViewProps< CardProps > ) {
	return (
		<WPCard className="a2ui-wp-card">
			<CardBody>{ renderChild( buildChild, props.child ) }</CardBody>
		</WPCard>
	);
}

export interface TabsProps {
	tabs?: Array< { title?: string; child?: ChildRef } >;
}

export function Tabs( { props, buildChild }: ViewProps< TabsProps > ) {
	const id = useId();
	const tabs = ( props.tabs ?? [] ).map( ( tab, index ) => ( {
		name: `${ id }-tab-${ index }`,
		title: tab.title ?? '',
		child: tab.child,
	} ) );
	if ( tabs.length === 0 ) {
		return null;
	}
	return (
		<TabPanel
			className="a2ui-wp-tabs"
			tabs={ tabs }
			aria-label={ getAccessibility( props ).label }
		>
			{ ( tab ) =>
				renderChild(
					buildChild,
					( tab as ( typeof tabs )[ number ] ).child
				)
			}
		</TabPanel>
	);
}

export interface DividerProps {
	axis?: 'horizontal' | 'vertical';
}

export function Divider( { props }: ViewProps< DividerProps > ) {
	return (
		<WPDivider orientation={ props.axis ?? 'horizontal' } margin={ 2 } />
	);
}
