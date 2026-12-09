/*
 * SPDX-FileCopyrightText: 2024 Zextras <https://www.zextras.com>
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import React from 'react';

import { combineReducers, configureStore } from '@reduxjs/toolkit';
import { act, screen, waitFor } from '@testing-library/react';
import { useFolderStore } from '@zextras/carbonio-ui-commons';
import { keyBy } from 'lodash';

import { sendResponse } from '../invite-reply-actions';
import { buildMailMessageType, MESSAGE_TYPE } from '../invite-test-utils';
import InviteReplyPart from './invite-reply-part';
import * as shell from '../../../../__mocks__/@zextras/carbonio-shell-ui';
import { setupTest } from '@test-setup';
import { generateRoots } from '@test-utils/folders/roots-generator';
import defaultSettings from '@test-utils/settings/default-settings';
import { MESSAGE_METHOD } from 'constants/api';
import { reducers } from 'store/redux';
import mockedData from 'test/generators';

vi.mock('../invite-reply-actions');

const SECONDARY_CALENDAR_NAME = 'Secondary Calendar';
const SHARED_CALENDAR_NAME = 'Shared Calendar';
const CALENDAR_SELECTOR_TEST_ID = 'calendar-selector';

const store = configureStore({ reducer: combineReducers(reducers) });
const roots = generateRoots();
const { defaultCalendar } = mockedData.calendars;
const secondaryCalendar = mockedData.calendars.getCalendar({
	id: '11',
	name: SECONDARY_CALENDAR_NAME,
	color: 3,
	perm: 'rwidx'
});
const sharedCalendar = mockedData.calendars.getCalendar({
	id: '12',
	name: SHARED_CALENDAR_NAME,
	owner: 'owner@example.com',
	perm: 'rwidx',
	isLink: true
});

const setupFoldersStore = (): void => {
	useFolderStore.setState(() => ({
		folders: {
			...keyBy(roots, 'id'),
			[defaultCalendar.id]: defaultCalendar,
			[secondaryCalendar.id]: secondaryCalendar,
			[sharedCalendar.id]: sharedCalendar
		}
	}));
};

describe('InviteReplyPart - Calendar Selection', () => {
	beforeEach(() => {
		setupFoldersStore();
	});

	describe('Calendar selector rendering', () => {
		test('renders calendar selector component', async () => {
			const mailMsg = buildMailMessageType(MESSAGE_METHOD.REQUEST, MESSAGE_TYPE.SINGLE, false);
			setupTest(<InviteReplyPart inviteId={mailMsg.id} message={mailMsg} />, { store });

			const calendarSelector = await screen.findByTestId(CALENDAR_SELECTOR_TEST_ID);
			expect(calendarSelector).toBeVisible();
		});

		test('displays "Scheduled in" label for calendar selector', async () => {
			const mailMsg = buildMailMessageType(MESSAGE_METHOD.REQUEST, MESSAGE_TYPE.SINGLE, false);
			setupTest(<InviteReplyPart inviteId={mailMsg.id} message={mailMsg} />, { store });

			const scheduledInLabel = await screen.findByText('Scheduled in');
			expect(scheduledInLabel).toBeVisible();
		});

		test("displays the user's default calendar as initially selected", async () => {
			const mailMsg = buildMailMessageType(MESSAGE_METHOD.REQUEST, MESSAGE_TYPE.SINGLE, false);

			setupTest(<InviteReplyPart inviteId={mailMsg.id} message={mailMsg} />, { store });

			const calendarSelector = await screen.findByTestId(CALENDAR_SELECTOR_TEST_ID);
			expect(calendarSelector).toBeVisible();

			await waitFor(() => {
				expect(screen.getByText('Calendar')).toBeVisible();
			});
		});
	});

	describe('Calendar selection interaction', () => {
		test('initializes with the default calendar selected and maintains state when accepting without calendar change', async () => {
			const mailMsg = buildMailMessageType(MESSAGE_METHOD.REQUEST, MESSAGE_TYPE.SINGLE, false);
			setupTest(<InviteReplyPart inviteId={mailMsg.id} message={mailMsg} />, { store });

			await waitFor(() => {
				expect(screen.getByText('Calendar')).toBeVisible();
			});

			const acceptButton = await screen.findByRole('button', { name: /Accept/i });
			expect(acceptButton).toBeEnabled();
		});

		describe('Default calendar preference', () => {
			beforeEach(() => {
				shell.getUserSettings.mockImplementation(() => ({
					...defaultSettings,
					prefs: {
						...defaultSettings.prefs,
						zimbraPrefDefaultCalendarId: secondaryCalendar.id
					}
				}));
			});

			afterEach(() => {
				shell.getUserSettings.mockImplementation(() => defaultSettings);
			});

			test('displays the calendar matching zimbraPrefDefaultCalendarId, not the main calendar', async () => {
				const mailMsg = buildMailMessageType(MESSAGE_METHOD.REQUEST, MESSAGE_TYPE.SINGLE, false);
				setupTest(<InviteReplyPart inviteId={mailMsg.id} message={mailMsg} />, { store });

				await waitFor(() => {
					expect(screen.getByText(SECONDARY_CALENDAR_NAME)).toBeVisible();
				});
				expect(screen.queryByText(/^Calendar$/i)).not.toBeInTheDocument();
			});

			test('accepts the invite into the calendar matching zimbraPrefDefaultCalendarId', async () => {
				const mailMsg = buildMailMessageType(MESSAGE_METHOD.REQUEST, MESSAGE_TYPE.SINGLE, false);
				const { user } = setupTest(<InviteReplyPart inviteId={mailMsg.id} message={mailMsg} />, {
					store
				});

				const acceptButton = await screen.findByRole('button', { name: /Accept/i });
				await user.click(acceptButton);

				expect(vi.mocked(sendResponse)).toHaveBeenCalledWith(
					expect.objectContaining({
						activeCalendar: expect.objectContaining({ id: secondaryCalendar.id })
					})
				);
			});

			test('displays the calendar matching zimbraPrefDefaultCalendarId when calendars are loaded after the first render', async () => {
				useFolderStore.setState(() => ({ folders: {} }));
				const mailMsg = buildMailMessageType(MESSAGE_METHOD.REQUEST, MESSAGE_TYPE.SINGLE, false);
				setupTest(<InviteReplyPart inviteId={mailMsg.id} message={mailMsg} />, { store });

				act(() => {
					setupFoldersStore();
				});

				expect(await screen.findByText(SECONDARY_CALENDAR_NAME)).toBeVisible();
			});

			test('accepts the invite into the calendar matching zimbraPrefDefaultCalendarId when calendars are loaded after the first render', async () => {
				useFolderStore.setState(() => ({ folders: {} }));
				const mailMsg = buildMailMessageType(MESSAGE_METHOD.REQUEST, MESSAGE_TYPE.SINGLE, false);
				const { user } = setupTest(<InviteReplyPart inviteId={mailMsg.id} message={mailMsg} />, {
					store
				});

				act(() => {
					setupFoldersStore();
				});
				await user.click(await screen.findByRole('button', { name: /Accept/i }));

				expect(vi.mocked(sendResponse)).toHaveBeenCalledWith(
					expect.objectContaining({
						activeCalendar: expect.objectContaining({ id: secondaryCalendar.id })
					})
				);
			});
		});

		test('allows user to select a different calendar', async () => {
			const mailMsg = buildMailMessageType(MESSAGE_METHOD.REQUEST, MESSAGE_TYPE.SINGLE, false);

			const { user } = setupTest(<InviteReplyPart inviteId={mailMsg.id} message={mailMsg} />, {
				store
			});

			const calendarSelector = await screen.findByTestId(CALENDAR_SELECTOR_TEST_ID);
			expect(calendarSelector).toBeVisible();

			await user.click(screen.getByText(/^Calendar$/i));
			await user.click(screen.getAllByText(/secondary calendar/i)[0]);

			await waitFor(() => {
				expect(screen.getByText(SECONDARY_CALENDAR_NAME)).toBeVisible();
			});
		});

		test('shows shared calendars with write permission in calendar list', async () => {
			const mailMsg = buildMailMessageType(MESSAGE_METHOD.REQUEST, MESSAGE_TYPE.SINGLE, false);

			const { user } = setupTest(<InviteReplyPart inviteId={mailMsg.id} message={mailMsg} />, {
				store
			});

			await user.click(screen.getByText(/^Calendar$/i));

			const sharedCalOptions = await screen.findAllByText(/Shared Calendar/i);
			expect(sharedCalOptions[0]).toBeVisible();
		});

		test('persists calendar selection across multiple changes', async () => {
			const mailMsg = buildMailMessageType(MESSAGE_METHOD.REQUEST, MESSAGE_TYPE.SINGLE, false);

			const { user } = setupTest(<InviteReplyPart inviteId={mailMsg.id} message={mailMsg} />, {
				store
			});

			await user.click(screen.getByText(/^Calendar$/i));
			await user.click((await screen.findAllByText(new RegExp(SECONDARY_CALENDAR_NAME, 'i')))[0]);
			await waitFor(() => {
				expect(screen.getByText(SECONDARY_CALENDAR_NAME)).toBeVisible();
			});

			await user.click(screen.getAllByText(/Secondary Calendar/i)[0]);
			await user.click((await screen.findAllByText(/Shared Calendar/i))[0]);
			await waitFor(() => {
				expect(screen.getByText(SHARED_CALENDAR_NAME)).toBeVisible();
			});

			await user.click(screen.getAllByText(/Shared Calendar/i)[0]);
			await user.click(await screen.findByText(/^Calendar$/i));
			await waitFor(() => {
				expect(screen.getByText('Calendar')).toBeVisible();
			});
		});
	});

	describe('Component features', () => {
		test('renders notify organizer checkbox that is checked by default', async () => {
			const mailMsg = buildMailMessageType(MESSAGE_METHOD.REQUEST, MESSAGE_TYPE.SINGLE, false);

			setupTest(<InviteReplyPart inviteId={mailMsg.id} message={mailMsg} />, { store });

			expect(await screen.findByText(/Notify Organizer/i)).toBeVisible();
			expect(await screen.findByTestId('icon: CheckmarkSquare')).toBeVisible();
		});

		test('renders action buttons for accept, tentative, decline, and propose new time', async () => {
			const mailMsg = buildMailMessageType(MESSAGE_METHOD.REQUEST, MESSAGE_TYPE.SINGLE, false);

			setupTest(<InviteReplyPart inviteId={mailMsg.id} message={mailMsg} />, { store });

			expect(await screen.findByRole('button', { name: /Accept/i })).toBeVisible();
			expect(screen.getByRole('button', { name: /Tentative/i })).toBeVisible();
			expect(screen.getByRole('button', { name: /Decline/i })).toBeVisible();
			expect(screen.getByRole('button', { name: /Propose new time/i })).toBeVisible();
		});

		test('calendar selection state is independent of notify organizer checkbox state', async () => {
			const mailMsg = buildMailMessageType(MESSAGE_METHOD.REQUEST, MESSAGE_TYPE.SINGLE, false);

			const { user } = setupTest(<InviteReplyPart inviteId={mailMsg.id} message={mailMsg} />, {
				store
			});

			await user.click(screen.getByText(/^Calendar$/i));
			await user.click((await screen.findAllByText(/Secondary Calendar/i))[0]);
			await waitFor(() => {
				expect(screen.getByText(SECONDARY_CALENDAR_NAME)).toBeVisible();
			});

			const notifyCheckbox = screen.getByTestId('checkbox');
			await user.click(notifyCheckbox);

			expect(screen.getByText(SECONDARY_CALENDAR_NAME)).toBeVisible();
			await waitFor(() => {
				expect(screen.getByTestId('icon: Square')).toBeVisible();
			});

			await user.click(notifyCheckbox);

			expect(screen.getByText(SECONDARY_CALENDAR_NAME)).toBeVisible();
			await waitFor(() => {
				expect(screen.getByTestId('icon: CheckmarkSquare')).toBeVisible();
			});
		});
	});

	describe('Decline message (m parameter)', () => {
		beforeEach(() => {
			vi.mocked(sendResponse).mockReturnValue(undefined as any);
		});

		it('passes m with subject containing "Declined" when clicking Decline with notifyOrganizer checked', async () => {
			const mailMsg = buildMailMessageType(MESSAGE_METHOD.REQUEST, MESSAGE_TYPE.SINGLE, false);
			const { user } = setupTest(<InviteReplyPart inviteId={mailMsg.id} message={mailMsg} />, {
				store
			});

			const declineButton = await screen.findByRole('button', { name: /Decline/i });
			await user.click(declineButton);

			expect(vi.mocked(sendResponse)).toHaveBeenCalledWith(
				expect.objectContaining({
					action: 'DECLINE',
					notifyOrganizer: true,
					m: expect.objectContaining({
						su: expect.stringContaining('Declined')
					})
				})
			);
		});

		it('calls sendResponse with notifyOrganizer false when Decline is clicked with notifyOrganizer unchecked', async () => {
			const mailMsg = buildMailMessageType(MESSAGE_METHOD.REQUEST, MESSAGE_TYPE.SINGLE, false);
			const { user } = setupTest(<InviteReplyPart inviteId={mailMsg.id} message={mailMsg} />, {
				store
			});

			const notifyCheckbox = await screen.findByTestId('checkbox');
			await user.click(notifyCheckbox);

			const declineButton = await screen.findByRole('button', { name: /Decline/i });
			await user.click(declineButton);

			const call = vi.mocked(sendResponse).mock.calls[0][0];
			expect(call).toMatchObject({ action: 'DECLINE', notifyOrganizer: false });
			expect(call).not.toHaveProperty('m');
		});

		it('passes m with "Accepted" subject when clicking Accept with notifyOrganizer checked', async () => {
			const mailMsg = buildMailMessageType(MESSAGE_METHOD.REQUEST, MESSAGE_TYPE.SINGLE, false);
			const { user } = setupTest(<InviteReplyPart inviteId={mailMsg.id} message={mailMsg} />, {
				store
			});

			const acceptButton = await screen.findByRole('button', { name: /Accept/i });
			await user.click(acceptButton);

			expect(vi.mocked(sendResponse)).toHaveBeenCalledWith(
				expect.objectContaining({
					action: 'ACCEPT',
					notifyOrganizer: true,
					m: expect.objectContaining({ su: expect.stringContaining('Accepted') })
				})
			);
		});

		it('passes m with "Tentative" subject when clicking Tentative with notifyOrganizer checked', async () => {
			const mailMsg = buildMailMessageType(MESSAGE_METHOD.REQUEST, MESSAGE_TYPE.SINGLE, false);
			const { user } = setupTest(<InviteReplyPart inviteId={mailMsg.id} message={mailMsg} />, {
				store
			});

			const tentativeButton = await screen.findByRole('button', { name: /Tentative/i });
			await user.click(tentativeButton);

			expect(vi.mocked(sendResponse)).toHaveBeenCalledWith(
				expect.objectContaining({
					action: 'TENTATIVE',
					notifyOrganizer: true,
					m: expect.objectContaining({ su: expect.stringContaining('Tentative') })
				})
			);
		});

		it('passes mp in m when declining a single event', async () => {
			const mailMsg = buildMailMessageType(MESSAGE_METHOD.REQUEST, MESSAGE_TYPE.SINGLE, false);
			const { user } = setupTest(<InviteReplyPart inviteId={mailMsg.id} message={mailMsg} />, {
				store
			});

			await user.click(await screen.findByRole('button', { name: /Decline/i }));

			const call = vi.mocked(sendResponse).mock.calls[0][0] as Extract<
				Parameters<typeof sendResponse>[0],
				{ notifyOrganizer: true }
			>;
			expect(call.m.mp).toBeDefined();
		});

		it('passes m with e containing organizer as "to" and invitee as "from" when declining', async () => {
			const mailMsg = buildMailMessageType(MESSAGE_METHOD.REQUEST, MESSAGE_TYPE.SINGLE, false);
			const { user } = setupTest(<InviteReplyPart inviteId={mailMsg.id} message={mailMsg} />, {
				store
			});

			await user.click(await screen.findByRole('button', { name: /Decline/i }));

			const call = vi.mocked(sendResponse).mock.calls[0][0] as Extract<
				Parameters<typeof sendResponse>[0],
				{ notifyOrganizer: true }
			>;
			expect(call.m.e).toEqual(
				expect.arrayContaining([
					expect.objectContaining({ t: 't', a: 'sender@mail.com' }),
					expect.objectContaining({ t: 'f', a: expect.stringContaining('@') })
				])
			);
		});

		it('does not include m when notifyOrganizer is unchecked', async () => {
			const mailMsg = buildMailMessageType(MESSAGE_METHOD.REQUEST, MESSAGE_TYPE.SINGLE, false);
			const { user } = setupTest(<InviteReplyPart inviteId={mailMsg.id} message={mailMsg} />, {
				store
			});

			const notifyCheckbox = await screen.findByTestId('checkbox');
			await user.click(notifyCheckbox);

			await user.click(await screen.findByRole('button', { name: /Decline/i }));

			const call = vi.mocked(sendResponse).mock.calls[0][0];
			expect(call).not.toHaveProperty('m');
		});

		it('includes "instance" in mp body when replying to a single event invite', async () => {
			const mailMsg = buildMailMessageType(MESSAGE_METHOD.REQUEST, MESSAGE_TYPE.SINGLE, false);
			const { user } = setupTest(<InviteReplyPart inviteId={mailMsg.id} message={mailMsg} />, {
				store
			});

			await user.click(await screen.findByRole('button', { name: /Decline/i }));

			const call = vi.mocked(sendResponse).mock.calls[0][0] as Extract<
				Parameters<typeof sendResponse>[0],
				{ notifyOrganizer: true }
			>;
			expect(call.m.mp?.mp?.[0]?.content).toContain('instance');
		});

		it('includes "series" in mp body when replying to a series invite', async () => {
			const mailMsg = buildMailMessageType(MESSAGE_METHOD.REQUEST, MESSAGE_TYPE.SERIES, false);
			const { user } = setupTest(<InviteReplyPart inviteId={mailMsg.id} message={mailMsg} />, {
				store
			});

			await user.click(await screen.findByRole('button', { name: /Decline/i }));

			const call = vi.mocked(sendResponse).mock.calls[0][0] as Extract<
				Parameters<typeof sendResponse>[0],
				{ notifyOrganizer: true }
			>;
			expect(call.m.mp?.mp?.[0]?.content).toContain('series');
		});

		it('includes "instance" in mp body when replying to a recurrent exception invite', async () => {
			const mailMsg = buildMailMessageType(MESSAGE_METHOD.REQUEST, MESSAGE_TYPE.EXCEPT, false);
			const { user } = setupTest(<InviteReplyPart inviteId={mailMsg.id} message={mailMsg} />, {
				store
			});

			await user.click(await screen.findByRole('button', { name: /Decline/i }));

			const call = vi.mocked(sendResponse).mock.calls[0][0] as Extract<
				Parameters<typeof sendResponse>[0],
				{ notifyOrganizer: true }
			>;
			expect(call.m.mp?.mp?.[0]?.content).toContain('instance');
		});

		it('includes a formatted date in mp body when replying to an invite', async () => {
			const mailMsg = buildMailMessageType(MESSAGE_METHOD.REQUEST, MESSAGE_TYPE.SINGLE, false);
			const { user } = setupTest(<InviteReplyPart inviteId={mailMsg.id} message={mailMsg} />, {
				store
			});

			await user.click(await screen.findByRole('button', { name: /Decline/i }));

			const call = vi.mocked(sendResponse).mock.calls[0][0] as Extract<
				Parameters<typeof sendResponse>[0],
				{ notifyOrganizer: true }
			>;
			expect(call.m.mp?.mp?.[0]?.content).toMatch(/2024/);
		});
	});

	describe('Calendar selector configuration', () => {
		test('excludes trash calendars from calendar selector options', async () => {
			const trashCalendar = mockedData.calendars.getCalendar({
				id: '3',
				name: 'Trash',
				absFolderPath: '/Trash'
			});

			useFolderStore.setState((state) => ({
				folders: {
					...state.folders,
					[trashCalendar.id]: trashCalendar
				}
			}));

			const mailMsg = buildMailMessageType(MESSAGE_METHOD.REQUEST, MESSAGE_TYPE.SINGLE, false);

			const { user } = setupTest(<InviteReplyPart inviteId={mailMsg.id} message={mailMsg} />, {
				store
			});

			await user.click(screen.getByText(/^Calendar$/i));

			expect(screen.queryByText(/^Trash$/i)).not.toBeInTheDocument();
		});
	});

	describe('reply buttons row layout', () => {
		test('does not allow the buttons row to shrink below its content size', async () => {
			const mailMsg = buildMailMessageType(MESSAGE_METHOD.REQUEST, MESSAGE_TYPE.SINGLE, false);
			setupTest(<InviteReplyPart inviteId={mailMsg.id} message={mailMsg} />, { store });

			const buttonsRow = await screen.findByTestId('invite-reply-buttons-row');

			expect(buttonsRow).toHaveStyle('flex-shrink: 0');
		});
	});
});
