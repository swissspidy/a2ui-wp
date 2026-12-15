/**
 * The simple Markdown that A2UI `Text` supports: headings, paragraphs, line
 * breaks, lists, and bold, italic, strikethrough and code spans. Links,
 * images and HTML are not part of it, and render as plain text.
 *
 * The text comes from an agent, so it is turned into React elements, never
 * into HTML.
 */

import type { ReactNode } from 'react';

export type MarkdownBlock =
	| { type: 'heading'; level: 1 | 2 | 3 | 4 | 5 | 6; text: string }
	| { type: 'paragraph'; text: string }
	| { type: 'list'; ordered: boolean; start: number; items: string[] };

const HEADING = /^ {0,3}(#{1,6})[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/;
const UNORDERED = /^ {0,3}[-*+][ \t]+(.*)$/;
const ORDERED = /^ {0,3}(\d{1,9})[.)][ \t]+(.*)$/;

/**
 * Splits Markdown text into blocks.
 * @param text Markdown text.
 */
export function parseMarkdownBlocks( text: string ): MarkdownBlock[] {
	const blocks: MarkdownBlock[] = [];
	let paragraph: string[] = [];
	let list: Extract< MarkdownBlock, { type: 'list' } > | null = null;

	const flushParagraph = () => {
		if ( paragraph.length ) {
			blocks.push( { type: 'paragraph', text: paragraph.join( '\n' ) } );
			paragraph = [];
		}
	};
	const flushList = () => {
		if ( list ) {
			blocks.push( list );
			list = null;
		}
	};

	for ( const line of text.split( /\r?\n/ ) ) {
		if ( line.trim() === '' ) {
			flushParagraph();
			flushList();
			continue;
		}
		const heading = HEADING.exec( line );
		if ( heading ) {
			flushParagraph();
			flushList();
			blocks.push( {
				type: 'heading',
				level: heading[ 1 ].length as 1 | 2 | 3 | 4 | 5 | 6,
				text: heading[ 2 ],
			} );
			continue;
		}
		const unordered = UNORDERED.exec( line );
		const ordered = unordered ? null : ORDERED.exec( line );
		if ( unordered || ordered ) {
			const isOrdered = Boolean( ordered );
			flushParagraph();
			if ( ! list || list.ordered !== isOrdered ) {
				flushList();
				list = {
					type: 'list',
					ordered: isOrdered,
					start: ordered ? Number( ordered[ 1 ] ) : 1,
					items: [],
				};
			}
			list.items.push( ( unordered ?? ordered )![ unordered ? 1 : 2 ] );
			continue;
		}
		if ( list && /^\s+\S/.test( line ) ) {
			// A continuation line of the last list item.
			list.items[ list.items.length - 1 ] += '\n' + line.trim();
			continue;
		}
		flushList();
		paragraph.push( line );
	}
	flushParagraph();
	flushList();
	return blocks;
}

const INLINE =
	/\\([\\`*_~#\-+.!()[\]{}])|(`+)([\s\S]*?[^`])\2(?!`)|(\*\*|__)(?=\S)([\s\S]*?\S)\4|~~(?=\S)([\s\S]*?\S)~~|\*(?=[^\s*])([\s\S]*?[^\s*])\*|(?<![\p{L}\p{N}])_(?=[^\s_])([\s\S]*?[^\s_])_(?![\p{L}\p{N}])|(\n)/u;

/**
 * Renders the inline Markdown of a block as React nodes.
 * @param text Inline Markdown text.
 * @param key  Key prefix for the produced elements.
 */
export function renderInlineMarkdown( text: string, key = 'm' ): ReactNode[] {
	const nodes: ReactNode[] = [];
	let rest = text;
	let index = 0;
	while ( rest ) {
		const match = INLINE.exec( rest );
		if ( ! match ) {
			nodes.push( rest );
			break;
		}
		if ( match.index > 0 ) {
			nodes.push( rest.slice( 0, match.index ) );
		}
		const k = `${ key }-${ index++ }`;
		const [
			whole,
			escaped,
			,
			code,
			,
			strong,
			strike,
			emStar,
			emUnderscore,
			lineBreak,
		] = match;
		if ( escaped !== undefined ) {
			nodes.push( escaped );
		} else if ( code !== undefined ) {
			nodes.push( <code key={ k }>{ code.trim() || code }</code> );
		} else if ( strong !== undefined ) {
			nodes.push(
				<strong key={ k }>{ renderInlineMarkdown( strong, k ) }</strong>
			);
		} else if ( strike !== undefined ) {
			nodes.push(
				<s key={ k }>{ renderInlineMarkdown( strike, k ) }</s>
			);
		} else if ( emStar !== undefined || emUnderscore !== undefined ) {
			nodes.push(
				<em key={ k }>
					{ renderInlineMarkdown( emStar ?? emUnderscore, k ) }
				</em>
			);
		} else if ( lineBreak !== undefined ) {
			nodes.push( <br key={ k } /> );
		}
		rest = rest.slice( match.index + whole.length );
	}
	return nodes;
}
