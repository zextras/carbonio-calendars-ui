/*
 * SPDX-FileCopyrightText: 2026 Zextras <https://www.zextras.com>
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import { isHttpUrl } from './url';

describe('isHttpUrl', () => {
	test.each`
		url
		${'http://example.com/room'}
		${'https://example.com/room'}
		${'HTTPS://example.com/room'}
	`('returns true for $url', ({ url }) => {
		expect(isHttpUrl(url)).toBe(true);
	});

	test.each`
		url
		${undefined}
		${''}
		${'ftp://example.com/room'}
		${'mailto:room@example.com'}
		${'tel:+390000000000'}
		${'//example.com/room'}
		${'/room'}
		${'example.com/room'}
		${' https://example.com/room'}
	`('returns false for $url', ({ url }) => {
		expect(isHttpUrl(url)).toBe(false);
	});
});
