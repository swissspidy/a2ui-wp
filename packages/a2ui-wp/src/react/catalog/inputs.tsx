import { useId, useState } from '@wordpress/element';
import {
	BaseControl,
	Button as WPButton,
	CheckboxControl,
	DatePicker,
	DateTimePicker,
	Dropdown,
	Modal as WPModal,
	RadioControl,
	RangeControl,
	SearchControl,
	TextControl,
	TextareaControl,
	TimePicker,
	__experimentalHStack as HStack,
	__experimentalText as WPText,
	__experimentalToggleGroupControl as ToggleGroupControl,
	__experimentalToggleGroupControlOption as ToggleGroupControlOption,
	__experimentalVStack as VStack,
} from '@wordpress/components';
import { calendar } from '@wordpress/icons';
import { __ } from '@wordpress/i18n';
import {
	ErrorText,
	getAccessibility,
	renderChild,
	type ChildRef,
	type Validation,
	type ViewProps,
} from './shared.js';

type Setter< T > = ( value: T ) => void;

const toStringList = ( value: unknown ): string[] => {
	if ( Array.isArray( value ) ) {
		return value.map( String );
	}
	return typeof value === 'string' && value !== '' ? [ value ] : [];
};

/**
 * Messages of failed checks that don't block, with a `warning` or `info` severity.
 * @param props
 */
function notices( props: Validation ): string[] {
	return ( props.validationResults ?? [] )
		.filter( ( result ) => ! result.valid && result.severity !== 'error' )
		.map( ( result ) => result.message );
}

// ---------------------------------------------------------------------------

export interface ButtonProps extends Validation {
	child?: ChildRef;
	variant?: 'default' | 'primary' | 'borderless';
	action?: () => Promise< void >;
}

const BUTTON_VARIANTS = {
	default: 'secondary',
	primary: 'primary',
	borderless: 'tertiary',
} as const;

export function Button( {
	props,
	buildChild,
	accessibilityRef,
}: ViewProps< ButtonProps > ) {
	const disabled = props.isValid === false;
	return (
		<WPButton
			ref={ accessibilityRef }
			className="a2ui-wp-button"
			variant={ BUTTON_VARIANTS[ props.variant ?? 'default' ] }
			__next40pxDefaultSize
			disabled={ disabled }
			accessibleWhenDisabled
			description={
				disabled ? props.validationErrors?.join( ' ' ) : undefined
			}
			onClick={ () => {
				props.action?.().catch( ( error: unknown ) => {
					// eslint-disable-next-line no-console
					console.error( '[a2ui-wp] action failed:', error );
				} );
			} }
			style={ { justifyContent: 'center' } }
		>
			{ renderChild( buildChild, props.child ) }
		</WPButton>
	);
}

// ---------------------------------------------------------------------------

export interface TextFieldProps extends Validation {
	label?: string;
	value?: string;
	setValue?: Setter< string >;
	/** Hint shown while the field is empty (A2UI v1.0). */
	placeholder?: string;
	variant?: 'shortText' | 'longText' | 'number' | 'obscured';
	/**
	 * @deprecated A2UI v0.9.x. v1.0 removed it in favour of a `regex` check
	 * in `@checks`.
	 */
	validationRegexp?: string;
}

const INPUT_TYPES = {
	shortText: 'text',
	longText: 'text',
	number: 'number',
	obscured: 'password',
} as const;

function matchesPattern( value: string, pattern: string | undefined ) {
	if ( ! pattern ) {
		return true;
	}
	try {
		return new RegExp( pattern, 'u' ).test( value );
	} catch {
		return false;
	}
}

export function TextField( {
	props,
	accessibilityRef,
	validationErrorsRef,
}: ViewProps< TextFieldProps > ) {
	const id = useId();
	const value =
		props.value === undefined || props.value === null
			? ''
			: String( props.value );
	const [ touched, setTouched ] = useState( false );
	const messages = [
		...( props.validationErrors ?? [] ),
		...( matchesPattern( value, props.validationRegexp )
			? []
			: [ __( 'Invalid format.', 'a2ui-wp' ) ] ),
	];
	const hints = notices( props );
	const showError = touched && messages.length > 0;
	const onChange = ( next: string ) => {
		setTouched( true );
		props.setValue?.( next );
	};
	const help =
		showError || ( touched && hints.length > 0 ) ? (
			<>
				<ErrorText
					ref={ validationErrorsRef }
					messages={ showError ? messages : [] }
				/>
				{ hints.length > 0 ? (
					<WPText
						className="a2ui-wp-notice"
						variant="muted"
						size="small"
						as="p"
						style={ { margin: 0 } }
					>
						{ hints.join( ' ' ) }
					</WPText>
				) : null }
			</>
		) : undefined;
	const common = {
		ref: accessibilityRef,
		className: `a2ui-wp-text-field${ showError ? ' is-invalid' : '' }`,
		label: props.label ?? '',
		value,
		onChange,
		placeholder: props.placeholder || undefined,
		__nextHasNoMarginBottom: true as const,
		help,
	};
	if ( props.variant === 'longText' ) {
		// TextareaControl labels its own instance id.
		return <TextareaControl { ...common } rows={ 4 } />;
	}
	const type = INPUT_TYPES[ props.variant ?? 'shortText' ];
	return (
		<TextControl
			{ ...common }
			id={ `a2ui-${ id }` }
			type={ type }
			__next40pxDefaultSize
		/>
	);
}

// ---------------------------------------------------------------------------

export interface CheckBoxProps extends Validation {
	label?: string;
	value?: boolean;
	setValue?: Setter< boolean >;
}

export function CheckBox( {
	props,
	validationErrorsRef,
}: ViewProps< CheckBoxProps > ) {
	// CheckboxControl doesn't forward a ref, so the host element carries the
	// accessibility attributes.
	return (
		<CheckboxControl
			className="a2ui-wp-checkbox"
			label={ props.label ?? '' }
			checked={ Boolean( props.value ) }
			onChange={ ( next ) => props.setValue?.( next ) }
			__nextHasNoMarginBottom
			help={
				props.isValid === false ? (
					<ErrorText
						ref={ validationErrorsRef }
						messages={ props.validationErrors }
					/>
				) : undefined
			}
		/>
	);
}

// ---------------------------------------------------------------------------

export interface ChoicePickerProps extends Validation {
	label?: string;
	variant?: 'mutuallyExclusive' | 'multipleSelection';
	options?: Array< { label?: string; value: string } >;
	value?: string[] | string;
	setValue?: Setter< string[] >;
	displayStyle?: 'checkbox' | 'chips';
	filterable?: boolean;
}

export function ChoicePicker( {
	props,
	validationErrorsRef,
}: ViewProps< ChoicePickerProps > ) {
	const id = useId();
	const label = props.label ?? '';
	const selected = toStringList( props.value );
	const setSelected = ( next: string[] ) => props.setValue?.( next );
	const valid = props.isValid !== false;
	const messages = props.validationErrors;
	const [ filter, setFilter ] = useState( '' );

	const multiple = props.variant === 'multipleSelection';
	const chips = props.displayStyle === 'chips';
	const options = ( props.options ?? [] )
		.map( ( option ) => ( {
			value: String( option.value ),
			label: option.label ?? String( option.value ),
		} ) )
		.filter(
			( option ) =>
				! props.filterable ||
				! filter ||
				option.label.toLowerCase().includes( filter.toLowerCase() )
		);

	const toggle = ( value: string ) => {
		if ( multiple ) {
			setSelected(
				selected.includes( value )
					? selected.filter( ( v ) => v !== value )
					: [ ...selected, value ]
			);
		} else {
			setSelected( [ value ] );
		}
	};

	let control;
	if ( ! multiple && chips ) {
		control = (
			<ToggleGroupControl
				label={ label }
				hideLabelFromVision
				value={ selected[ 0 ] }
				onChange={ ( value ) =>
					value !== undefined && setSelected( [ String( value ) ] )
				}
				isBlock
				__nextHasNoMarginBottom
				__next40pxDefaultSize
			>
				{ options.map( ( option ) => (
					<ToggleGroupControlOption
						key={ option.value }
						value={ option.value }
						label={ option.label }
					/>
				) ) }
			</ToggleGroupControl>
		);
	} else if ( ! multiple ) {
		control = (
			<RadioControl
				label={ label }
				hideLabelFromVision
				selected={ selected[ 0 ] }
				options={ options }
				onChange={ ( value ) => setSelected( [ value ] ) }
			/>
		);
	} else if ( chips ) {
		control = (
			<HStack wrap justify="flex-start" spacing={ 2 }>
				{ options.map( ( option ) => (
					<WPButton
						key={ option.value }
						variant={
							selected.includes( option.value )
								? 'primary'
								: 'secondary'
						}
						isPressed={ selected.includes( option.value ) }
						size="compact"
						onClick={ () => toggle( option.value ) }
					>
						{ option.label }
					</WPButton>
				) ) }
			</HStack>
		);
	} else {
		control = (
			<VStack spacing={ 2 }>
				{ options.map( ( option ) => (
					<CheckboxControl
						key={ option.value }
						label={ option.label }
						checked={ selected.includes( option.value ) }
						onChange={ () => toggle( option.value ) }
						__nextHasNoMarginBottom
					/>
				) ) }
			</VStack>
		);
	}

	return (
		<BaseControl
			className="a2ui-wp-choice-picker"
			__nextHasNoMarginBottom
			label={ label || undefined }
			id={ `a2ui-${ id }` }
		>
			<VStack spacing={ 2 }>
				{ props.filterable ? (
					<SearchControl
						__nextHasNoMarginBottom
						size="compact"
						value={ filter }
						onChange={ setFilter }
						label={ __( 'Filter options', 'a2ui-wp' ) }
						placeholder={ __( 'Filter options…', 'a2ui-wp' ) }
					/>
				) : null }
				{ control }
				{ ! valid ? (
					<ErrorText
						ref={ validationErrorsRef }
						messages={ messages }
					/>
				) : null }
			</VStack>
		</BaseControl>
	);
}

// ---------------------------------------------------------------------------

export interface SliderProps extends Validation {
	label?: string;
	min?: number;
	max?: number;
	value?: number;
	setValue?: Setter< number >;
	/** Number of discrete divisions between `min` and `max` (A2UI v1.0). */
	steps?: number;
}

export function Slider( {
	props,
	accessibilityRef,
	validationErrorsRef,
}: ViewProps< SliderProps > ) {
	const label = props.label ?? '';
	const min = props.min ?? 0;
	const max = props.max ?? 100;
	const step =
		typeof props.steps === 'number' && props.steps >= 1 && max > min
			? ( max - min ) / Math.floor( props.steps )
			: undefined;
	const raw = Number( props.value ?? min );
	const value = Number.isNaN( raw ) ? min : raw;
	return (
		<RangeControl
			ref={ accessibilityRef }
			className="a2ui-wp-slider"
			label={ label || undefined }
			min={ min }
			max={ max }
			step={ step }
			withInputField={ step === undefined }
			help={
				props.isValid === false ? (
					<ErrorText
						ref={ validationErrorsRef }
						messages={ props.validationErrors }
					/>
				) : undefined
			}
			value={ value }
			onChange={ ( next ) => props.setValue?.( next ?? min ) }
			__nextHasNoMarginBottom
			__next40pxDefaultSize
		/>
	);
}

// ---------------------------------------------------------------------------

export interface DateTimeInputProps extends Validation {
	value?: string;
	setValue?: Setter< string >;
	enableDate?: boolean;
	enableTime?: boolean;
	min?: string;
	max?: string;
	label?: string;
}

function formatDisplay(
	value: string,
	withDate: boolean,
	withTime: boolean
): string {
	if ( ! value ) {
		if ( withDate && withTime ) {
			return __( 'Select date and time', 'a2ui-wp' );
		}
		return withDate
			? __( 'Select date', 'a2ui-wp' )
			: __( 'Select time', 'a2ui-wp' );
	}
	const date = new Date( value );
	if ( Number.isNaN( date.getTime() ) ) {
		return value;
	}
	return date.toLocaleString( undefined, {
		...( withDate
			? { year: 'numeric', month: 'short', day: 'numeric' }
			: {} ),
		...( withTime ? { hour: 'numeric', minute: '2-digit' } : {} ),
	} );
}

export function DateTimeInput( {
	props,
	accessibilityRef,
	validationErrorsRef,
}: ViewProps< DateTimeInputProps > ) {
	const id = useId();
	const label = props.label ?? '';
	const min = props.min ?? '';
	const max = props.max ?? '';
	const value = props.value ? String( props.value ) : '';
	const setValue = ( next: string ) => props.setValue?.( next );
	const withDate = props.enableDate ?? true;
	const withTime = props.enableTime ?? false;

	const isInvalidDate = ( date: Date ) => {
		if ( min && date < new Date( min ) ) {
			return true;
		}
		if ( max && date > new Date( max ) ) {
			return true;
		}
		return false;
	};
	const onChange = ( next: string | null | undefined ) =>
		setValue( next ?? '' );
	const controlId = `a2ui-${ id }`;
	const renderPicker = () => {
		if ( withDate && withTime ) {
			return (
				<DateTimePicker
					currentDate={ value || null }
					onChange={ onChange }
					isInvalidDate={ isInvalidDate }
				/>
			);
		}
		if ( withDate ) {
			return (
				<DatePicker
					currentDate={ value || null }
					onChange={ onChange }
					isInvalidDate={ isInvalidDate }
				/>
			);
		}
		return (
			<TimePicker currentTime={ value || null } onChange={ onChange } />
		);
	};

	return (
		<BaseControl
			className="a2ui-wp-date-time"
			__nextHasNoMarginBottom
			label={ label || undefined }
			id={ controlId }
		>
			<Dropdown
				popoverProps={ { placement: 'bottom-start' } }
				renderToggle={ ( { isOpen, onToggle } ) => (
					<WPButton
						ref={ accessibilityRef }
						id={ controlId }
						variant="secondary"
						icon={ calendar }
						onClick={ onToggle }
						aria-expanded={ isOpen }
						__next40pxDefaultSize
					>
						{ formatDisplay( value, withDate, withTime ) }
					</WPButton>
				) }
				renderContent={ renderPicker }
			/>
			{ props.isValid === false ? (
				<ErrorText
					ref={ validationErrorsRef }
					messages={ props.validationErrors }
				/>
			) : null }
		</BaseControl>
	);
}

// ---------------------------------------------------------------------------

export interface ModalProps {
	trigger?: ChildRef;
	content?: ChildRef;
}

export function Modal( { props, buildChild }: ViewProps< ModalProps > ) {
	const [ open, setOpen ] = useState( false );
	const a11y = getAccessibility( props );
	return (
		<>
			{ props.trigger ? (
				// The trigger is usually a Button; a click anywhere inside opens the modal
				// in addition to the trigger's own action, matching the reference renderer.
				// eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
				<div
					className="a2ui-wp-modal-trigger"
					style={ { display: 'inline-block' } }
					onClick={ () => setOpen( true ) }
				>
					{ renderChild( buildChild, props.trigger ) }
				</div>
			) : null }
			{ open && props.content ? (
				<WPModal
					className="a2ui-wp-modal"
					title={ a11y.label ?? '' }
					contentLabel={ a11y.label ?? __( 'Dialog', 'a2ui-wp' ) }
					onRequestClose={ () => setOpen( false ) }
				>
					{ renderChild( buildChild, props.content ) }
				</WPModal>
			) : null }
		</>
	);
}
