import { describe, expect, it, vi } from 'vitest';
import {
	A2UIProcessor,
	BASIC_CATALOG_ID,
	type ActionMessage,
	type RendererMessage,
} from '@swissspidy/a2ui-wp';

const create = ( surfaceId = 's1' ) => ( {
	version: '1.0',
	createSurface: {
		surfaceId,
		catalogId: BASIC_CATALOG_ID,
		sendDataModel: true,
	},
} );

describe( 'A2UIProcessor', () => {
	it( 'notifies about surfaces being created and deleted', () => {
		const processor = new A2UIProcessor();
		const listener = vi.fn();
		processor.onSurfacesChanged( listener );

		processor.processMessages( [
			create(),
			{
				version: '1.0',
				updateComponents: {
					surfaceId: 's1',
					components: [
						{ id: 'root', component: 'Text', text: 'hi' },
					],
				},
			},
			{
				version: '1.0',
				updateDataModel: { surfaceId: 's1', path: '/a/b', value: 1 },
			},
		] );
		const surface = processor.getSurface( 's1' );
		expect( surface?.protocolVersion ).toBe( '1.0' );
		expect( surface?.componentsModel.get( 'root' )?.type ).toBe( 'Text' );
		expect( surface?.dataModel.get( '/a/b' ) ).toBe( 1 );
		expect( listener ).toHaveBeenCalledTimes( 1 );

		processor.processMessage( {
			version: '1.0',
			deleteSurface: { surfaceId: 's1' },
		} );
		expect( processor.getSurface( 's1' ) ).toBeUndefined();
		expect( listener ).toHaveBeenCalledTimes( 2 );
	} );

	it( 'creates a surface with its components and data in one message', () => {
		const processor = new A2UIProcessor();
		processor.processMessage( {
			version: '1.0',
			createSurface: {
				surfaceId: 'inline',
				catalogId: BASIC_CATALOG_ID,
				components: [
					{ id: 'root', component: 'Text', text: { '@path': '/t' } },
				],
				dataModel: { t: 'hello' },
			},
		} );
		const surface = processor.getSurface( 'inline' );
		expect( surface?.componentsModel.has( 'root' ) ).toBe( true );
		expect( surface?.dataModel.get( '/t' ) ).toBe( 'hello' );
	} );

	it( 'rejects invalid v1.0 messages and reports them to the agent', () => {
		const processor = new A2UIProcessor();
		const messages: RendererMessage[] = [];
		processor.onRendererMessage( ( message ) => messages.push( message ) );

		expect( () =>
			processor.processMessage( {
				version: '1.0',
				updateComponents: { surfaceId: 'nope', components: [] },
			} )
		).toThrow();
		processor.processMessage( create() );
		// Surface ids are unique per session.
		expect( () => processor.processMessage( create() ) ).toThrow();
		// Component ids must be UAX #31 identifiers.
		expect( () =>
			processor.processMessage( {
				version: '1.0',
				updateComponents: {
					surfaceId: 's1',
					components: [
						{ id: 'not-an-identifier', component: 'Divider' },
					],
				},
			} )
		).toThrow( /UAX #31/ );
		// v1.0 headings are Markdown; the h1–h5 variants are gone.
		expect( () =>
			processor.processMessage( {
				version: '1.0',
				updateComponents: {
					surfaceId: 's1',
					components: [
						{
							id: 'root',
							component: 'Text',
							variant: 'h2',
							text: 'x',
						},
					],
				},
			} )
		).toThrow();

		expect( messages.length ).toBeGreaterThanOrEqual( 4 );
		for ( const message of messages ) {
			expect( message ).toMatchObject( {
				version: '1.0',
				error: { code: expect.any( String ) },
			} );
		}
	} );

	it( 'processes JSON Lines and collects errors without stopping', () => {
		const processor = new A2UIProcessor();
		const errors = processor.processJsonl(
			[
				JSON.stringify( create() ),
				'not json',
				'',
				JSON.stringify( {
					version: '1.0',
					updateDataModel: {
						surfaceId: 's1',
						path: '/',
						value: { ok: true },
					},
				} ),
			].join( '\n' )
		);
		expect( errors ).toHaveLength( 1 );
		expect( errors[ 0 ].line ).toBe( 2 );
		expect( processor.getSurface( 's1' )?.dataModel.get( '/ok' ) ).toBe(
			true
		);
	} );

	it( 'reports each processing error once', () => {
		const processor = new A2UIProcessor();
		const messages: RendererMessage[] = [];
		processor.onRendererMessage( ( message ) => messages.push( message ) );
		processor.processMessage( create() );
		expect( () =>
			processor.processMessage( {
				version: '1.0',
				updateComponents: {
					surfaceId: 's1',
					components: [
						{
							id: 'root',
							component: 'Text',
							text: 'x',
							variant: 'h2',
						},
					],
				},
			} )
		).toThrow();
		return vi.waitFor( () =>
			expect(
				messages.filter( ( message ) => 'error' in message )
			).toHaveLength( 1 )
		);
	} );

	it( 'reports errors raised while rendering', async () => {
		const processor = new A2UIProcessor();
		const messages: RendererMessage[] = [];
		processor.onRendererMessage( ( message ) => messages.push( message ) );
		processor.processMessage( create() );
		await processor.getSurface( 's1' )?.dispatchError( {
			code: 'EXPRESSION_ERROR',
			message: 'Boom',
		} );
		await Promise.resolve();
		expect( messages ).toEqual( [
			{
				version: '1.0',
				error: {
					code: 'EXPRESSION_ERROR',
					message: 'Boom',
					surfaceId: 's1',
				},
			},
		] );
	} );

	it( 'rejects A2UI v0.9 messages', () => {
		const processor = new A2UIProcessor();
		const messages: RendererMessage[] = [];
		processor.onRendererMessage( ( message ) => messages.push( message ) );
		const process = () =>
			processor.processMessage( {
				version: 'v0.9.1',
				createSurface: {
					surfaceId: 'old',
					catalogId:
						'https://a2ui.org/specification/v0_9_1/catalogs/basic/catalog.json',
				},
			} );
		try {
			process();
		} catch {
			// Reported to the agent below as well.
		}
		expect( processor.getSurface( 'old' ) ).toBeUndefined();
		expect( messages ).toContainEqual(
			expect.objectContaining( { error: expect.any( Object ) } )
		);
	} );

	it( 'describes its capabilities for A2UI v1.0', () => {
		const capabilities = new A2UIProcessor().getRendererCapabilities();
		expect( Object.keys( capabilities ) ).toEqual( [ '1.0' ] );
		expect( capabilities ).toMatchObject( {
			'1.0': { supportedCatalogIds: [ BASIC_CATALOG_ID ] },
		} );
	} );

	it( 'exposes the renderer data model', () => {
		const processor = new A2UIProcessor();
		processor.processMessages( [
			create(),
			{
				version: '1.0',
				createSurface: { surfaceId: 's2', catalogId: BASIC_CATALOG_ID },
			},
			{
				version: '1.0',
				updateDataModel: {
					surfaceId: 's1',
					path: '/',
					value: { a: 1 },
				},
			},
		] );
		expect( processor.getRendererDataModel() ).toEqual( {
			version: '1.0',
			surfaces: { s1: { a: 1 } },
		} );
	} );

	it( 'answers renderer function calls from the agent', () => {
		const processor = new A2UIProcessor();
		const messages: RendererMessage[] = [];
		processor.onRendererMessage( ( message ) => messages.push( message ) );
		processor.processMessage( {
			version: '1.0',
			callRendererFunction: {
				functionCallId: 'c1',
				callFunction: {
					'@call': 'formatNumber',
					catalogId: BASIC_CATALOG_ID,
					args: { value: 1 },
				},
			},
		} );
		return vi.waitFor( () =>
			expect( messages ).toContainEqual( {
				version: '1.0',
				rendererFunctionResponse: {
					functionCallId: 'c1',
					// The basic catalog's functions are renderer-only.
					error: expect.objectContaining( {
						code: 'INVALID_FUNCTION_CALL',
					} ),
				},
			} )
		);
	} );

	it( 'routes actions to action listeners and renderer listeners', () => {
		const processor = new A2UIProcessor();
		const actions: ActionMessage[] = [];
		const messages: RendererMessage[] = [];
		processor.onAction( ( message ) => actions.push( message ) );
		processor.onRendererMessage( ( message ) => messages.push( message ) );
		processor.processMessage( create() );
		processor
			.getSurface( 's1' )
			?.dispatchAction( { name: 'pick', context: { a: 1 } }, 'btn' );
		return vi.waitFor( () => {
			expect( actions ).toHaveLength( 1 );
			expect( actions[ 0 ] ).toMatchObject( {
				version: '1.0',
				action: {
					name: 'pick',
					surfaceId: 's1',
					sourceComponentId: 'btn',
					context: { a: 1 },
				},
			} );
			expect( messages ).toEqual( actions );
		} );
	} );
} );
