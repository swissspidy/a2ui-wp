import { useEffect, useMemo, useState } from '@wordpress/element';
import type { CSSProperties, ReactNode } from 'react';
import { __experimentalVStack as VStack } from '@wordpress/components';
import { A2uiSurface } from '@a2ui/react';
import type {
	A2UIProcessor,
	ActionListener,
	Surface,
} from '../core/processor.js';

/**
 * Maps A2UI theme parameters onto the WordPress admin theme variables.
 *
 * A2UI v0.9.x surfaces carry a `theme` with a `primaryColor`; v1.0 dropped
 * `theme` from `createSurface`.
 *
 * @param theme Theme parameters of the surface.
 */
function themeStyle(
	theme: Record< string, unknown > | undefined
): CSSProperties | undefined {
	const primary =
		typeof theme?.primaryColor === 'string'
			? theme.primaryColor
			: undefined;
	if ( ! primary ) {
		return undefined;
	}
	return {
		'--wp-admin-theme-color': primary,
		'--wp-admin-theme-color--rgb': hexToRgb( primary ),
		'--wp-admin-theme-color-darker-10': primary,
		'--wp-admin-theme-color-darker-20': primary,
		'--wp-components-color-accent': primary,
		'--wp-components-color-accent-darker-10': primary,
		'--wp-components-color-accent-darker-20': primary,
	} as CSSProperties;
}

function hexToRgb( hex: string ): string | undefined {
	const match = /^#?([0-9a-f]{6})$/i.exec( hex.trim() );
	if ( ! match ) {
		return undefined;
	}
	const hexValue = match[ 1 ];
	const channel = ( offset: number ) =>
		parseInt( hexValue.slice( offset, offset + 2 ), 16 );
	return `${ channel( 0 ) }, ${ channel( 2 ) }, ${ channel( 4 ) }`;
}

/**
 * The surfaces of a processor, kept up to date as they are created and
 * deleted.
 * @param processor The processor.
 */
export function useSurfaces( processor: A2UIProcessor ): Surface[] {
	const read = () => Array.from( processor.surfaces.values() );
	const [ surfaces, setSurfaces ] = useState( read );
	useEffect( () => {
		const sync = () =>
			setSurfaces( Array.from( processor.surfaces.values() ) );
		sync();
		return processor.onSurfacesChanged( sync );
	}, [ processor ] );
	return surfaces;
}

/**
 * Whether a surface has its root component yet. The stream may define the
 * root after the surface, or after the components it contains.
 * @param surface The surface.
 */
function useHasRoot( surface: Surface | undefined ): boolean {
	const has = () => Boolean( surface?.componentsModel.has( surface.rootId ) );
	const [ hasRoot, setHasRoot ] = useState( has );
	useEffect( () => {
		if ( ! surface ) {
			setHasRoot( false );
			return undefined;
		}
		const sync = () =>
			setHasRoot( surface.componentsModel.has( surface.rootId ) );
		sync();
		const created = surface.componentsModel.onCreated.subscribe( sync );
		const deleted = surface.componentsModel.onDeleted.subscribe( sync );
		return () => {
			created.unsubscribe();
			deleted.unsubscribe();
		};
	}, [ surface ] );
	return hasRoot;
}

export interface A2UISurfaceProps {
	processor: A2UIProcessor;
	surfaceId: string;
	/** Rendered while the surface has no `root` component yet. */
	placeholder?: ReactNode;
	className?: string;
}

/**
 * Renders a single surface.
 *
 * @param props Component props.
 */
export function A2UISurface( props: A2UISurfaceProps ) {
	const { processor, surfaceId, placeholder = null, className } = props;
	const surfaces = useSurfaces( processor );
	const surface = surfaces.find( ( item ) => item.id === surfaceId );
	const hasRoot = useHasRoot( surface );
	const style = useMemo(
		() =>
			themeStyle(
				surface?.theme as Record< string, unknown > | undefined
			),
		[ surface ]
	);

	if ( ! surface || ! hasRoot ) {
		return <>{ placeholder }</>;
	}

	return (
		<div
			className={ [ 'a2ui-wp-surface', className ]
				.filter( Boolean )
				.join( ' ' ) }
			data-surface-id={ surfaceId }
			data-protocol-version={ surface.protocolVersion }
			style={ style }
		>
			<A2uiSurface surface={ surface } />
		</div>
	);
}

export interface A2UIRendererProps {
	processor: A2UIProcessor;
	/** Called with every `action` message the user triggers. */
	onAction?: ActionListener;
	/** Rendered when there are no surfaces. */
	emptyState?: ReactNode;
}

/**
 * Renders every surface the processor knows about, stacked vertically.
 *
 * @param props Component props.
 */
export function A2UIRenderer( props: A2UIRendererProps ) {
	const { processor, onAction, emptyState = null } = props;
	const surfaces = useSurfaces( processor );

	useEffect( () => {
		if ( ! onAction ) {
			return undefined;
		}
		return processor.onAction( onAction );
	}, [ processor, onAction ] );

	if ( surfaces.length === 0 ) {
		return <>{ emptyState }</>;
	}

	return (
		<VStack spacing={ 4 } className="a2ui-wp-surfaces">
			{ surfaces.map( ( surface ) => (
				<A2UISurface
					key={ surface.id }
					processor={ processor }
					surfaceId={ surface.id }
				/>
			) ) }
		</VStack>
	);
}
