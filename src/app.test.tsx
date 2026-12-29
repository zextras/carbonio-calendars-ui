/*
 * SPDX-FileCopyrightText: 2026 Zextras <https://www.zextras.com>
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import React from 'react';

import { act, waitFor } from '@testing-library/react';
import { registerComponents, registerFunctions } from '@zextras/carbonio-shell-ui';
import { useFolderStore } from '@zextras/carbonio-ui-commons';

import App from './app';
import { setupTest } from '@test-setup';
import { createSoapAPIInterceptor } from '@test-utils/network/msw/create-api-interceptor';
import mockedData from 'test/generators';

// the folders are set by the test, not fetched
vi.mock('@zextras/carbonio-ui-commons', async (importOriginal) => ({
	...(await importOriginal<typeof import('@zextras/carbonio-ui-commons')>()),
	useInitializeFolders: vi.fn()
}));
// the soap-lib mock has no useInfoRefresh, which the tags initializer needs
vi.mock('view/tags/initialize-tags', () => ({ InitializeTags: (): null => null }));

describe('App', () => {
	test('does not register the invites-reply component again when the calendars change', async () => {
		createSoapAPIInterceptor('GetCalendarGroups', { group: [] });
		setupTest(<App />);
		await waitFor(() =>
			expect(registerComponents).toHaveBeenCalledWith(
				expect.objectContaining({ id: 'invites-reply' })
			)
		);
		const functionRegistrationsBeforeChange = vi.mocked(registerFunctions).mock.calls.length;
		const { defaultCalendar } = mockedData.calendars;

		act(() => {
			useFolderStore.setState(() => ({ folders: { [defaultCalendar.id]: defaultCalendar } }));
		});

		await waitFor(() =>
			expect(vi.mocked(registerFunctions).mock.calls.length).toBeGreaterThan(
				functionRegistrationsBeforeChange
			)
		);
		const inviteReplyRegistrations = vi
			.mocked(registerComponents)
			.mock.calls.filter(([integration]) => integration.id === 'invites-reply');
		expect(inviteReplyRegistrations).toHaveLength(1);
	});
});
