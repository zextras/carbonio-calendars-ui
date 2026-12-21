/*
 * SPDX-FileCopyrightText: 2026 Zextras <https://www.zextras.com>
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */

/**
 * Whether the value is an absolute http or https URL.
 */
export const isHttpUrl = (url: string | undefined): url is string =>
	!!url && /^https?:\/\//i.test(url);
