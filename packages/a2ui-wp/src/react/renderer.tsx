import { useEffect, useState } from '@wordpress/element';
import type { ReactNode } from 'react';
import { __experimentalVStack as VStack } from '@wordpress/components';
import { A2uiSurface } from '@a2ui/react';
import type {
	A2UIProcessor,
	ActionListener,
	Surface,
} from '../core/processor.js';

const readSurfaces = ( processor: A2UIProcessor ) =>
	Array.from( processor.surfaces.values() );

/**
 * The surfaces of a processor, kept up to date as they are created and
 * deleted.
 * @param processor The processor.
 */
export function useSurfaces( processor: A2UIProcessor ): Surface[] {
	const [ state, setState ] = useState( () => ( {
		processor,
		surfaces: readSurfaces( processor ),
	} ) );
	useEffect( () => {
		const sync = () =>
			setState( { processor, surfaces: readSurfaces( processor ) } );
		sync();
		return processor.onSurfacesChanged( sync );
	}, [ processor ] );
	// Until the effect has caught up with a new processor, the state still
	// holds the previous processor's surfaces: never return those.
	return state.processor === processor
		? state.surfaces
		: readSurfaces( processor );
}

const hasRootComponent = ( surface: Surface | undefined ) =>
	Boolean( surface?.componentsModel.has( surface.rootId ) );

/**
 * Whether a surface has its root component yet. The stream may define the
 * root after the surface, or after the components it contains.
 * @param surface The surface.
 */
function useHasRoot( surface: Surface | undefined ): boolean {
	const [ state, setState ] = useState( () => ( {
		surface,
		hasRoot: hasRootComponent( surface ),
	} ) );
	useEffect( () => {
		const sync = () =>
			setState( { surface, hasRoot: hasRootComponent( surface ) } );
		sync();
		if ( ! surface ) {
			return undefined;
		}
		const created = surface.componentsModel.onCreated.subscribe( sync );
		const deleted = surface.componentsModel.onDeleted.subscribe( sync );
		return () => {
			created.unsubscribe();
			deleted.unsubscribe();
		};
	}, [ surface ] );
	// As in useSurfaces(): the state may still describe the previous surface.
	return state.surface === surface
		? state.hasRoot
		: hasRootComponent( surface );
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

	if ( ! surface || ! hasRoot ) {
		return <>{ placeholder }</>;
	}

	return (
		<div
			className={ [ 'a2ui-wp-surface', className ]
				.filter( Boolean )
				.join( ' ' ) }
			data-surface-id={ surfaceId }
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
