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

const ESCAPABLE = new Set( '\\`*_~#-+.!()[]{}' );
const WORD = /[\p{L}\p{N}]/u;
const SPACE = /\s/u;

type Delimiter = '**' | '__' | '~~' | '*' | '_';

/** Element each delimiter produces, tried in this order at every position. */
const DELIMITERS: Array< [ Delimiter, 'strong' | 's' | 'em' ] > = [
	[ '**', 'strong' ],
	[ '__', 'strong' ],
	[ '~~', 's' ],
	[ '*', 'em' ],
	[ '_', 'em' ],
];

const isSpace = ( char: string | undefined ) =>
	char === undefined || SPACE.test( char );
const isWord = ( char: string | undefined ) =>
	char !== undefined && WORD.test( char );

/**
 * Inline Markdown scanner. It reads the text once from left to right and
 * remembers which delimiters have no closer left, so unmatched delimiters
 * cost linear time instead of the backtracking a regular expression needs.
 */
class InlineScanner {
	/** Per delimiter, the position from which no closer exists. */
	private readonly noCloserFrom = new Map< string, number >();

	constructor( private readonly text: string ) {}

	/**
	 * Whether `delimiter` can open emphasis at `index`.
	 * @param delimiter Delimiter.
	 * @param index     Position of the delimiter.
	 */
	private opens( delimiter: Delimiter, index: number ): boolean {
		const after = this.text[ index + delimiter.length ];
		if ( isSpace( after ) ) {
			return false;
		}
		if ( delimiter === '*' && after === '*' ) {
			return false;
		}
		if ( delimiter === '_' ) {
			return after !== '_' && ! isWord( this.text[ index - 1 ] );
		}
		return true;
	}

	/**
	 * Whether `delimiter` can close emphasis at `index`.
	 * @param delimiter Delimiter.
	 * @param index     Position of the delimiter.
	 */
	private closes( delimiter: Delimiter, index: number ): boolean {
		const before = this.text[ index - 1 ];
		if ( isSpace( before ) ) {
			return false;
		}
		if ( delimiter === '*' && before === '*' ) {
			return false;
		}
		if ( delimiter === '_' ) {
			return (
				before !== '_' &&
				! isWord( this.text[ index + delimiter.length ] )
			);
		}
		return true;
	}

	/**
	 * Position of the closer for an opener at `index`, or -1.
	 * @param delimiter Delimiter.
	 * @param index     Position of the opener.
	 */
	findCloser( delimiter: Delimiter, index: number ): number {
		if ( ! this.opens( delimiter, index ) ) {
			return -1;
		}
		const from = index + delimiter.length + 1;
		const none = this.noCloserFrom.get( delimiter );
		if ( none !== undefined && from >= none ) {
			return -1;
		}
		let candidate = this.text.indexOf( delimiter, from );
		while ( candidate !== -1 ) {
			if ( this.closes( delimiter, candidate ) ) {
				return candidate;
			}
			candidate = this.text.indexOf( delimiter, candidate + 1 );
		}
		// Whether a delimiter closes depends only on its own neighbours, so
		// no later opener finds a closer past here either.
		this.noCloserFrom.set( delimiter, Math.min( from, none ?? from ) );
		return -1;
	}

	/**
	 * End of the code span opened by the backtick run at `index`, or -1.
	 * @param index  Position of the run.
	 * @param length Length of the run.
	 */
	findCodeCloser( index: number, length: number ): number {
		const key = '`' + length;
		const none = this.noCloserFrom.get( key );
		const from = index + length;
		if ( none !== undefined && from >= none ) {
			return -1;
		}
		let candidate = this.text.indexOf( '`', from );
		while ( candidate !== -1 ) {
			let end = candidate;
			while ( this.text[ end ] === '`' ) {
				end++;
			}
			if ( end - candidate === length && candidate > from ) {
				return candidate;
			}
			candidate = this.text.indexOf( '`', end );
		}
		this.noCloserFrom.set( key, Math.min( from, none ?? from ) );
		return -1;
	}
}

/**
 * Renders the inline Markdown of a block as React nodes.
 * @param text Inline Markdown text.
 * @param key  Key prefix for the produced elements.
 */
export function renderInlineMarkdown( text: string, key = 'm' ): ReactNode[] {
	return renderRange( new InlineScanner( text ), text, 0, text.length, key );
}

function renderRange(
	scanner: InlineScanner,
	text: string,
	start: number,
	end: number,
	key: string
): ReactNode[] {
	const nodes: ReactNode[] = [];
	let plain = '';
	let index = start;
	let count = 0;
	const flush = () => {
		if ( plain ) {
			nodes.push( plain );
			plain = '';
		}
	};

	while ( index < end ) {
		const char = text[ index ];
		const k = `${ key }-${ count }`;

		if ( char === '\\' && ESCAPABLE.has( text[ index + 1 ] ) ) {
			plain += text[ index + 1 ];
			index += 2;
			continue;
		}

		if ( char === '\n' ) {
			flush();
			nodes.push( <br key={ k } /> );
			count++;
			index++;
			continue;
		}

		if ( char === '`' ) {
			let runEnd = index;
			while ( text[ runEnd ] === '`' ) {
				runEnd++;
			}
			const length = runEnd - index;
			const closer = scanner.findCodeCloser( index, length );
			if ( closer !== -1 && closer < end ) {
				const code = text.slice( runEnd, closer );
				flush();
				nodes.push( <code key={ k }>{ code.trim() || code }</code> );
				count++;
				index = closer + length;
			} else {
				plain += text.slice( index, runEnd );
				index = runEnd;
			}
			continue;
		}

		let matched = false;
		for ( const [ delimiter, Tag ] of DELIMITERS ) {
			if ( ! text.startsWith( delimiter, index ) ) {
				continue;
			}
			const closer = scanner.findCloser( delimiter, index );
			if ( closer === -1 || closer + delimiter.length > end ) {
				continue;
			}
			flush();
			nodes.push(
				<Tag key={ k }>
					{ renderRange(
						scanner,
						text,
						index + delimiter.length,
						closer,
						k
					) }
				</Tag>
			);
			count++;
			index = closer + delimiter.length;
			matched = true;
			break;
		}
		if ( ! matched ) {
			plain += char;
			index++;
		}
	}
	flush();
	return nodes;
}
