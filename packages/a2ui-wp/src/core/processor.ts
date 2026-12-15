/**
 * A thin wrapper around the reference A2UI implementation
 * (`@a2ui/web_core`). The protocol itself (message processing, version
 * routing, surfaces, the data model, data binding, expressions, renderer and
 * agent function calls, and the basic catalog functions) is upstream's, and
 * `@a2ui/react` renders it; this class only adds what the playground and
 * other hosts need on top:
 *
 * - the basic catalog implemented with `@wordpress/components`, for A2UI
 *   v1.0 and for v0.9 / v0.9.1 surfaces,
 * - listeners for the surface list and for the messages the renderer sends
 *   to the agent,
 * - JSON Lines input that keeps going past bad lines.
 */

import type { ReactComponentImplementation } from '@a2ui/react';
import {
	Catalog,
	MessageProcessor,
	isCatalogVersionCompatible,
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
	BASIC_COMPONENTS as V10_BASIC_COMPONENTS,
	createBasicCatalogFunctions as createV10BasicCatalogFunctions,
} from '@a2ui/web_core/catalogs/basic/v1';
import {
	BASIC_COMPONENTS as V09_BASIC_COMPONENTS,
	createBasicCatalogFunctions as createV09BasicCatalogFunctions,
} from '@a2ui/web_core/v0_9/basic_catalog';

/** The id of the A2UI v1.0 basic catalog. */
export const BASIC_CATALOG_ID =
	'https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json';

/** The ids the v0.9 and v0.9.1 basic catalog was published under. */
export const LEGACY_BASIC_CATALOG_IDS = [
	'https://a2ui.org/specification/v0_9/catalogs/basic/catalog.json',
	'https://a2ui.org/specification/v0_9_1/catalogs/basic/catalog.json',
];

/** Every id the basic catalog is accepted under, newest first. */
export const BASIC_CATALOG_IDS = [
	BASIC_CATALOG_ID,
	...LEGACY_BASIC_CATALOG_IDS,
];

/** The protocol version this renderer speaks by default. */
export const DEFAULT_PROTOCOL_VERSION = '1.0';

/** Protocol versions the default catalogs accept. */
export const SUPPORTED_PROTOCOL_VERSIONS: ProtocolVersion[] = [
	'1.0',
	'v0.9.1',
	'v0.9',
];

export type Surface = SurfaceModel< ReactComponentImplementation >;

/** An `action` envelope, for a v1.0 surface or a v0.9.x one. */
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

/** @deprecated Use `RendererMessage`, the A2UI v1.0 name. */
export type ClientMessage = RendererMessage;

export interface CatalogOptions {
	/** Locale for the formatting functions. Defaults to the runtime's. */
	locale?: string;
	/** Extra renderer functions, or replacements for basic ones by name. */
	functions?: FunctionImplementation[];
	/**
	 * Extra A2UI v1.0 components, or replacements for basic ones by name,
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
/** @deprecated Use `RendererMessageListener`. */
export type ClientMessageListener = RendererMessageListener;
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
 * Builds the basic catalog, rendered with `@wordpress/components`, under
 * every id it is published as: the v1.0 catalog first, then the v0.9 and
 * v0.9.1 ones for older agents.
 * @param options Locale, and extra functions, components and views.
 */
export function createWordPressCatalogs(
	options: CatalogOptions = {}
): Catalog< ReactComponentImplementation >[] {
	const v10 = new Catalog(
		BASIC_CATALOG_ID,
		'1.0',
		byName(
			implementComponents( V10_BASIC_COMPONENTS, options.views ),
			options.components
		),
		byName(
			createV10BasicCatalogFunctions( { locale: options.locale } ),
			options.functions
		)
	);
	const v09Components = implementComponents(
		V09_BASIC_COMPONENTS,
		options.views
	);
	const v09Functions = byName(
		createV09BasicCatalogFunctions( { locale: options.locale } ),
		options.functions
	);
	return [
		v10,
		...LEGACY_BASIC_CATALOG_IDS.map(
			( id ) => new Catalog( id, 'v0.9', v09Components, v09Functions )
		),
	];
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

	constructor( options: ProcessorOptions = {} ) {
		this.inner = new MessageProcessor(
			options.catalogs ?? createWordPressCatalogs( options ),
			undefined,
			{
				version: DEFAULT_PROTOCOL_VERSION,
				// Actions, processing errors, `callAgentFunction` requests and
				// `rendererFunctionResponse` replies, each in its envelope.
				outboundListener: ( message ) =>
					this.emitRendererMessage( message ),
				unifiedOutbound: true,
			}
		);
		this.inner.onSurfaceCreated( ( surface ) => {
			// Errors while rendering, such as a failing expression. Errors in
			// incoming messages reach the outbound listener directly.
			const subscription = surface.onError.subscribe( ( error ) =>
				this.emitRendererMessage( {
					version:
						surface.protocolVersion ?? DEFAULT_PROTOCOL_VERSION,
					error: {
						code: error.code,
						message: error.message,
						surfaceId: error.surfaceId ?? surface.id,
					},
				} as RendererMessage )
			);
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

	/**
	 * @deprecated Use `onRendererMessage`, the A2UI v1.0 name.
	 * @param      listener Callback.
	 */
	onClientMessage( listener: RendererMessageListener ): () => void {
		return this.onRendererMessage( listener );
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
	 * The renderer capabilities the transport bindings send to the agent:
	 * for each protocol version, the catalogs that speak it.
	 * @param versions Protocol versions to describe. Defaults to all supported.
	 */
	getRendererCapabilities(
		versions: ProtocolVersion[] = SUPPORTED_PROTOCOL_VERSIONS
	): RendererCapabilities {
		const capabilities = this.inner.getRendererCapabilities( {
			versions,
		} ) as Record< string, { supportedCatalogIds?: string[] } >;
		const catalogs = this.inner.catalogs;
		for ( const [ version, entry ] of Object.entries( capabilities ) ) {
			if ( Array.isArray( entry.supportedCatalogIds ) ) {
				entry.supportedCatalogIds = catalogs
					.filter( ( catalog ) =>
						isCatalogVersionCompatible(
							catalog.protocolVersion,
							version
						)
					)
					.map( ( catalog ) => catalog.id );
			}
		}
		return capabilities as RendererCapabilities;
	}

	/**
	 * @deprecated Use `getRendererCapabilities`, the A2UI v1.0 name.
	 * @param      version Protocol version to describe.
	 */
	getClientCapabilities(
		version: ProtocolVersion = DEFAULT_PROTOCOL_VERSION
	): RendererCapabilities {
		return this.getRendererCapabilities( [ version ] );
	}

	/**
	 * Data models of every surface created with `sendDataModel: true`.
	 * @param version Protocol version of the surfaces to report. Defaults to
	 *                the version of the surfaces that send their data model.
	 */
	getRendererDataModel( version?: ProtocolVersion ) {
		return this.inner.getRendererDataModel( version );
	}

	/**
	 * @deprecated Use `getRendererDataModel`, the A2UI v1.0 name.
	 * @param      version Protocol version of the surfaces to report.
	 */
	getClientDataModel( version?: ProtocolVersion ) {
		return this.getRendererDataModel( version );
	}
}
