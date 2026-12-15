import { describe, expect, it } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { z } from 'zod';
import { CommonSchemas } from '@a2ui/web_core/v1_0';
import {
	A2UIProcessor,
	A2UIRenderer,
	BASIC_CATALOG_ID,
	createWordPressComponent,
	useSurfaces,
	type ActionMessage,
	type ViewProps,
} from '@swissspidy/a2ui-wp';

/** Lets `@a2ui/react` flush the updates its signals schedule. */
const settle = () => act( async () => {} );

async function setup() {
	const processor = new A2UIProcessor();
	const actions: ActionMessage[] = [];
	processor.onAction( ( message ) => actions.push( message ) );
	processor.processMessages( [
		{
			version: '1.0',
			createSurface: { surfaceId: 's', catalogId: BASIC_CATALOG_ID },
		},
		{
			version: '1.0',
			updateComponents: {
				surfaceId: 's',
				components: [
					{
						id: 'root',
						component: 'Column',
						children: [
							'title',
							'list',
							'field',
							'echo',
							'submit',
						],
					},
					{
						id: 'title',
						component: 'Text',
						text: {
							'@call': 'formatString',
							args: { value: '## Hello ${/user}' },
						},
					},
					{
						id: 'list',
						component: 'List',
						children: { path: '/items', componentId: 'item' },
					},
					{
						id: 'item',
						component: 'Text',
						text: {
							'@call': 'formatString',
							args: { value: '#${@index()} ${name}' },
						},
					},
					{
						id: 'field',
						component: 'TextField',
						label: 'Name',
						placeholder: 'Your name',
						value: { '@path': '/user' },
						'@checks': [
							{
								condition: {
									'@call': 'required',
									args: { value: { '@path': '/user' } },
								},
								message: 'Name required',
							},
						],
					},
					{
						id: 'echo',
						component: 'Text',
						variant: 'caption',
						'@accessibility': { live: 'polite' },
						text: {
							'@call': 'formatString',
							args: { value: 'Echo: **${/user}**' },
						},
					},
					{ id: 'submitLabel', component: 'Text', text: 'Submit' },
					{
						id: 'submit',
						component: 'Button',
						child: 'submitLabel',
						'@checks': [
							{
								condition: {
									'@call': 'required',
									args: { value: { '@path': '/user' } },
								},
							},
						],
						action: {
							event: {
								name: 'submit',
								context: { user: { '@path': '/user' } },
							},
						},
					},
				],
			},
		},
		{
			version: '1.0',
			updateDataModel: {
				surfaceId: 's',
				path: '/',
				value: {
					user: 'Ada',
					items: [ { name: 'One' }, { name: 'Two' } ],
				},
			},
		},
	] );
	const view = render( <A2UIRenderer processor={ processor } /> );
	await settle();
	return { processor, actions, ...view };
}

describe( 'A2UIRenderer', () => {
	it( 'renders a v1.0 surface with WordPress components', async () => {
		const { container } = await setup();
		expect( screen.getByRole( 'heading', { level: 2 } ).textContent ).toBe(
			'Hello Ada'
		);
		// Template children, with `@index` relative to the list.
		expect( screen.getByText( '#0 One' ) ).toBeTruthy();
		expect( screen.getByText( '#1 Two' ) ).toBeTruthy();
		const field = screen.getByLabelText( 'Name' ) as HTMLInputElement;
		expect( field.value ).toBe( 'Ada' );
		expect( field.placeholder ).toBe( 'Your name' );
		// Markdown is rendered as elements, not HTML.
		expect( container.querySelector( 'strong' )?.textContent ).toBe(
			'Ada'
		);
		// `@accessibility` is applied by the `@a2ui/react` host element.
		expect(
			container.querySelector( '[aria-live="polite"]' )
		).toBeTruthy();
	} );

	it( 'two-way binds inputs and re-renders on data model updates', async () => {
		const { processor } = await setup();
		fireEvent.change( screen.getByLabelText( 'Name' ), {
			target: { value: 'Grace' },
		} );
		await settle();
		expect( processor.getSurface( 's' )?.dataModel.get( '/user' ) ).toBe(
			'Grace'
		);
		expect(
			screen.getByText( 'Grace', { selector: 'strong' } )
		).toBeTruthy();

		processor.processMessage( {
			version: '1.0',
			updateDataModel: {
				surfaceId: 's',
				path: '/items/2',
				value: { name: 'Three' },
			},
		} );
		await settle();
		expect( screen.getByText( '#2 Three' ) ).toBeTruthy();
	} );

	it( 'dispatches actions and shows and enforces checks', async () => {
		const { actions } = await setup();
		fireEvent.click( screen.getByRole( 'button', { name: /Submit/ } ) );
		await settle();
		expect( actions ).toHaveLength( 1 );
		expect( actions[ 0 ] ).toMatchObject( {
			version: '1.0',
			action: {
				name: 'submit',
				sourceComponentId: 'submit',
				context: { user: 'Ada' },
			},
		} );

		fireEvent.change( screen.getByLabelText( 'Name' ), {
			target: { value: '' },
		} );
		await settle();
		const field = screen.getByLabelText( 'Name' );
		expect( field.getAttribute( 'aria-invalid' ) ).toBe( 'true' );
		expect( screen.getByText( 'Name required' ) ).toBeTruthy();
		expect(
			screen
				.getByRole( 'button', { name: /Submit/ } )
				.getAttribute( 'aria-disabled' )
		).toBe( 'true' );
	} );

	it( 'renders bound values that are not strings', async () => {
		const processor = new A2UIProcessor();
		processor.processMessage( {
			version: '1.0',
			createSurface: {
				surfaceId: 's',
				catalogId: BASIC_CATALOG_ID,
				components: [
					{
						id: 'root',
						component: 'Column',
						children: [ 'count', 'pick' ],
					},
					{
						id: 'count',
						component: 'Text',
						text: { '@path': '/count' },
					},
					{
						id: 'pick',
						component: 'ChoicePicker',
						label: 'Pick',
						filterable: true,
						value: { '@path': '/picked' },
						options: [
							{ label: { '@path': '/count' }, value: 'a' },
							{ label: 'Other', value: 'b' },
						],
					},
				],
				dataModel: { count: 42, picked: [] },
			},
		} );
		const { container } = render(
			<A2UIRenderer processor={ processor } />
		);
		await settle();
		expect( screen.getAllByText( '42' ) ).toHaveLength( 2 );
		fireEvent.change(
			container.querySelector( 'input[type="search"]' ) as Element,
			{ target: { value: '4' } }
		);
		await settle();
		expect( screen.queryByText( 'Other' ) ).toBeNull();
	} );

	it( 'renders custom components grafted onto the binder', async () => {
		const BadgeApi = {
			name: 'Badge',
			schema: z.object( {
				label: CommonSchemas.DynamicString,
			} ),
		};
		const Badge = createWordPressComponent(
			BadgeApi,
			( { props }: ViewProps< { label?: string } > ) => (
				<mark>{ props.label }</mark>
			)
		);
		const processor = new A2UIProcessor( { components: [ Badge ] } );
		processor.processMessage( {
			version: '1.0',
			createSurface: {
				surfaceId: 's',
				catalogId: BASIC_CATALOG_ID,
				components: [
					{
						id: 'root',
						component: 'Badge',
						label: { '@path': '/l' },
					},
				],
				dataModel: { l: 'New' },
			},
		} );
		const { container } = render(
			<A2UIRenderer processor={ processor } />
		);
		await settle();
		expect( container.querySelector( 'mark' )?.textContent ).toBe( 'New' );
	} );

	it( 'renders nothing for a surface without a root and removes deleted surfaces', async () => {
		const processor = new A2UIProcessor();
		processor.processMessage( {
			version: '1.0',
			createSurface: { surfaceId: 's', catalogId: BASIC_CATALOG_ID },
		} );
		const { container } = render(
			<A2UIRenderer processor={ processor } emptyState={ <p>empty</p> } />
		);
		await settle();
		expect( container.querySelector( '.a2ui-wp-surface' ) ).toBeNull();

		act( () => {
			processor.processMessage( {
				version: '1.0',
				updateComponents: {
					surfaceId: 's',
					components: [
						{ id: 'root', component: 'Text', text: 'Arrived' },
					],
				},
			} );
		} );
		await settle();
		expect( screen.getByText( 'Arrived' ) ).toBeTruthy();

		act( () => {
			processor.processMessage( {
				version: '1.0',
				deleteSurface: { surfaceId: 's' },
			} );
		} );
		await settle();
		expect( screen.getByText( 'empty' ) ).toBeTruthy();
	} );
	it( 'never renders the surfaces of a processor it no longer has', async () => {
		const withSurface = ( id: string ) => {
			const created = new A2UIProcessor();
			created.processMessage( {
				version: '1.0',
				createSurface: {
					surfaceId: id,
					catalogId: BASIC_CATALOG_ID,
					components: [
						{ id: 'root', component: 'Text', text: `Text ${ id }` },
					],
				},
			} );
			return created;
		};
		const first = withSurface( 'first' );
		const second = withSurface( 'second' );

		// Every render must show the surfaces of the processor it was given.
		const seen: Array< [ string, string[] ] > = [];
		function Probe( { processor }: { processor: A2UIProcessor } ) {
			const ids = useSurfaces( processor ).map( ( item ) => item.id );
			seen.push( [ processor === first ? 'first' : 'second', ids ] );
			return null;
		}
		const probe = render( <Probe processor={ first } /> );
		probe.rerender( <Probe processor={ second } /> );
		expect( seen.length ).toBeGreaterThan( 1 );
		for ( const [ owner, ids ] of seen ) {
			expect( ids ).toEqual( [ owner ] );
		}

		const renderer = render( <A2UIRenderer processor={ first } /> );
		await settle();
		expect( screen.getByText( 'Text first' ) ).toBeTruthy();
		renderer.rerender( <A2UIRenderer processor={ second } /> );
		await settle();
		expect( screen.queryByText( 'Text first' ) ).toBeNull();
		expect( screen.getByText( 'Text second' ) ).toBeTruthy();
	} );
} );
