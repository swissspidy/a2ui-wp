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
	/**
	 * Per delimiter and range end, the position from which no closer exists
	 * before that end.
	 */
	private readonly noCloserFrom = new Map< string, number >();

	/**
	 * Characters the scanner may still inspect while looking for closers.
	 * Once spent, the remaining delimiters render as plain text, so no input
	 * can keep the page busy.
	 */
	private budget: number;

	constructor( private readonly text: string ) {
		this.budget = 10_000 + 32 * text.length;
	}

	/**
	 * Position of the next `needle` at or after `from` that ends by `end`,
	 * or -1. Unlike `indexOf()`, it never looks past `end`.
	 * @param needle Text to look for.
	 * @param from   First position to look at.
	 * @param end    End of the range.
	 */
	private find( needle: string, from: number, end: number ): number {
		const last = end - needle.length;
		for ( let index = from; index <= last; index++ ) {
			if ( --this.budget < 0 ) {
				return -1;
			}
			if ( this.text.startsWith( needle, index ) ) {
				return index;
			}
		}
		return -1;
	}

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
		if ( isSpace( before ) || this.isEscaped( index ) ) {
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
	 * Whether the character at `index` is escaped by an odd number of
	 * backslashes.
	 * @param index Position of the character.
	 */
	private isEscaped( index: number ): boolean {
		let backslashes = 0;
		while ( this.text[ index - 1 - backslashes ] === '\\' ) {
			backslashes++;
		}
		return backslashes % 2 === 1;
	}

	/**
	 * Looks up whether an earlier search already found that no closer
	 * exists between `from` and `end`.
	 * @param key  Delimiter key.
	 * @param from First position a closer may start at.
	 * @param end  End of the range the closer has to fit in.
	 */
	private exhausted( key: string, from: number, end: number ): boolean {
		const none = this.noCloserFrom.get( `${ key }@${ end }` );
		return none !== undefined && from >= none;
	}

	/**
	 * Records that no closer exists between `from` and `end`. Whether a
	 * delimiter closes depends only on its own neighbours, so no later
	 * opener in the same range finds one either.
	 * @param key  Delimiter key.
	 * @param from First position a closer may start at.
	 * @param end  End of the range the closer has to fit in.
	 */
	private exhaust( key: string, from: number, end: number ): void {
		const id = `${ key }@${ end }`;
		this.noCloserFrom.set(
			id,
			Math.min( from, this.noCloserFrom.get( id ) ?? from )
		);
	}

	/**
	 * Position of the closer for an opener at `index` that ends by `end`,
	 * or -1.
	 * @param delimiter Delimiter.
	 * @param index     Position of the opener.
	 * @param end       End of the range the closer has to fit in.
	 */
	findCloser( delimiter: Delimiter, index: number, end: number ): number {
		if ( ! this.opens( delimiter, index ) ) {
			return -1;
		}
		const from = index + delimiter.length + 1;
		if ( this.budget < 0 || this.exhausted( delimiter, from, end ) ) {
			return -1;
		}
		let candidate = this.find( delimiter, from, end );
		while ( candidate !== -1 ) {
			if ( this.closes( delimiter, candidate ) ) {
				return candidate;
			}
			candidate = this.find( delimiter, candidate + 1, end );
		}
		this.exhaust( delimiter, from, end );
		return -1;
	}

	/**
	 * Start of the backtick run that closes the code span opened by the run
	 * at `index`, if it ends by `end`, or -1.
	 * @param index  Position of the run.
	 * @param length Length of the run.
	 * @param end    End of the range the code span has to fit in.
	 */
	findCodeCloser( index: number, length: number, end: number ): number {
		const key = '`' + length;
		const from = index + length;
		if ( this.budget < 0 || this.exhausted( key, from, end ) ) {
			return -1;
		}
		let candidate = this.find( '`', from, end );
		while ( candidate !== -1 ) {
			let runEnd = candidate;
			while ( runEnd < end && this.text[ runEnd ] === '`' ) {
				runEnd++;
				this.budget--;
			}
			if (
				runEnd - candidate === length &&
				this.text[ runEnd ] !== '`' &&
				candidate > from
			) {
				return candidate;
			}
			candidate = this.find( '`', runEnd, end );
		}
		this.exhaust( key, from, end );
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
			const closer = scanner.findCodeCloser( index, length, end );
			if ( closer !== -1 ) {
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
			const closer = scanner.findCloser( delimiter, index, end );
			if ( closer === -1 ) {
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
