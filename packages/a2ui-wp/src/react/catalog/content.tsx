import type { CSSProperties } from 'react';
import {
	__experimentalHeading as Heading,
	__experimentalText as WPText,
	__experimentalVStack as VStack,
	Icon as WPIcon,
} from '@wordpress/components';
import { parseMarkdownBlocks, renderInlineMarkdown } from '../markdown.js';
import { getAccessibility, type ViewProps } from './shared.js';
import { getWordPressIcon } from './icons.js';

export interface TextProps {
	/** Simple Markdown. A2UI v1.0 writes headings as `# …` to `###### …`. */
	text?: string;
	/** `h1`–`h5` exist in A2UI v0.9.x only. */
	variant?: 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'caption' | 'body';
}

const HEADING_LEVELS = { h1: 1, h2: 2, h3: 3, h4: 4, h5: 5 } as const;

export function Text( { props }: ViewProps< TextProps > ) {
	const text = props.text ?? '';
	const variant = props.variant ?? 'body';
	const caption = variant === 'caption';
	const textProps = caption
		? ( { variant: 'muted', size: 'small' } as const )
		: // Inherit rather than the component's own dark default, so text
			// inside a primary Button takes the button's color.
			( { color: 'inherit' } as const );

	if ( variant in HEADING_LEVELS ) {
		return (
			<Heading
				className="a2ui-wp-text"
				level={
					HEADING_LEVELS[ variant as keyof typeof HEADING_LEVELS ]
				}
			>
				{ renderInlineMarkdown( text.trim() ) }
			</Heading>
		);
	}

	const blocks = parseMarkdownBlocks( text );
	const className = `a2ui-wp-text${ caption ? ' is-caption' : '' }`;

	if ( blocks.length <= 1 && blocks[ 0 ]?.type !== 'list' ) {
		const block = blocks[ 0 ];
		if ( block?.type === 'heading' ) {
			return (
				<Heading className={ className } level={ block.level }>
					{ renderInlineMarkdown( block.text ) }
				</Heading>
			);
		}
		return (
			<WPText className={ className } { ...textProps }>
				{ block ? renderInlineMarkdown( block.text ) : null }
			</WPText>
		);
	}

	return (
		<VStack className={ `${ className } is-rich` } spacing={ 2 }>
			{ blocks.map( ( block, index ) => {
				const key = `b${ index }`;
				if ( block.type === 'heading' ) {
					return (
						<Heading key={ key } level={ block.level }>
							{ renderInlineMarkdown( block.text, key ) }
						</Heading>
					);
				}
				if ( block.type === 'list' ) {
					const List = block.ordered ? 'ol' : 'ul';
					return (
						<WPText key={ key } { ...textProps }>
							<List
								className="a2ui-wp-text__list"
								start={
									block.ordered && block.start !== 1
										? block.start
										: undefined
								}
							>
								{ block.items.map( ( item, itemIndex ) => (
									<li key={ itemIndex }>
										{ renderInlineMarkdown(
											item,
											`${ key }-${ itemIndex }`
										) }
									</li>
								) ) }
							</List>
						</WPText>
					);
				}
				return (
					<WPText key={ key } as="p" { ...textProps }>
						{ renderInlineMarkdown( block.text, key ) }
					</WPText>
				);
			} ) }
		</VStack>
	);
}

export interface ImageProps {
	url?: string;
	description?: string;
	fit?: 'contain' | 'cover' | 'fill' | 'none' | 'scaleDown';
	variant?:
		| 'icon'
		| 'avatar'
		| 'smallFeature'
		| 'mediumFeature'
		| 'largeFeature'
		| 'header';
}

const IMAGE_VARIANTS: Record<
	NonNullable< ImageProps[ 'variant' ] >,
	CSSProperties
> = {
	icon: { width: 24, height: 24 },
	avatar: { width: 48, height: 48, borderRadius: '50%' },
	smallFeature: { width: 120, height: 120, borderRadius: 4 },
	mediumFeature: {
		width: '100%',
		maxWidth: 320,
		height: 'auto',
		borderRadius: 4,
	},
	largeFeature: {
		width: '100%',
		maxWidth: 640,
		height: 'auto',
		borderRadius: 4,
	},
	header: { width: '100%', height: 'auto' },
};

export function Image( { props, accessibilityRef }: ViewProps< ImageProps > ) {
	const variant = props.variant ?? 'mediumFeature';
	const fit =
		props.fit === 'scaleDown' ? 'scale-down' : ( props.fit ?? 'fill' );
	const a11y = getAccessibility( props );
	return (
		<img
			ref={ accessibilityRef }
			className={ `a2ui-wp-image is-${ variant }` }
			src={ props.url ?? '' }
			// The host puts the accessibility label on the image as aria-label.
			alt={ a11y.label ?? props.description ?? '' }
			style={ {
				objectFit: fit,
				display: 'block',
				...IMAGE_VARIANTS[ variant ],
			} }
		/>
	);
}

export interface IconProps {
	/** An icon name, or a custom 24×24 path. */
	name?: string | { svgPath?: string };
}

export function Icon( { props, accessibilityRef }: ViewProps< IconProps > ) {
	const a11y = getAccessibility( props );
	const name = props.name;

	if ( name && typeof name === 'object' ) {
		const icon = (
			<svg
				xmlns="http://www.w3.org/2000/svg"
				viewBox="0 0 24 24"
				width="24"
				height="24"
				aria-hidden="true"
			>
				<path d={ name.svgPath ?? '' } fill="currentColor" />
			</svg>
		);
		return (
			<span
				ref={ accessibilityRef }
				className="a2ui-wp-icon"
				role={ a11y.label ? 'img' : undefined }
			>
				<WPIcon icon={ icon } />
			</span>
		);
	}

	const iconName = typeof name === 'string' ? name : '';
	const icon = getWordPressIcon( iconName );
	return (
		<span
			ref={ accessibilityRef }
			className={ `a2ui-wp-icon${ icon ? '' : ' is-unknown' }` }
			role="img"
			// An explicit accessibility label replaces this one.
			aria-label={ iconName }
		>
			{ icon ? <WPIcon icon={ icon } /> : null }
		</span>
	);
}

export interface VideoProps {
	url?: string;
	/** Image shown before the video plays (A2UI v1.0). */
	posterUrl?: string;
}

export function Video( { props, accessibilityRef }: ViewProps< VideoProps > ) {
	return (
		<video
			ref={ accessibilityRef }
			className="a2ui-wp-video"
			src={ props.url ?? '' }
			poster={ props.posterUrl || undefined }
			controls
			style={ { maxWidth: '100%' } }
		/>
	);
}

export interface AudioPlayerProps {
	url?: string;
	description?: string;
}

export function AudioPlayer( {
	props,
	accessibilityRef,
}: ViewProps< AudioPlayerProps > ) {
	const description = props.description ?? '';
	return (
		<div className="a2ui-wp-audio">
			{ description ? <WPText as="p">{ description }</WPText> : null }
			<audio
				ref={ accessibilityRef }
				src={ props.url ?? '' }
				controls
				style={ { width: '100%' } }
				aria-label={ description || undefined }
			/>
		</div>
	);
}
