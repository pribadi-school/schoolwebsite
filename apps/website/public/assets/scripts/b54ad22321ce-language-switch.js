/**
 * ID/EN language switch, inserted next to the header's Admission button.
 *
 * The header is Elementor Theme Builder content shared by every page, so
 * this never edits Elementor's stored data - it only inserts a small DOM
 * node into the rendered page and reads/writes a cookie. See the docblock
 * above oceanwp_child_current_lang() in functions.php for the full scope
 * decision (homepage content is bilingual; other pages are not, yet).
 *
 * `oceanwpChildLang.current` is localized from PHP (wp_localize_script),
 * not re-derived from document.cookie here - PHP already parsed the same
 * cookie to decide which language to render, so that is the single source
 * of truth for "what language is this page actually showing right now".
 */
( function () {
	'use strict';

	var current = ( window.oceanwpChildLang && oceanwpChildLang.current === 'en' ) ? 'en' : 'id';

	/*
	 * The header's nav is Elementor content, authored in English by
	 * default (that's what ships when hp_lang is unset/'id'). So the
	 * translation direction here is backwards from hp_t() in PHP: when
	 * the visitor's choice is Indonesian, this swaps the English labels
	 * to Indonesian client-side; in English mode there is nothing to do,
	 * the nav already reads correctly as authored.
	 */
	var NAV_ID_TEXT = {
		'About Us': 'Tentang Kami',
		'Schools': 'Sekolah',
		'Elementary': 'SD',
		'Junior High School': 'SMP',
		'Senior High School': 'SMA',
		'Community': 'Komunitas',
		'Programs': 'Program',
		'Parents Club': 'Klub Orang Tua',
		'Articles': 'Artikel',
		'Careers': 'Karier',
	};

	var ADMISSION_ID_TEXT = 'DAFTAR';

	/**
	 * Replace only the first non-whitespace text node inside `el`, leaving
	 * any child elements (icons, the dropdown-caret span) untouched. A
	 * plain `el.textContent = ...` would delete that markup along with
	 * the text - "Schools" and "Community" both carry a `.sub-arrow` icon
	 * span right after their label text.
	 */
	function swapLeadingText( el, newText ) {
		for ( var i = 0; i < el.childNodes.length; i++ ) {
			var node = el.childNodes[ i ];

			if ( 3 === node.nodeType && node.textContent.trim() !== '' ) {
				node.textContent = newText;
				return;
			}
		}
	}

	function translateNavToIndonesian() {
		var header = document.getElementById( 'site-header' );

		if ( ! header ) {
			return;
		}

		// querySelectorAll, not querySelector: the same Elementor nav
		// widget renders twice (desktop row + the mobile dropdown
		// fallback), and both need the swap.
		header.querySelectorAll( '.elementor-nav-menu a.elementor-item, .elementor-nav-menu a.elementor-sub-item' ).forEach( function ( link ) {
			var label = link.textContent.trim();

			if ( Object.prototype.hasOwnProperty.call( NAV_ID_TEXT, label ) ) {
				swapLeadingText( link, NAV_ID_TEXT[ label ] );
			}
		} );

		header.querySelectorAll( '.elementor-button-text' ).forEach( function ( span ) {
			if ( 'ADMISSION' === span.textContent.trim() ) {
				span.textContent = ADMISSION_ID_TEXT;
			}
		} );
	}

	/*
	 * Switching language swaps the page's words in place, with no reload. The other language is fetched
	 * ahead of time (the server renders it for ?hl=en|id), and its text is copied onto the page that is
	 * already showing, node by node. Because the elements themselves stay put, the video keeps playing,
	 * the scroll position stays, and every carousel and animation keeps working.
	 *
	 * It only runs when both versions have exactly the same structure. If they ever differ, or anything
	 * fails, it falls back to the old behaviour: set the cookie and reload.
	 */
	var FADE_MS = 180;
	var SKIP = '[data-count-to],script,style,noscript,iframe,video,.hp-lang-switch';
	var ATTRS = [ 'alt', 'title', 'aria-label', 'placeholder', 'content' ];
	var CACHE_MS = 60000;
	var cache = {};
	var swapToken = 0;

	function reloadInLanguage() {
		document.documentElement.style.transition = 'opacity ' + FADE_MS + 'ms ease';
		document.documentElement.style.opacity = '0';

		window.setTimeout( function () {
			window.location.reload();
		}, FADE_MS );
	}

	function fetchPage( lang ) {
		var hit = cache[ lang ];

		if ( hit && Date.now() - hit.at < CACHE_MS ) {
			return hit.promise;
		}

		var url = new URL( window.location.href );
		url.searchParams.set( 'hl', lang );

		var promise = window.fetch( url.href, { credentials: 'same-origin', headers: { Accept: 'text/html' } } )
			.then( function ( response ) {
				return response.ok ? response.text() : null;
			} )
			.then( function ( html ) {
				return html ? new DOMParser().parseFromString( html, 'text/html' ) : null;
			} )
			.catch( function () {
				return null;
			} );

		cache[ lang ] = { at: Date.now(), promise: promise };
		return promise;
	}

	// A container holding only words and inline styling (bold, highlight, links). Translations place those
	// in different spots, so such a container is replaced as a whole instead of matched piece by piece.
	var INLINE = { SPAN: 1, STRONG: 1, EM: 1, B: 1, I: 1, A: 1, BR: 1, SMALL: 1, MARK: 1, SUB: 1, SUP: 1, U: 1, ABBR: 1, TIME: 1, S: 1, WBR: 1 };

	function wordsOnly( el ) {
		return Array.prototype.every.call( el.querySelectorAll( '*' ), function ( child ) {
			return INLINE[ child.tagName ];
		} );
	}

	function shape( el ) {
		return meaningful( el ).map( function ( child ) {
			return 1 === child.nodeType ? child.tagName : '#';
		} ).join( ',' );
	}

	// Elements and non-blank text only: whitespace between tags differs for no reason that matters.
	function meaningful( node ) {
		return Array.prototype.filter.call( node.childNodes, function ( child ) {
			return 1 === child.nodeType || ( 3 === child.nodeType && '' !== child.data.trim() );
		} );
	}

	function compatible( live, fresh ) {
		if ( live.nodeType !== fresh.nodeType ) {
			return false;
		}

		if ( 3 === live.nodeType ) {
			return true;
		}

		if ( live.tagName !== fresh.tagName ) {
			return false;
		}

		if ( live.matches( SKIP ) ) {
			return true;
		}

		if ( wordsOnly( live ) && wordsOnly( fresh ) ) {
			return true;
		}

		var a = meaningful( live );
		var b = meaningful( fresh );

		// A carousel may repeat its slides so it can loop; each copy matches the original it was made from.
		if ( ! b.length || a.length % b.length !== 0 ) {
			return false;
		}

		for ( var i = 0; i < a.length; i++ ) {
			if ( ! compatible( a[ i ], b[ i % b.length ] ) ) {
				return false;
			}
		}

		return true;
	}

	function copyWords( live, fresh ) {
		if ( 3 === live.nodeType ) {
			if ( live.data !== fresh.data ) {
				live.data = fresh.data;
			}

			return;
		}

		if ( live.matches( SKIP ) ) {
			return;
		}

		ATTRS.forEach( function ( name ) {
			if ( fresh.hasAttribute( name ) && live.getAttribute( name ) !== fresh.getAttribute( name ) ) {
				live.setAttribute( name, fresh.getAttribute( name ) );
			}
		} );

		if ( wordsOnly( live ) && wordsOnly( fresh ) && shape( live ) !== shape( fresh ) ) {
			live.innerHTML = fresh.innerHTML;
			return;
		}

		var a = meaningful( live );
		var b = meaningful( fresh );

		for ( var i = 0; i < a.length; i++ ) {
			copyWords( a[ i ], b[ i % b.length ] );
		}
	}

	function swapPage( doc ) {
		var live = document.querySelector( 'main' );
		var fresh = doc && doc.querySelector( 'main' );

		if ( ! live || ! fresh || ! compatible( live, fresh ) ) {
			return false;
		}

		copyWords( live, fresh );

		if ( doc.title ) {
			document.title = doc.title;
		}

		return true;
	}

	var NAV_EN_TEXT = {};

	Object.keys( NAV_ID_TEXT ).forEach( function ( english ) {
		NAV_EN_TEXT[ NAV_ID_TEXT[ english ] ] = english;
	} );

	var MENU_PAIRS = { en: { 'Buka menu': 'Open menu', 'Tutup menu': 'Close menu', 'Menu utama': 'Main menu' },
		id: { 'Open menu': 'Buka menu', 'Close menu': 'Tutup menu', 'Main menu': 'Menu utama' } };

	// The header's menu words are changed by this script, not by the server, so they are changed back and
	// forth here. The mobile menu copied them when the page loaded, so it needs the same treatment.
	function translateChrome( lang ) {
		var labels = 'id' === lang ? NAV_ID_TEXT : NAV_EN_TEXT;
		var button = 'id' === lang ? ADMISSION_ID_TEXT : 'ADMISSION';
		var header = document.getElementById( 'site-header' );

		if ( header ) {
			header.querySelectorAll( '.elementor-nav-menu a.elementor-item, .elementor-nav-menu a.elementor-sub-item' ).forEach( function ( link ) {
				var label = link.textContent.trim();

				if ( Object.prototype.hasOwnProperty.call( labels, label ) ) {
					swapLeadingText( link, labels[ label ] );
				}
			} );

			header.querySelectorAll( '.elementor-button-text' ).forEach( function ( span ) {
				if ( [ 'ADMISSION', ADMISSION_ID_TEXT ].indexOf( span.textContent.trim() ) > -1 ) {
					span.textContent = button;
				}
			} );
		}

		var panel = document.getElementById( 'hp-mobile-nav-panel' );

		if ( panel ) {
			panel.querySelectorAll( '.hp-mnav-link, .hp-mnav-group' ).forEach( function ( el ) {
				var label = el.textContent.trim();

				if ( Object.prototype.hasOwnProperty.call( labels, label ) ) {
					el.textContent = labels[ label ];
				} else if ( [ 'ADMISSION', ADMISSION_ID_TEXT ].indexOf( label ) > -1 ) {
					el.textContent = button;
				}
			} );
		}

		document.querySelectorAll( '[aria-label]' ).forEach( function ( el ) {
			var swapped = MENU_PAIRS[ lang ][ el.getAttribute( 'aria-label' ) ];

			if ( swapped ) {
				el.setAttribute( 'aria-label', swapped );
			}
		} );
	}

	function showChoice( lang ) {
		document.querySelectorAll( '.hp-lang-btn' ).forEach( function ( btn ) {
			var on = btn.textContent.trim().toLowerCase() === lang;
			btn.classList.toggle( 'is-active', on );
			btn.setAttribute( 'aria-pressed', String( on ) );
		} );
	}

	function setLanguage( lang ) {
		if ( lang === current ) {
			return;
		}

		// max-age in seconds (1 year); path=/ so it applies to every page,
		// since the switch button itself is shown on every page.
		document.cookie = 'hp_lang=' + lang + '; path=/; max-age=31536000; SameSite=Lax';

		current = lang;
		window.oceanwpChildLang = window.oceanwpChildLang || {};
		window.oceanwpChildLang.current = lang;
		window.oceanwpChildLangSwitch.current = lang;
		showChoice( lang );
		translateChrome( lang );
		document.documentElement.lang = 'id' === lang ? 'id' : 'en';

		var token = ++swapToken;

		fetchPage( lang ).then( function ( doc ) {
			if ( token !== swapToken ) {
				return; // a newer click took over
			}

			if ( ! swapPage( doc ) ) {
				reloadInLanguage();
			}
		} );
	}

	// Fetch the other language while the visitor is just looking at the page, so the switch is instant.
	function prefetchOther() {
		fetchPage( 'id' === current ? 'en' : 'id' );
	}

	function buildSwitcher() {
		var wrap = document.createElement( 'div' );
		wrap.className = 'hp-lang-switch';
		wrap.setAttribute( 'role', 'group' );
		wrap.setAttribute( 'aria-label', 'Bahasa / Language' );

		[ 'id', 'en' ].forEach( function ( lang ) {
			var btn = document.createElement( 'button' );
			btn.type = 'button';
			btn.className = 'hp-lang-btn';
			btn.textContent = lang.toUpperCase();
			btn.setAttribute( 'aria-pressed', String( lang === current ) );

			if ( lang === current ) {
				btn.classList.add( 'is-active' );
			}

			btn.addEventListener( 'click', function () {
				setLanguage( lang );
			} );

			[ 'pointerenter', 'focus', 'touchstart' ].forEach( function ( type ) {
				btn.addEventListener( type, prefetchOther, { passive: true } );
			} );

			wrap.appendChild( btn );
		} );

		return wrap;
	}

	function insertSwitcher() {
		var column = document.querySelector( '.elementor-column.btn-admission .elementor-widget-wrap' );

		if ( ! column || column.querySelector( '.hp-lang-switch' ) ) {
			return;
		}

		column.insertBefore( buildSwitcher(), column.firstChild );
	}

	// mobile-nav.js has no slot of its own for this - the desktop switch this
	// file builds lives in a column that's hidden below tablet width (see
	// style.css) - so it reuses this same builder to put a second instance
	// inside the mobile menu panel. Declared as a dependency in functions.php
	// so this assignment always runs first.
	window.oceanwpChildLangSwitch = {
		current: current,
		buildSwitcher: buildSwitcher,
	};

	function init() {
		insertSwitcher();
		window.setTimeout( prefetchOther, 1500 );

		if ( 'id' === current ) {
			translateNavToIndonesian();
		}
	}

	if ( 'loading' === document.readyState ) {
		document.addEventListener( 'DOMContentLoaded', init );
	} else {
		init();
	}

	// If this page is restored from bfcache (browser back/forward) after
	// having been faded out for a language switch, event.persisted is true
	// and none of the JS above re-runs - the inline opacity:0 from
	// setLanguage() would otherwise be the last thing left on it.
	window.addEventListener( 'pageshow', function ( event ) {
		if ( event.persisted ) {
			document.documentElement.style.transition = '';
			document.documentElement.style.opacity = '';
		}
	} );
} )();
