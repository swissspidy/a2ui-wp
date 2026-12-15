/**
 * A thin wrapper around the reference A2UI implementation
 * (`@a2ui/web_core`). The protocol itself (message processing, version
 * routing, surfaces, the data model, data binding, expressions, renderer and
 * agent function calls, and the basic catalog functions) is upstream's, and
 * `@a2ui/react` renders it; this class only adds what the playground and
 * other hosts need on top:
 *
 * - the A2UI v1.0 basic catalog implemented with `@wordpress/components`,
 * - listeners for the surface list and for the messages the renderer sends
 *   to the agent,
 * - JSON Lines input that keeps going past bad lines.
 */

import type { ReactComponentImplementation } from '@a2ui/react';
import {
	Catalog,
	MessageProcessor,
	type CallAgentFunctionMessage,
	type FunctionImplementation,
	type OutboundActionMessage,
	type ProtocolVersion,
	type RendererCapabilities,
	type RendererErrorMessage,
	type RendererFunctionResponseMessage,
	type SurfaceModel,
} from '@a2ui/web_core/v1_0';
import { implementComponents, type View } from '../react/catalog/index.js';
import {
	BASIC_COMPONENTS,
	createBasicCatalogFunctions,
} from '@a2ui/web_core/catalogs/basic/v1';

/** The id of the A2UI v1.0 basic catalog. */
export const BASIC_CATALOG_ID =
	'https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json';

/** The A2UI protocol version this renderer speaks. */
export const PROTOCOL_VERSION: ProtocolVersion = '1.0';

export type Surface = SurfaceModel< ReactComponentImplementation >;

/** An `action` envelope. */
export type ActionMessage = OutboundActionMessage;

/**
 * A message the renderer sends to the agent: an `action`, an `error`, a
 * `callAgentFunction` request or a `rendererFunctionResponse`.
 */
export type RendererMessage =
	| ActionMessage
	| RendererErrorMessage
	| CallAgentFunctionMessage
	| RendererFunctionResponseMessage;

export interface CatalogOptions {
	/** Locale for the formatting functions. Defaults to the runtime's. */
	locale?: string;
	/** Extra renderer functions, or replacements for basic ones by name. */
	functions?: FunctionImplementation[];
	/**
	 * Extra components, or replacements for basic ones by name,
	 * built with `createWordPressComponent()` or `@a2ui/react`'s
	 * `createComponentImplementation()`.
	 */
	components?: ReactComponentImplementation[];
	/** Views to render basic catalog components with, by component name. */
	views?: Record< string, View >;
}

export interface ProcessorOptions extends CatalogOptions {
	/** Catalogs this renderer accepts. Defaults to the basic catalog. */
	catalogs?: Catalog< ReactComponentImplementation >[];
}

export type ActionListener = ( message: ActionMessage ) => void;
export type RendererMessageListener = ( message: RendererMessage ) => void;
export type SurfacesListener = () => void;

function byName< T extends { name: string } >(
	basic: T[],
	extra: T[] = []
): T[] {
	return [
		...new Map(
			[ ...basic, ...extra ].map( ( entry ) => [ entry.name, entry ] )
		).values(),
	];
}

/**
 * Builds the A2UI v1.0 basic catalog, rendered with `@wordpress/components`.
 * @param options Locale, and extra functions, components and views.
 */
export function createWordPressCatalog(
	options: CatalogOptions = {}
): Catalog< ReactComponentImplementation > {
	return new Catalog(
		BASIC_CATALOG_ID,
		PROTOCOL_VERSION,
		byName(
			implementComponents( BASIC_COMPONENTS, options.views ),
			options.components
		),
		byName(
			createBasicCatalogFunctions( { locale: options.locale } ),
			options.functions
		)
	);
}

function errorKey( error: {
	code?: string;
	message?: string;
	surfaceId?: string;
} ): string {
	return JSON.stringify( [ error.surfaceId, error.code, error.message ] );
}

export class A2UIProcessor {
	readonly inner: MessageProcessor< ReactComponentImplementation >;

	private readonly actionListeners = new Set< ActionListener >();
	private readonly rendererMessageListeners =
		new Set< RendererMessageListener >();
	private readonly surfaceErrorSubscriptions = new Map<
		string,
		() => void
	>();
	/** Surface errors waiting to see whether processing reports them too. */
	private readonly pendingSurfaceErrors = new Map<
		string,
		RendererMessage
	>();

	constructor( options: ProcessorOptions = {} ) {
		this.inner = new MessageProcessor(
			options.catalogs ?? [ createWordPressCatalog( options ) ],
			undefined,
			{
				version: PROTOCOL_VERSION,
				// Actions, processing errors, `callAgentFunction` requests and
				// `rendererFunctionResponse` replies, each in its envelope.
				outboundListener: ( message ) => {
					if ( 'error' in message ) {
						this.pendingSurfaceErrors.delete(
							errorKey( message.error )
						);
					}
					this.emitRendererMessage( message );
				},
				unifiedOutbound: true,
			}
		);
		this.inner.onSurfaceCreated( ( surface ) => {
			// Errors while rendering, such as a failing expression. Errors in
			// incoming messages reach this listener too, and right after it
			// the outbound listener, which reports them; so a surface error is
			// only sent once the current task has not reported it already.
			const subscription = surface.onError.subscribe( ( error ) => {
				const details = {
					code: error.code,
					message: error.message,
					surfaceId: error.surfaceId ?? surface.id,
				};
				const message = {
					version: PROTOCOL_VERSION,
					error: details,
				} as RendererMessage;
				const key = errorKey( details );
				this.pendingSurfaceErrors.set( key, message );
				queueMicrotask( () => {
					if ( this.pendingSurfaceErrors.get( key ) === message ) {
						this.pendingSurfaceErrors.delete( key );
						this.emitRendererMessage( message );
					}
				} );
			} );
			this.surfaceErrorSubscriptions.set( surface.id, () =>
				subscription.unsubscribe()
			);
		} );
		this.inner.onSurfaceDeleted( ( surfaceId ) => {
			this.surfaceErrorSubscriptions.get( surfaceId )?.();
			this.surfaceErrorSubscriptions.delete( surfaceId );
		} );
	}

	/**
	 * Listen for surfaces being created or deleted.
	 * @param listener Callback.
	 */
	onSurfacesChanged( listener: SurfacesListener ): () => void {
		const created = this.inner.onSurfaceCreated( () => listener() );
		const deleted = this.inner.onSurfaceDeleted( () => listener() );
		return () => {
			created.unsubscribe();
			deleted.unsubscribe();
		};
	}

	// -- Outbound messages ----------------------------------------------------

	/**
	 * Listen for `action` messages that should be sent to the agent.
	 * @param listener Callback.
	 */
	onAction( listener: ActionListener ): () => void {
		this.actionListeners.add( listener );
		return () => {
			this.actionListeners.delete( listener );
		};
	}

	/**
	 * Listen for every renderer → agent message: `action`, `error`,
	 * `callAgentFunction` and `rendererFunctionResponse`.
	 * @param listener Callback.
	 */
	onRendererMessage( listener: RendererMessageListener ): () => void {
		this.rendererMessageListeners.add( listener );
		return () => {
			this.rendererMessageListeners.delete( listener );
		};
	}

	private emitRendererMessage( message: RendererMessage ) {
		if ( 'action' in message ) {
			for ( const listener of this.actionListeners ) {
				listener( message );
			}
		}
		for ( const listener of this.rendererMessageListeners ) {
			listener( message );
		}
	}

	// -- Inbound messages -----------------------------------------------------

	/**
	 * Processes one message. Throws on invalid input.
	 * @param message A parsed agent → renderer message.
	 */
	processMessage( message: unknown ): void {
		this.processMessages( [ message ] );
	}

	/**
	 * Processes several messages. Throws on the first invalid one.
	 * @param messages Messages, or a wrapper object with a `messages` array.
	 */
	processMessages( messages: unknown[] | { messages: unknown[] } ): void {
		this.inner.processMessages( messages as never );
	}

	/**
	 * Processes a JSON Lines stream (one message per line). Invalid lines are
	 * collected and returned instead of thrown so a stream keeps flowing.
	 * @param text JSON Lines text.
	 */
	processJsonl( text: string ): Array< { line: number; error: Error } > {
		const errors: Array< { line: number; error: Error } > = [];
		text.split( /\r?\n/ ).forEach( ( raw, index ) => {
			const line = raw.trim();
			if ( ! line ) {
				return;
			}
			try {
				this.processMessage( JSON.parse( line ) );
			} catch ( error ) {
				errors.push( {
					line: index + 1,
					error:
						error instanceof Error
							? error
							: new Error( String( error ) ),
				} );
			}
		} );
		return errors;
	}

	// -- Rendering helpers ----------------------------------------------------

	get surfaces(): ReadonlyMap< string, Surface > {
		return this.inner.getSurfaces();
	}

	getSurface( surfaceId: string ): Surface | undefined {
		return this.inner.getSurface( surfaceId );
	}

	// -- Capabilities & data model exchange -----------------------------------

	/**
	 * The renderer capabilities the transport bindings send to the agent.
	 */
	getRendererCapabilities(): RendererCapabilities {
		return this.inner.getRendererCapabilities( {
			versions: [ PROTOCOL_VERSION ],
		} );
	}

	/**
	 * Data models of every surface created with `sendDataModel: true`.
	 */
	getRendererDataModel() {
		return this.inner.getRendererDataModel( PROTOCOL_VERSION );
	}
}
