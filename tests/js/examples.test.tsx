import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render } from '@testing-library/react';
import {
	A2UIProcessor,
	A2UIRenderer,
	type RendererMessage,
} from '@swissspidy/a2ui-wp';
import { examples } from '../../src/admin/examples';

describe( 'playground examples', () => {
	let errors: ReturnType< typeof vi.spyOn >;
	beforeEach( () => {
		errors = vi.spyOn( console, 'error' );
	} );
	afterEach( () => {
		errors.mockRestore();
	} );

	it.each( examples.map( ( example ) => [ example.name, example ] ) )(
		'%s is A2UI v1.0 and renders without errors',
		async ( _name, example ) => {
			for ( const message of example.messages ) {
				expect( message ).toMatchObject( { version: '1.0' } );
			}
			const processor = new A2UIProcessor();
			const outbound: RendererMessage[] = [];
			processor.onRendererMessage( ( message ) =>
				outbound.push( message )
			);
			processor.processMessages( example.messages );

			const { container } = render(
				<A2UIRenderer processor={ processor } />
			);
			await act( async () => {} );

			for ( const surface of processor.surfaces.values() ) {
				expect( surface.componentsModel.has( surface.rootId ) ).toBe(
					true
				);
			}
			expect(
				container.querySelectorAll( '.a2ui-wp-surface' ).length
			).toBe( processor.surfaces.size );
			expect( container.textContent?.trim() ).not.toBe( '' );
			// No processing or rendering error was reported to the agent.
			expect( outbound.filter( ( m ) => 'error' in m ) ).toEqual( [] );
			expect( errors ).not.toHaveBeenCalled();
		}
	);
} );
