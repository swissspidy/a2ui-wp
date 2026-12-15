import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { parseMarkdownBlocks, renderInlineMarkdown } from '@swissspidy/a2ui-wp';

const html = ( text: string ) =>
	render( <p>{ renderInlineMarkdown( text ) }</p> ).container.innerHTML;

describe( 'Markdown', () => {
	it( 'splits headings, paragraphs and lists', () => {
		expect(
			parseMarkdownBlocks(
				'## Title\nFirst line\nsecond line\n\n- a\n- b\n\n3. c\n4. d'
			)
		).toEqual( [
			{ type: 'heading', level: 2, text: 'Title' },
			{ type: 'paragraph', text: 'First line\nsecond line' },
			{ type: 'list', ordered: false, start: 1, items: [ 'a', 'b' ] },
			{ type: 'list', ordered: true, start: 3, items: [ 'c', 'd' ] },
		] );
		expect( parseMarkdownBlocks( '#hashtag' ) ).toEqual( [
			{ type: 'paragraph', text: '#hashtag' },
		] );
	} );

	it( 'renders inline formatting as elements', () => {
		expect( html( '**bold**, *em*, _em_, ~~gone~~ and `code`' ) ).toBe(
			'<p><strong>bold</strong>, <em>em</em>, <em>em</em>, <s>gone</s> and <code>code</code></p>'
		);
		expect( html( 'a\nb' ) ).toBe( '<p>a<br>b</p>' );
		expect( html( 'snake_case_name and 2 * 3 * 4' ) ).toBe(
			'<p>snake_case_name and 2 * 3 * 4</p>'
		);
		expect( html( '\\*literal\\*' ) ).toBe( '<p>*literal*</p>' );
		expect( html( '*a\\* b*' ) ).toBe( '<p><em>a* b</em></p>' );
		expect( html( '``a ` b`` and `unclosed' ) ).toBe(
			'<p><code>a ` b</code> and `unclosed</p>'
		);
	} );

	it( 'renders unmatched delimiters in linear time', () => {
		for ( const text of [
			'`'.repeat( 20000 ),
			'`a``'.repeat( 5000 ),
			'**a'.repeat( 7000 ),
			'*a'.repeat( 10000 ),
			'_a '.repeat( 7000 ),
			// Every inner `_` used to search up to the outer closer.
			'_a '.repeat( 8000 ) + 'b_',
			// Every inner `_` used to scan to the one far away.
			'*x _y* '.repeat( 5000 ) + ' '.repeat( 50000 ) + 'z_',
		] ) {
			const start = performance.now();
			renderInlineMarkdown( text );
			expect( performance.now() - start ).toBeLessThan( 1000 );
		}
	} );

	it( 'never renders HTML, links or images', () => {
		expect(
			html( '<img src=x onerror=alert(1)> [link](https://x) ![i](y)' )
		).toBe(
			'<p>&lt;img src=x onerror=alert(1)&gt; [link](https://x) ![i](y)</p>'
		);
	} );
} );
