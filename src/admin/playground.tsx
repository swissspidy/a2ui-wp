/**
 * WordPress dependencies
 */
import {
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import {
	Button,
	Card,
	CardBody,
	CardHeader,
	Notice,
	Popover,
	SelectControl,
	SlotFillProvider,
	TextareaControl,
	__experimentalHeading as Heading,
	__experimentalHStack as HStack,
	__experimentalText as Text,
	__experimentalVStack as VStack,
} from '@wordpress/components';

/**
 * Internal dependencies
 */
import {
	A2UIProcessor,
	A2UIRenderer,
	type RendererMessage,
} from '@swissspidy/a2ui-wp';
import { agentSettings, askAgent, describeAgentError } from './agent';
import { examples } from './examples';

interface LogEntry {
	id: number;
	kind: 'action' | 'error' | 'info';
	text: string;
}

interface Conversation {
	prompt: string;
	messages: unknown[];
	/** The processor rendering this conversation's surfaces. */
	processor: A2UIProcessor;
}

const toJsonl = ( messages: unknown[] ) =>
	messages.map( ( message ) => JSON.stringify( message ) ).join( '\n' );

export function Playground() {
	// Every processor reports to the current listener from the moment it is
	// created, so errors about the first messages it processes are logged too.
	const rendererMessageListener = useRef<
		( message: RendererMessage, target: A2UIProcessor ) => void
	>( () => {} );
	// The processor on the stage. Set as soon as a replacement is created, so
	// that a surface of the outgoing processor, which can still be on screen
	// until the next render, no longer reaches the log or the agent.
	const activeProcessor = useRef< A2UIProcessor | null >( null );
	const createProcessor = useCallback( () => {
		const created = new A2UIProcessor();
		created.onRendererMessage( ( message ) => {
			if ( activeProcessor.current === created ) {
				rendererMessageListener.current( message, created );
			}
		} );
		return created;
	}, [] );
	const [ processor, setProcessor ] = useState( createProcessor );
	if ( activeProcessor.current === null ) {
		activeProcessor.current = processor;
	}
	const replaceProcessor = () => {
		const fresh = createProcessor();
		activeProcessor.current = fresh;
		setProcessor( fresh );
		return fresh;
	};
	const [ exampleName, setExampleName ] = useState( examples[ 0 ].name );
	const [ jsonl, setJsonl ] = useState( () =>
		toJsonl( examples[ 0 ].messages )
	);
	const [ log, setLog ] = useState< LogEntry[] >( [] );
	const [ cursor, setCursor ] = useState( 0 );
	const [ prompt, setPrompt ] = useState( '' );
	const [ agentBusy, setAgentBusy ] = useState( false );
	const [ agentError, setAgentError ] = useState< string | null >( null );
	const logId = useRef( 0 );
	// The agent conversation the rendered surfaces belong to, if any. A ref:
	// action listeners read it, and updating it must not re-render.
	const conversation = useRef< Conversation | null >( null );
	// Bumped whenever the stage is replaced, so that a request that was
	// still pending cannot overwrite a newer screen.
	const generation = useRef( 0 );

	const example = useMemo(
		() =>
			examples.find( ( item ) => item.name === exampleName ) ??
			examples[ 0 ],
		[ exampleName ]
	);
	const lines = useMemo(
		() => jsonl.split( /\r?\n/ ).filter( ( line ) => line.trim() ),
		[ jsonl ]
	);

	const append = useCallback( ( kind: LogEntry[ 'kind' ], text: string ) => {
		setLog( ( entries ) =>
			[ { id: logId.current++, kind, text }, ...entries ].slice( 0, 50 )
		);
	}, [] );

	const applyMessages = useCallback(
		( target: A2UIProcessor, messages: unknown[] ) => {
			messages.forEach( ( message, index ) => {
				try {
					target.processMessage( message );
				} catch ( error ) {
					append(
						'error',
						`Message ${ index + 1 }: ${ error instanceof Error ? error.message : String( error ) }`
					);
				}
			} );
		},
		[ append ]
	);

	// Sends an action back to the agent that built the surface, and applies
	// the messages it answers with.
	const continueConversation = useCallback(
		(
			action: RendererMessage,
			dataModel: unknown,
			target: A2UIProcessor
		) => {
			const current = conversation.current;
			// A control of a processor that is being replaced can still fire;
			// its action belongs to no current conversation.
			if ( ! current || current.processor !== target ) {
				return;
			}
			setAgentBusy( true );
			askAgent( {
				prompt: current.prompt,
				messages: current.messages,
				action,
				dataModel: dataModel ?? null,
			} )
				.then( ( messages ) => {
					if ( conversation.current !== current ) {
						return;
					}
					applyMessages( current.processor, messages );
					current.messages = [ ...current.messages, ...messages ];
					setJsonl( toJsonl( current.messages ) );
					setCursor( current.messages.length );
					append(
						'info',
						sprintf(
							/* translators: %d: number of messages */
							__(
								'The agent answered with %d messages.',
								'a2ui-wp'
							),
							messages.length
						)
					);
				} )
				.catch( ( error ) =>
					append( 'error', describeAgentError( error ) )
				)
				.finally( () => setAgentBusy( false ) );
		},
		[ append, applyMessages ]
	);

	const onRendererMessage = useCallback(
		( message: RendererMessage, target: A2UIProcessor ) => {
			append(
				'error' in message ? 'error' : 'action',
				JSON.stringify( message, null, 2 )
			);
			if ( ! ( 'action' in message ) ) {
				return;
			}
			const dataModel = target.getRendererDataModel();
			if ( dataModel ) {
				append(
					'info',
					`sendDataModel snapshot:\n${ JSON.stringify( dataModel, null, 2 ) }`
				);
			}
			continueConversation( message, dataModel, target );
		},
		[ append, continueConversation ]
	);

	// Point every processor at the latest listener.
	useEffect( () => {
		rendererMessageListener.current = onRendererMessage;
	}, [ onRendererMessage ] );

	const reset = () => {
		generation.current++;
		conversation.current = null;
		replaceProcessor();
		setCursor( 0 );
		setLog( [] );
	};

	const send = ( target: A2UIProcessor, from: number, to: number ) => {
		for ( let index = from; index < to; index++ ) {
			try {
				target.processMessage( JSON.parse( lines[ index ] ) );
			} catch ( error ) {
				append(
					'error',
					`Line ${ index + 1 }: ${ error instanceof Error ? error.message : String( error ) }`
				);
			}
		}
		setCursor( to );
	};

	const renderAll = () => {
		generation.current++;
		conversation.current = null;
		const fresh = replaceProcessor();
		setLog( [] );
		send( fresh, 0, lines.length );
	};

	const step = () => {
		if ( cursor >= lines.length ) {
			return;
		}
		send( processor, cursor, cursor + 1 );
	};

	const pickExample = ( name: string ) => {
		const next =
			examples.find( ( item ) => item.name === name ) ?? examples[ 0 ];
		setExampleName( next.name );
		setJsonl( toJsonl( next.messages ) );
		reset();
	};

	const generate = async () => {
		const current = ++generation.current;
		setAgentBusy( true );
		setAgentError( null );
		try {
			const messages = await askAgent( { prompt } );
			if ( current !== generation.current ) {
				return;
			}
			const fresh = replaceProcessor();
			setLog( [] );
			applyMessages( fresh, messages );
			conversation.current = { prompt, messages, processor: fresh };
			setJsonl( toJsonl( messages ) );
			setCursor( messages.length );
		} catch ( error ) {
			if ( current === generation.current ) {
				setAgentError( describeAgentError( error ) );
			}
		} finally {
			setAgentBusy( false );
		}
	};

	return (
		<SlotFillProvider>
			<div className="a2ui-wp-playground__grid">
				<aside className="a2ui-wp-playground__sidebar">
					<VStack spacing={ 4 }>
						<Card>
							<CardHeader>
								<Heading level={ 3 }>
									{ __( 'Ask the agent', 'a2ui-wp' ) }
								</Heading>
							</CardHeader>
							<CardBody>
								<VStack spacing={ 3 }>
									<Text>
										{ __(
											'Describe a screen, and the site’s AI provider builds it as A2UI. Buttons in the result send their actions back to the agent, which answers by updating the UI.',
											'a2ui-wp'
										) }
									</Text>
									{ ! agentSettings.agentAvailable && (
										<Notice
											status="warning"
											isDismissible={ false }
										>
											{ __(
												'No AI provider is available. Configure one for the WordPress AI Client to use the agent.',
												'a2ui-wp'
											) }
										</Notice>
									) }
									<TextareaControl
										label={ __( 'Request', 'a2ui-wp' ) }
										placeholder={ __(
											'A form to pitch a guest post, with a title, a summary and a category picker',
											'a2ui-wp'
										) }
										value={ prompt }
										onChange={ setPrompt }
										rows={ 3 }
										__nextHasNoMarginBottom
									/>
									{ agentError && (
										<Notice
											status="error"
											isDismissible={ false }
										>
											{ agentError }
										</Notice>
									) }
									<HStack justify="flex-start">
										<Button
											variant="primary"
											onClick={ generate }
											isBusy={ agentBusy }
											disabled={
												agentBusy ||
												! prompt.trim() ||
												! agentSettings.agentAvailable
											}
											accessibleWhenDisabled
											__next40pxDefaultSize
										>
											{ __( 'Generate', 'a2ui-wp' ) }
										</Button>
									</HStack>
								</VStack>
							</CardBody>
						</Card>
						<Card>
							<CardHeader>
								<Heading level={ 3 }>
									{ __( 'A2UI playground', 'a2ui-wp' ) }
								</Heading>
							</CardHeader>
							<CardBody>
								<VStack spacing={ 3 }>
									<Text>
										{ __(
											'Pick an example, or paste an A2UI v1.0 stream (one JSON message per line), and render it with the WordPress component library. The messages the UI sends back to the agent show up in the log.',
											'a2ui-wp'
										) }
									</Text>
									<SelectControl
										label={ __( 'Example', 'a2ui-wp' ) }
										value={ exampleName }
										options={ examples.map( ( item ) => ( {
											label: item.name,
											value: item.name,
										} ) ) }
										onChange={ pickExample }
										__nextHasNoMarginBottom
										__next40pxDefaultSize
									/>
									<Text variant="muted">
										{ example.description }
									</Text>
									<TextareaControl
										label={ __(
											'Messages (JSON Lines)',
											'a2ui-wp'
										) }
										value={ jsonl }
										onChange={ setJsonl }
										rows={ 14 }
										__nextHasNoMarginBottom
									/>
									<HStack justify="flex-start" wrap>
										<Button
											variant="primary"
											onClick={ renderAll }
											__next40pxDefaultSize
										>
											{ __( 'Render all', 'a2ui-wp' ) }
										</Button>
										<Button
											variant="secondary"
											onClick={ step }
											disabled={ cursor >= lines.length }
											__next40pxDefaultSize
										>
											{ sprintf(
												/* translators: 1: messages sent so far, 2: total messages */
												__(
													'Next message (%1$d/%2$d)',
													'a2ui-wp'
												),
												cursor,
												lines.length
											) }
										</Button>
										<Button
											variant="tertiary"
											onClick={ reset }
											__next40pxDefaultSize
										>
											{ __( 'Reset', 'a2ui-wp' ) }
										</Button>
									</HStack>
								</VStack>
							</CardBody>
						</Card>
						<Card>
							<CardHeader>
								<Heading level={ 4 }>
									{ __(
										'Messages sent to the agent',
										'a2ui-wp'
									) }
								</Heading>
							</CardHeader>
							<CardBody>
								{ log.length === 0 ? (
									<Text variant="muted">
										{ __(
											'Interact with the rendered UI to see the action messages it produces.',
											'a2ui-wp'
										) }
									</Text>
								) : (
									<pre className="a2ui-wp-playground__log">
										{ log.map( ( entry ) => (
											<div
												key={ entry.id }
												className={ `a2ui-wp-playground__log-entry is-${ entry.kind }` }
											>
												{ entry.text }
											</div>
										) ) }
									</pre>
								) }
							</CardBody>
						</Card>
					</VStack>
				</aside>
				<main className="a2ui-wp-playground__stage">
					<div className="a2ui-wp-playground__stage-inner">
						<A2UIRenderer
							processor={ processor }
							emptyState={
								<Notice status="info" isDismissible={ false }>
									{ __(
										'No surfaces yet. Click “Render all” or step through the messages.',
										'a2ui-wp'
									) }
								</Notice>
							}
						/>
					</div>
				</main>
			</div>
			<Popover.Slot />
		</SlotFillProvider>
	);
}
