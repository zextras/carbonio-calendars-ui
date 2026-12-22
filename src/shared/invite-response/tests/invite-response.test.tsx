/*
 * SPDX-FileCopyrightText: 2024 Zextras <https://www.zextras.com>
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import React from 'react';

import { combineReducers, configureStore } from '@reduxjs/toolkit';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { t } from '@zextras/carbonio-shell-ui';
import { FOLDERS, useFolderStore } from '@zextras/carbonio-ui-commons';
import { parse } from 'date-fns';
import { keyBy, values } from 'lodash';
import { DefaultBodyType, http, HttpResponse } from 'msw';

import * as handler from '../../../commons/get-appointment';
import { formatInviteChangesText } from '../../../commons/invite-changes-text';
import { getSetupServer } from '@jest-setup';
import * as mockshell from '@test-mocks/@zextras/carbonio-shell-ui';
import { mockUseHistoryNavigation } from '@test-utils/routing/use-history-navigation-mock';
import { setupTest } from '@test-setup';
import { generateRoots } from '@test-utils/folders/roots-generator';
import {
	createAPIInterceptor,
	createSoapAPIInterceptor
} from '@test-utils/network/msw/create-api-interceptor';
import { MESSAGE_METHOD } from 'constants/api';
import { InviteResponse } from 'shared/invite-response/invite-response';
import {
	buildMailMessageType,
	MESSAGE_TYPE,
	setupServerSingleEventResponse
} from 'shared/invite-response/invite-test-utils';
import * as getFreeBusyResponseHandler from 'soap/get-free-busy-request';
import * as getMsgHandler from 'soap/get-message-request';
import * as moveAppointmentHandler from 'store/actions/move-appointment';
import * as modifyAppointmentHandler from 'store/actions/new-modify-appointment';
import * as sendInviteResponseHandler from 'store/actions/send-invite-response';
import { reducers } from 'store/redux';
import { useProposalRepliesStore } from 'store/zustand/proposal-replies-store';
import mockedData from 'test/generators';
import {
	exceptionAppointmentAllDayResponse,
	exceptionAppointmentResponse,
	seriesAppointmentAllDayResponse,
	seriesAppointmentResponse,
	singleAppointmentAllDayResponse,
	singleAppointmentResponse
} from 'test/mocks/network/msw/handle-get-appointment';
import {
	seriesGetMsgAllDayResponse,
	seriesGetMsgResponse,
	singleGetMsgAllDayResponse,
	singleGetMsgResponse
} from 'test/mocks/network/msw/handle-get-invite';
import { handleModifyAppointmentRequest } from 'test/mocks/network/msw/handle-modify-appointment';
import { InviteResponseArguments } from 'types/integrations';

const roots = generateRoots();
const folder = mockedData.calendars.defaultCalendar;
const folder2 = mockedData.calendars.getCalendar();

const setupFoldersStore = (): void => {
	useFolderStore.setState(() => ({
		folders: {
			...keyBy(roots, 'id'),
			[folder.id]: folder,
			[folder2.id]: folder2
		}
	}));
};

// the default message has no appointment id, so the appointment is never fetched
const buildRequestMessageWithAppointment = (): InviteResponseArguments['mailMsg'] => {
	const mailMsg = buildMailMessageType(MESSAGE_METHOD.REQUEST, MESSAGE_TYPE.SINGLE, false);
	const [invite] = mailMsg.invite;
	return {
		...mailMsg,
		invite: [{ ...invite, comp: [{ ...invite.comp[0], apptId: '1484' }] }]
	};
};

describe('invite response component', () => {
	beforeEach(() => {
		// the store is module scoped on purpose, so it has to be cleared between tests
		useProposalRepliesStore.setState({ proposalReplies: {} });
	});

	describe('case invitation email', () => {
		test('have a container with border of 0.0625rem solid regular', async () => {
			setupFoldersStore();
			const mailMsg = buildMailMessageType(MESSAGE_METHOD.REQUEST, MESSAGE_TYPE.SINGLE, false);
			const store = configureStore({ reducer: combineReducers(reducers) });
			setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
				store
			});
			const container = await screen.findByTestId('invite-response');
			expect(container).toHaveStyleRule('border', '0.0625rem solid #cfd5dc');
		});
		test('have a container with border radius of 0.875rem', async () => {
			setupFoldersStore();
			const mailMsg = buildMailMessageType(MESSAGE_METHOD.REQUEST, MESSAGE_TYPE.SINGLE, false);
			const store = configureStore({ reducer: combineReducers(reducers) });
			setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
				store
			});
			const container = await screen.findByTestId('invite-response');
			expect(container).toHaveStyleRule('border-radius', '0.875rem');
		});
		test('have a container with margin extrasmall', async () => {
			setupFoldersStore();
			const mailMsg = buildMailMessageType(MESSAGE_METHOD.REQUEST, MESSAGE_TYPE.SINGLE, false);
			const store = configureStore({ reducer: combineReducers(reducers) });
			setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
				store
			});
			const container = await screen.findByTestId('invite-response');
			expect(container).toHaveStyleRule('margin', '0.25rem');
		});
		test('have a container with padding extralarge', async () => {
			setupFoldersStore();
			const mailMsg = buildMailMessageType(MESSAGE_METHOD.REQUEST, MESSAGE_TYPE.SINGLE, false);
			const store = configureStore({ reducer: combineReducers(reducers) });
			setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
				store
			});
			const container = await screen.findByTestId('invite-response');
			expect(container).toHaveStyleRule('padding', '1.5rem');
		});

		describe('inside the container there is ', () => {
			test('a string composed by organizer + invited you to an event + event name. Event name is bold', async () => {
				setupFoldersStore();
				const mailMsg = buildMailMessageType(MESSAGE_METHOD.REQUEST, MESSAGE_TYPE.SINGLE, false);

				const store = configureStore({ reducer: combineReducers(reducers) });
				setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
					store
				});
				const organizer = mailMsg.invite[0].comp[0].or.d;
				const title = mailMsg.invite[0].comp[0].name;
				const organizerString = await screen.findByText(`${organizer} invited you to an event`);
				const boldTitleString = await screen.findByText(title);
				expect(organizerString).toBeVisible();
				expect(boldTitleString).toBeVisible();
				expect(boldTitleString).toHaveStyle('font-weight: bolder');
			});
			test('a string with the user local time of the event', async () => {
				setupFoldersStore();
				const mailMsg = buildMailMessageType(MESSAGE_METHOD.REQUEST, MESSAGE_TYPE.SINGLE, false);
				createSoapAPIInterceptor('GetAppointment', {});
				const store = configureStore({ reducer: combineReducers(reducers) });
				setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
					store
				});

				const localTimeString = await screen.findByText(
					'Tuesday, January 30, 2024, 9:00 – 9:30 AM GMT+01:00 Europe/Berlin'
				);

				expect(localTimeString).toBeVisible();
			});
			test('if the event lasts multiple days non all day there will be the complete format for both start and end time', async () => {
				setupFoldersStore();
				const mailMsg = buildMailMessageType(MESSAGE_METHOD.REQUEST, MESSAGE_TYPE.SINGLE, false, {
					invite: [
						{
							comp: [
								{
									s: [
										{
											d: '20240128T090000',
											tz: 'Europe/Berlin',
											u: parse('20240128T090000', "yyyyMMdd'T'HHmmss", new Date()).getTime()
										}
									],
									e: [
										{
											d: '20240130T093000',
											tz: 'Europe/Berlin',
											u: parse('20240130T093000', "yyyyMMdd'T'HHmmss", new Date()).getTime()
										}
									]
								}
							]
						}
					]
				});

				createSoapAPIInterceptor('GetAppointment', {});
				const store = configureStore({ reducer: combineReducers(reducers) });

				setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
					store
				});

				const localTimeString = await screen.findByText(/Sunday, January 28, 2024/i);

				expect(localTimeString).toBeVisible();
			});
			test('if the event is created with a different timezone the main text shows the viewer local time and the tooltip shows the creation timezone', async () => {
				setupFoldersStore();
				const mailMsg = buildMailMessageType(MESSAGE_METHOD.REQUEST, MESSAGE_TYPE.SINGLE, false, {
					invite: [
						{
							tz: [{ id: 'Asia/Kolkata' }]
						}
					]
				});

				createSoapAPIInterceptor('GetAppointment', {});
				const store = configureStore({ reducer: combineReducers(reducers) });
				const { user } = setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
					store
				});

				// The main displayed time must be in the viewer's local timezone (Europe/Berlin),
				// not in the organizer's creation timezone (Asia/Kolkata).
				const localTimeString = await screen.findByText(
					'Tuesday, January 30, 2024, 9:00 – 9:30 AM GMT+01:00 Europe/Berlin'
				);
				expect(localTimeString).toBeVisible();

				const timezoneIcon = await screen.findByTestId('icon: GlobeOutline');

				expect(timezoneIcon).toBeVisible();

				await user.hover(timezoneIcon);

				const tooltipTitleString = await screen.findByText(/Date and time on creation/i);

				// The creation timezone time (Asia/Kolkata) is shown only in the tooltip.
				const tooltipLocalTime = await screen.findByText(
					/Tuesday, January 30, 2024, 1:30 – 2:00 PM GMT\+05:30 Asia\/Kolkata/i
				);

				expect(tooltipTitleString).toBeVisible();
				expect(tooltipLocalTime).toBeVisible();
			});
			describe('a row which inform the user about his availability', () => {
				test('if the appointment is received by the primary account, it will be the one used', async () => {
					const name = 'sam@mail.com';
					mockshell.useUserAccount.mockImplementation(() => ({
						name,
						displayName: name,
						id: '0e9d1df6-30df-4e1d-aff6-212908045221',
						identities: { identity: [] },
						rights: { targets: [] },
						signatures: { signature: [] }
					}));
					const getFreeBusyHandler = vi.spyOn(getFreeBusyResponseHandler, 'getFreeBusyRequest');
					setupFoldersStore();
					const mailMsg = buildMailMessageType(MESSAGE_METHOD.REQUEST, MESSAGE_TYPE.SINGLE, false);
					const store = configureStore({ reducer: combineReducers(reducers) });

					setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
						store
					});

					await waitFor(() => {
						expect(getFreeBusyHandler).toHaveBeenCalledWith(
							expect.objectContaining({
								uid: name
							})
						);
					});
				});
				test('if the appointment is received by the secondary account, it will be the one used', async () => {
					const getFreeBusyHandler = vi.spyOn(getFreeBusyResponseHandler, 'getFreeBusyRequest');
					setupFoldersStore();
					const rootsArray = values(roots);
					const mailMsg = buildMailMessageType(MESSAGE_METHOD.REQUEST, MESSAGE_TYPE.SINGLE, false, {
						parent: rootsArray[1].uuid
					});
					const store = configureStore({ reducer: combineReducers(reducers) });

					setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
						store
					});

					await waitFor(
						() => {
							expect(getFreeBusyHandler).toHaveBeenCalledWith(
								expect.objectContaining({
									uid: rootsArray[1].name
								})
							);
						},
						{ timeout: 10000 }
					);
				});
			});
			test('a checkbox to notify the organizer checked by default', async () => {
				setupFoldersStore();
				const mailMsg = buildMailMessageType(MESSAGE_METHOD.REQUEST, MESSAGE_TYPE.SINGLE, false);
				createSoapAPIInterceptor('GetAppointment', {});
				const store = configureStore({ reducer: combineReducers(reducers) });
				setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
					store
				});

				const checkbox = await screen.findByTestId(/icon: CheckmarkSquare/i);
				const string = await screen.findByText(/Notify organizer/i);

				expect(checkbox).toBeVisible();
				expect(string).toBeVisible();
			});
			test('a select field to select the calendar destination for the appointment', async () => {
				setupFoldersStore();
				const mailMsg = buildMailMessageType(MESSAGE_METHOD.REQUEST, MESSAGE_TYPE.SINGLE, false);
				createSoapAPIInterceptor('GetAppointment', {});
				const store = configureStore({ reducer: combineReducers(reducers) });
				setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
					store
				});

				const calendar = await screen.findByText('Calendar');

				expect(calendar).toBeVisible();
			});
			describe('three different buttons to reply to the invitation: ', () => {
				test('the buttons are still displayed when the mail message is flagged', async () => {
					setupFoldersStore();
					setupServerSingleEventResponse(singleAppointmentResponse, singleGetMsgResponse);
					const mailMsg = buildRequestMessageWithAppointment();
					const store = configureStore({ reducer: combineReducers(reducers) });
					const { rerender } = setupTest(
						<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />,
						{ store }
					);
					await screen.findByRole('button', { name: /accept/i });

					rerender(
						<InviteResponse mailMsg={{ ...mailMsg, flagged: true }} moveToTrash={vi.fn()} />
					);

					expect(screen.getByRole('button', { name: /accept/i })).toBeVisible();
				});
				describe('a button to accept the invitation', () => {
					test('has the label "accept"', async () => {
						setupFoldersStore();
						const mailMsg = buildMailMessageType(
							MESSAGE_METHOD.REQUEST,
							MESSAGE_TYPE.SINGLE,
							false
						);
						createSoapAPIInterceptor('GetAppointment', {});
						const store = configureStore({ reducer: combineReducers(reducers) });
						setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
							store
						});

						const accept = await screen.findByRole('button', {
							name: /accept/i
						});

						expect(accept).toBeVisible();
					});
					test('has text color green', async () => {
						setupFoldersStore();
						const mailMsg = buildMailMessageType(
							MESSAGE_METHOD.REQUEST,
							MESSAGE_TYPE.SINGLE,
							false
						);
						createSoapAPIInterceptor('GetAppointment', {});
						const store = configureStore({ reducer: combineReducers(reducers) });
						setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
							store
						});

						const accept = await screen.findByRole('button', {
							name: /accept/i
						});

						expect(accept).toHaveStyleRule('color', '#8bc34a');
					});
					test('has a checkmark icon', async () => {
						setupFoldersStore();
						const mailMsg = buildMailMessageType(
							MESSAGE_METHOD.REQUEST,
							MESSAGE_TYPE.SINGLE,
							false
						);
						createSoapAPIInterceptor('GetAppointment', {});
						const store = configureStore({ reducer: combineReducers(reducers) });
						setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
							store
						});

						const accept = await screen.findByRole('button', {
							name: /accept/i
						});

						expect(within(accept).getByTestId(/icon: CheckmarkOutline/i)).toBeVisible();
					});
					test("if the user didn't accept the invitation, it is enabled", async () => {
						setupFoldersStore();
						const mailMsg = buildMailMessageType(
							MESSAGE_METHOD.REQUEST,
							MESSAGE_TYPE.SINGLE,
							false
						);
						createSoapAPIInterceptor('GetAppointment', {});
						const store = configureStore({ reducer: combineReducers(reducers) });
						setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
							store
						});

						const accept = await screen.findByRole('button', {
							name: /accept/i
						});

						expect(accept).toBeEnabled();
					});
					test.todo('if the user accepted the invitation, it is disabled');
				});
				describe('a button to accept the invitation as tentative', () => {
					test('has the label tentative', async () => {
						setupFoldersStore();
						const mailMsg = buildMailMessageType(
							MESSAGE_METHOD.REQUEST,
							MESSAGE_TYPE.SINGLE,
							false
						);
						createSoapAPIInterceptor('GetAppointment', {});
						const store = configureStore({ reducer: combineReducers(reducers) });
						setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
							store
						});

						const tentative = await screen.findByRole('button', {
							name: /tentative/i
						});

						expect(tentative).toBeVisible();
					});
					test('has text color yellow', async () => {
						setupFoldersStore();
						const mailMsg = buildMailMessageType(
							MESSAGE_METHOD.REQUEST,
							MESSAGE_TYPE.SINGLE,
							false
						);
						createSoapAPIInterceptor('GetAppointment', {});
						const store = configureStore({ reducer: combineReducers(reducers) });
						setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
							store
						});

						const tentative = await screen.findByRole('button', {
							name: /tentative/i
						});

						expect(tentative).toHaveStyleRule('color', '#ffc107');
					});
					test('has a question mark icon', async () => {
						setupFoldersStore();
						const mailMsg = buildMailMessageType(
							MESSAGE_METHOD.REQUEST,
							MESSAGE_TYPE.SINGLE,
							false
						);
						createSoapAPIInterceptor('GetAppointment', {});
						const store = configureStore({ reducer: combineReducers(reducers) });
						setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
							store
						});

						const tentative = await screen.findByRole('button', {
							name: /tentative/i
						});

						expect(within(tentative).getByTestId(/icon: QuestionMarkOutline/i)).toBeVisible();
					});
					test("if the user didn't accept as tentative the invitation, it is enabled", async () => {
						setupFoldersStore();
						const mailMsg = buildMailMessageType(
							MESSAGE_METHOD.REQUEST,
							MESSAGE_TYPE.SINGLE,
							false
						);
						createSoapAPIInterceptor('GetAppointment', {});
						const store = configureStore({ reducer: combineReducers(reducers) });
						setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
							store
						});

						const tentative = await screen.findByRole('button', {
							name: /tentative/i
						});

						expect(tentative).toBeEnabled();
					});
					test.todo('if the user accepted as tentative the invitation, it is disabled');
				});
				describe('a button to decline the invitation', () => {
					test('has the label decline', async () => {
						setupFoldersStore();
						const mailMsg = buildMailMessageType(
							MESSAGE_METHOD.REQUEST,
							MESSAGE_TYPE.SINGLE,
							false
						);
						createSoapAPIInterceptor('GetAppointment', {});
						const store = configureStore({ reducer: combineReducers(reducers) });
						setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
							store
						});

						const decline = await screen.findByRole('button', {
							name: /decline/i
						});

						expect(decline).toBeVisible();
					});
					test('has text color red', async () => {
						setupFoldersStore();
						const mailMsg = buildMailMessageType(
							MESSAGE_METHOD.REQUEST,
							MESSAGE_TYPE.SINGLE,
							false
						);
						createSoapAPIInterceptor('GetAppointment', {});
						const store = configureStore({ reducer: combineReducers(reducers) });
						setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
							store
						});

						const decline = await screen.findByRole('button', {
							name: /decline/i
						});

						expect(decline).toHaveStyleRule('color', '#d74942');
					});
					test('has a close icon', async () => {
						setupFoldersStore();
						const mailMsg = buildMailMessageType(
							MESSAGE_METHOD.REQUEST,
							MESSAGE_TYPE.SINGLE,
							false
						);
						createSoapAPIInterceptor('GetAppointment', {});
						const store = configureStore({ reducer: combineReducers(reducers) });
						setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
							store
						});

						const decline = await screen.findByRole('button', {
							name: /decline/i
						});

						expect(within(decline).getByTestId(/icon: CloseOutline/i)).toBeVisible();
					});
					test("if the user didn't decline the invitation, it is enabled", async () => {
						setupFoldersStore();
						const mailMsg = buildMailMessageType(
							MESSAGE_METHOD.REQUEST,
							MESSAGE_TYPE.SINGLE,
							false
						);
						createSoapAPIInterceptor('GetAppointment', {});
						const store = configureStore({ reducer: combineReducers(reducers) });
						setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
							store
						});

						const decline = await screen.findByRole('button', {
							name: /decline/i
						});

						expect(decline).toBeEnabled();
					});
					test.todo('if the user declined the invitation, it is disabled');
				});
				describe('clicking on any of these buttons will send the reply to the organizer', () => {
					test('a sendInviteResponse will be sent', async () => {
						const sendInviteSpy = vi.spyOn(sendInviteResponseHandler, 'sendInviteResponse');
						setupFoldersStore();
						const mailMsg = buildMailMessageType(
							MESSAGE_METHOD.REQUEST,
							MESSAGE_TYPE.SINGLE,
							false
						);
						createSoapAPIInterceptor('GetAppointment', {});
						const store = configureStore({ reducer: combineReducers(reducers) });
						const { user } = setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
							store
						});

						const accept = await screen.findByRole('button', {
							name: /accept/i
						});

						await user.click(accept);
						expect(sendInviteSpy).toHaveBeenCalled();
					});
					test('if the "notify organizer" checkbox is checked, it will set updateOrganizer as true', async () => {
						const sendInviteSpy = vi.spyOn(sendInviteResponseHandler, 'sendInviteResponse');
						setupFoldersStore();
						const mailMsg = buildMailMessageType(
							MESSAGE_METHOD.REQUEST,
							MESSAGE_TYPE.SINGLE,
							false
						);
						createSoapAPIInterceptor('GetAppointment', {});
						const store = configureStore({ reducer: combineReducers(reducers) });
						const { user } = setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
							store
						});

						const accept = await screen.findByRole('button', {
							name: /accept/i
						});

						await user.click(accept);
						expect(sendInviteSpy).toHaveBeenCalledTimes(1);
						expect(sendInviteSpy).toHaveBeenCalledWith(
							expect.objectContaining({
								updateOrganizer: true
							})
						);
					});
					test('if a different calendar destination is set, will send a move appointment request', async () => {
						setupFoldersStore();
						const moveAppointmentSpy = vi.spyOn(moveAppointmentHandler, 'moveAppointmentRequest');

						const mailMsg = buildMailMessageType(
							MESSAGE_METHOD.REQUEST,
							MESSAGE_TYPE.SINGLE,
							false
						);
						createSoapAPIInterceptor('GetAppointment', {});
						const store = configureStore({ reducer: combineReducers(reducers) });
						const { user } = setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
							store
						});

						const calendar = await screen.findByText(folder.name);
						await user.click(calendar);

						const calendar2 = await screen.findByText(folder2.name);
						await user.click(calendar2);

						const accept = await screen.findByRole('button', {
							name: /accept/i
						});

						await act(async () => {
							await user.click(accept);
						});

						expect(moveAppointmentSpy).toHaveBeenCalledTimes(1);
						expect(moveAppointmentSpy).toHaveBeenCalledWith(
							expect.objectContaining({
								l: folder2.id
							})
						);
					});
					test('selecting the default calendar destination will not send a move appointment request', async () => {
						setupFoldersStore();
						const moveAppointmentSpy = vi.spyOn(moveAppointmentHandler, 'moveAppointmentRequest');

						const mailMsg = buildMailMessageType(
							MESSAGE_METHOD.REQUEST,
							MESSAGE_TYPE.SINGLE,
							false
						);
						createSoapAPIInterceptor('GetAppointment', {});
						const store = configureStore({ reducer: combineReducers(reducers) });
						const { user } = setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
							store
						});

						const accept = await screen.findByRole('button', {
							name: /accept/i
						});

						await user.click(accept);

						expect(moveAppointmentSpy).not.toHaveBeenCalled();
					});
				});
			});
			describe('a button to propose a different time for the appointment', () => {
				test('has the label "propose new time"', async () => {
					setupFoldersStore();
					const mailMsg = buildMailMessageType(MESSAGE_METHOD.REQUEST, MESSAGE_TYPE.SINGLE, false);
					createSoapAPIInterceptor('GetAppointment', {});
					const store = configureStore({ reducer: combineReducers(reducers) });
					setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
						store
					});

					const propose = await screen.findByRole('button', {
						name: /propose new time/i
					});

					expect(propose).toBeVisible();
				});
				test('it is always enabled', async () => {
					setupFoldersStore();
					const mailMsg = buildMailMessageType(MESSAGE_METHOD.REQUEST, MESSAGE_TYPE.SINGLE, false);
					createSoapAPIInterceptor('GetAppointment', {});
					const store = configureStore({ reducer: combineReducers(reducers) });
					setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
						store
					});

					const propose = await screen.findByRole('button', {
						name: /propose new time/i
					});

					expect(propose).toBeEnabled();
				});
				describe('clicking on propose new time', () => {
					test('an editor is created', async () => {
						setupFoldersStore();
						const mailMsg = buildMailMessageType(
							MESSAGE_METHOD.REQUEST,
							MESSAGE_TYPE.SINGLE,
							false
						);
						createSoapAPIInterceptor('GetAppointment', {});
						const store = configureStore({ reducer: combineReducers(reducers) });
						const { user } = setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
							store
						});

						const proposeButton = await screen.findByRole('button', { name: /Propose new time/i });
						await user.click(proposeButton);
						expect(store.getState().editor.editors['new-1']).toBeDefined();
					});
					test('the propose new time modal is opened instead of a board', async () => {
						setupFoldersStore();

						const boardSpy = vi.spyOn(mockshell, 'addBoard');

						const mailMsg = buildMailMessageType(
							MESSAGE_METHOD.REQUEST,
							MESSAGE_TYPE.SINGLE,
							false
						);
						createSoapAPIInterceptor('GetAppointment', {});
						const store = configureStore({ reducer: combineReducers(reducers) });
						const { user } = setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
							store
						});

						const proposeButton = await screen.findByRole('button', { name: /Propose new time/i });
						await user.click(proposeButton);

						expect(boardSpy).not.toHaveBeenCalled();
						expect(await screen.findByTestId('propose-new-time-modal')).toBeVisible();
					});
					test('if the event is non recurrent a non recurrent editor is created', async () => {
						setupFoldersStore();

						const store = configureStore({ reducer: combineReducers(reducers) });
						const mailMsg = buildMailMessageType(
							MESSAGE_METHOD.REQUEST,
							MESSAGE_TYPE.SINGLE,
							false
						);
						createSoapAPIInterceptor('GetAppointment', {});
						const { user } = setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
							store
						});

						const proposeButton = await screen.findByRole('button', { name: /Propose new time/i });
						await user.click(proposeButton);
						const editor = Object.values(store.getState().editor.editors)[0];
						expect(editor.isException).toBe(false);
						expect(editor.isInstance).toBe(true);
						expect(editor.allDay).toBe(false);
						expect(editor.isSeries).toBe(false);
						expect(editor.recur).toBeUndefined();
						expect(editor.exceptId).toBeUndefined();
					});
					test('if the event is non recurrent and all day a non recurrent all day editor is created', async () => {
						setupFoldersStore();
						const mailMsg = buildMailMessageType(MESSAGE_METHOD.REQUEST, MESSAGE_TYPE.SINGLE, true);
						createSoapAPIInterceptor('GetAppointment', {});
						const store = configureStore({ reducer: combineReducers(reducers) });
						const { user } = setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
							store
						});

						const proposeButton = await screen.findByRole('button', { name: /Propose new time/i });
						await user.click(proposeButton);
						const editor = Object.values(store.getState().editor.editors)[0];

						expect(editor.isException).toBe(false);
						expect(editor.isInstance).toBe(true);
						expect(editor.allDay).toBe(true);
						expect(editor.isSeries).toBe(false);
						expect(editor.recur).toBeUndefined();
						expect(editor.exceptId).toBeUndefined();
					});
					test('if the event is recurrent a series editor is created', async () => {
						setupFoldersStore();
						const mailMsg = buildMailMessageType(
							MESSAGE_METHOD.REQUEST,
							MESSAGE_TYPE.SERIES,
							false
						);
						createSoapAPIInterceptor('GetAppointment', {});
						const store = configureStore({ reducer: combineReducers(reducers) });
						const { user } = setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
							store
						});

						const proposeButton = await screen.findByRole('button', { name: /Propose new time/i });
						await user.click(proposeButton);
						const editor = Object.values(store.getState().editor.editors)[0];

						expect(editor.isException).toBe(false);
						expect(editor.isInstance).toBe(false);
						expect(editor.allDay).toBe(false);
						expect(editor.isSeries).toBe(true);
						expect(editor.recur).toBeDefined();
						expect(editor.exceptId).toBeUndefined();
					});
					test('if the event is recurrent and all day a series all day editor is created', async () => {
						setupFoldersStore();
						const mailMsg = buildMailMessageType(MESSAGE_METHOD.REQUEST, MESSAGE_TYPE.SERIES, true);
						createSoapAPIInterceptor('GetAppointment', {});
						const store = configureStore({ reducer: combineReducers(reducers) });
						const { user } = setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
							store
						});

						const proposeButton = await screen.findByRole('button', { name: /Propose new time/i });
						await user.click(proposeButton);
						const editor = Object.values(store.getState().editor.editors)[0];

						expect(editor.isException).toBe(false);
						expect(editor.isInstance).toBe(false);
						expect(editor.allDay).toBe(true);
						expect(editor.isSeries).toBe(true);
						expect(editor.recur).toBeDefined();
						expect(editor.exceptId).toBeUndefined();
					});
					test('if the event is an exception an exception editor is created', async () => {
						setupFoldersStore();
						const mailMsg = buildMailMessageType(
							MESSAGE_METHOD.REQUEST,
							MESSAGE_TYPE.EXCEPT,
							false
						);
						createSoapAPIInterceptor('GetAppointment', {});
						const store = configureStore({ reducer: combineReducers(reducers) });
						const { user } = setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
							store
						});

						const proposeButton = await screen.findByRole('button', { name: /Propose new time/i });
						await user.click(proposeButton);
						const editor = Object.values(store.getState().editor.editors)[0];

						expect(editor.isException).toBe(true);
						expect(editor.isInstance).toBe(true);
						expect(editor.allDay).toBe(false);
						expect(editor.isSeries).toBe(false);
						expect(editor.recur).toBeUndefined();
						expect(editor.exceptId).toBeDefined();
					});
					test('if the event is an all day exception an all day exception editor is created', async () => {
						setupFoldersStore();
						const mailMsg = buildMailMessageType(MESSAGE_METHOD.REQUEST, MESSAGE_TYPE.EXCEPT, true);
						createSoapAPIInterceptor('GetAppointment', {});
						const store = configureStore({ reducer: combineReducers(reducers) });
						const { user } = setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
							store
						});

						const proposeButton = await screen.findByRole('button', { name: /Propose new time/i });
						await user.click(proposeButton);
						const editor = Object.values(store.getState().editor.editors)[0];

						expect(editor.isException).toBe(true);
						expect(editor.isInstance).toBe(true);
						expect(editor.allDay).toBe(true);
						expect(editor.isSeries).toBe(false);
						expect(editor.recur).toBeUndefined();
						expect(editor.exceptId).toBeDefined();
					});
				});
			});
			test.todo('if there is an equipment it will be visible');
			test.todo('if there is a meeting room it will be visible');
			test.todo('if there is a virtual meeting room it will be visible');
			describe('a required participant section composed by:', () => {
				test('an icon', async () => {
					setupFoldersStore();
					const mailMsg = buildMailMessageType(MESSAGE_METHOD.REQUEST, MESSAGE_TYPE.SINGLE, false);
					createSoapAPIInterceptor('GetAppointment', {});
					const store = configureStore({ reducer: combineReducers(reducers) });
					setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
						store
					});

					const icon = await screen.findByTestId('icon: PeopleOutline');

					expect(icon).toBeVisible();
				});
				test('a string with the number of required participants', async () => {
					setupFoldersStore();
					const mailMsg = buildMailMessageType(MESSAGE_METHOD.REQUEST, MESSAGE_TYPE.SINGLE, false);
					createSoapAPIInterceptor('GetAppointment', {});
					const store = configureStore({ reducer: combineReducers(reducers) });
					setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
						store
					});

					const participantString = await screen.findByText(/1 participant/i);

					expect(participantString).toBeVisible();
				});
				test.todo('the chip of the organizer');
				test.todo('the chip of the participant');
				test.todo('maximum of 5 participants are visible');
				test.todo('if participants are more than 5 a "more..." text is visible');
				test.todo('clicking on more will show all the participants');
			});
			describe('an optional participant section composed by:', () => {
				test('an icon', async () => {
					setupFoldersStore();
					const mailMsg = buildMailMessageType(MESSAGE_METHOD.REQUEST, MESSAGE_TYPE.SINGLE, false);
					createSoapAPIInterceptor('GetAppointment', {});
					const store = configureStore({ reducer: combineReducers(reducers) });
					setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
						store
					});

					const icon = await screen.findByTestId('icon: OptionalInviteeOutline');

					expect(icon).toBeVisible();
				});
				test('a string with the number of optional participants', async () => {
					setupFoldersStore();
					const mailMsg = buildMailMessageType(MESSAGE_METHOD.REQUEST, MESSAGE_TYPE.SINGLE, false);
					createSoapAPIInterceptor('GetAppointment', {});
					const store = configureStore({ reducer: combineReducers(reducers) });
					setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
						store
					});

					const participantString = await screen.findByText(/1 optional/i);

					expect(participantString).toBeVisible();
				});
				test.todo('the chip of the optional participant');
				test.todo('maximum of 5 optional participants are visible');
				test.todo('if participants are more than 5 a more text is visible');
				test.todo('clicking on more will show all the participants');
			});
			describe('a section for the description of the appointment composed by:', () => {
				test.todo('if there is no description this section is not visible');
				test.todo('a divider');
				test('an icon', async () => {
					setupFoldersStore();
					const mailMsg = buildMailMessageType(MESSAGE_METHOD.REQUEST, MESSAGE_TYPE.SINGLE, false);
					createSoapAPIInterceptor('GetAppointment', {});
					const store = configureStore({ reducer: combineReducers(reducers) });
					setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
						store
					});

					const messageIcon = await screen.findByTestId('icon: MessageSquareOutline');

					expect(messageIcon).toBeVisible();
				});
				test('a string with the entire message', async () => {
					setupFoldersStore();
					const mailMsg = buildMailMessageType(MESSAGE_METHOD.REQUEST, MESSAGE_TYPE.SINGLE, false);
					createSoapAPIInterceptor('GetAppointment', {});
					const store = configureStore({ reducer: combineReducers(reducers) });
					setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
						store
					});

					const messageString = await screen.findByText(mailMsg.invite[0].comp[0].desc[0]._content);

					expect(messageString).toBeVisible();
				});
			});
		});
	});
	describe('case counter invitation email', () => {
		test('have a container with border of 0.0625rem solid regular', async () => {
			setupFoldersStore();
			const mailMsg = buildMailMessageType(MESSAGE_METHOD.COUNTER, MESSAGE_TYPE.SINGLE, false);
			const store = configureStore({ reducer: combineReducers(reducers) });
			setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
				store
			});
			const container = await screen.findByTestId('invite-response');
			expect(container).toHaveStyleRule('border', '0.0625rem solid #cfd5dc');
		});
		test('have a container with border radius of 0.875rem', async () => {
			setupFoldersStore();
			const mailMsg = buildMailMessageType(MESSAGE_METHOD.COUNTER, MESSAGE_TYPE.SINGLE, false);
			const store = configureStore({ reducer: combineReducers(reducers) });
			setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
				store
			});
			const container = await screen.findByTestId('invite-response');
			expect(container).toHaveStyleRule('border-radius', '0.875rem');
		});
		test('have a container with margin extrasmall', async () => {
			setupFoldersStore();
			const mailMsg = buildMailMessageType(MESSAGE_METHOD.COUNTER, MESSAGE_TYPE.SINGLE, false);
			const store = configureStore({ reducer: combineReducers(reducers) });
			setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
				store
			});
			const container = await screen.findByTestId('invite-response');
			expect(container).toHaveStyleRule('margin', '0.25rem');
		});
		test('have a container with padding extralarge', async () => {
			setupFoldersStore();
			const mailMsg = buildMailMessageType(MESSAGE_METHOD.COUNTER, MESSAGE_TYPE.SINGLE, false);
			const store = configureStore({ reducer: combineReducers(reducers) });
			setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
				store
			});
			const container = await screen.findByTestId('invite-response');
			expect(container).toHaveStyleRule('padding', '1.5rem');
		});
		describe('inside the container there is ', () => {
			test('the mail message subject', async () => {
				setupFoldersStore();
				const mailMsg = buildMailMessageType(MESSAGE_METHOD.COUNTER, MESSAGE_TYPE.SINGLE, false);
				createSoapAPIInterceptor('GetAppointment', {});
				const store = configureStore({ reducer: combineReducers(reducers) });
				setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
					store
				});
				const titleString = await screen.findByText(mailMsg.subject);
				expect(titleString).toBeVisible();
				expect(titleString).toHaveStyleRule('font-size', '1.125rem');
			});
			test('should show the correct start and end time', async () => {
				setupFoldersStore();
				const mailMsg = buildMailMessageType(MESSAGE_METHOD.COUNTER, MESSAGE_TYPE.SINGLE, false);
				createSoapAPIInterceptor('GetAppointment', {});
				const store = configureStore({ reducer: combineReducers(reducers) });
				setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
					store
				});
				const titleString = await screen.findByText(mailMsg.subject);
				expect(titleString).toBeVisible();
				expect(titleString).toHaveStyleRule('font-size', '1.125rem');

				expect(
					screen.getByText(
						'Proposed: Tuesday, January 30, 2024, 9:00 – 9:30 AM GMT+01:00 Europe/Berlin'
					)
				).toBeVisible();
			});
			test('a string with the user local time of the event', async () => {
				setupFoldersStore();
				const mailMsg = buildMailMessageType(MESSAGE_METHOD.COUNTER, MESSAGE_TYPE.SINGLE, false);
				createSoapAPIInterceptor('GetAppointment', {});
				const store = configureStore({ reducer: combineReducers(reducers) });
				setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
					store
				});

				const localTimeString = await screen.findByText(
					'Proposed: Tuesday, January 30, 2024, 9:00 – 9:30 AM GMT+01:00 Europe/Berlin'
				);

				expect(localTimeString).toBeVisible();
			});
			test('shows the proposed new time and the original time of the appointment when they differ', async () => {
				setupFoldersStore();
				setupServerSingleEventResponse(singleAppointmentResponse, singleGetMsgResponse);
				const mailMsg = buildMailMessageType(MESSAGE_METHOD.COUNTER, MESSAGE_TYPE.SINGLE, false, {
					invite: [{ tz: [], comp: [{ apptId: '1484' }] }]
				} as never);
				const store = configureStore({ reducer: combineReducers(reducers) });
				setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
					store
				});

				expect(
					await screen.findByText(
						'Original: Monday, February 05, 2024, 4:00 – 4:30 PM GMT+01:00 Europe/Berlin'
					)
				).toBeVisible();
				expect(
					screen.getByText(
						'Proposed: Tuesday, January 30, 2024, 9:00 – 9:30 AM GMT+01:00 Europe/Berlin'
					)
				).toBeVisible();
			});
			test('does not show the original time when the appointment details are unavailable', async () => {
				setupFoldersStore();
				const mailMsg = buildMailMessageType(MESSAGE_METHOD.COUNTER, MESSAGE_TYPE.SINGLE, false);
				createSoapAPIInterceptor('GetAppointment', {});
				const store = configureStore({ reducer: combineReducers(reducers) });
				setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
					store
				});

				await screen.findByText(/^Proposed:/);

				expect(screen.queryByText(/^Original:/)).not.toBeInTheDocument();
			});
			describe('on the copy kept in the sent folder', () => {
				const buildSentCounterMailMessage = (): ReturnType<typeof buildMailMessageType> =>
					buildMailMessageType(MESSAGE_METHOD.COUNTER, MESSAGE_TYPE.SINGLE, false, {
						parent: FOLDERS.SENT,
						invite: [{ tz: [], comp: [{ apptId: '1484' }] }]
					} as never);

				test('the proposed and the original time are still shown', async () => {
					setupFoldersStore();
					setupServerSingleEventResponse(singleAppointmentResponse, singleGetMsgResponse);
					const store = configureStore({ reducer: combineReducers(reducers) });
					setupTest(
						<InviteResponse mailMsg={buildSentCounterMailMessage()} moveToTrash={vi.fn()} />,
						{
							store
						}
					);

					expect(
						await screen.findByText(
							'Original: Monday, February 05, 2024, 4:00 – 4:30 PM GMT+01:00 Europe/Berlin'
						)
					).toBeVisible();
					expect(
						screen.getByText(
							'Proposed: Tuesday, January 30, 2024, 9:00 – 9:30 AM GMT+01:00 Europe/Berlin'
						)
					).toBeVisible();
				});
				test('the reply buttons are not offered, since the proposal is the reader own one', async () => {
					setupFoldersStore();
					setupServerSingleEventResponse(singleAppointmentResponse, singleGetMsgResponse);
					const store = configureStore({ reducer: combineReducers(reducers) });
					setupTest(
						<InviteResponse mailMsg={buildSentCounterMailMessage()} moveToTrash={vi.fn()} />,
						{
							store
						}
					);

					await screen.findByText(/^Proposed:/);

					expect(screen.queryByRole('button', { name: /Accept/i })).not.toBeInTheDocument();
					expect(screen.queryByRole('button', { name: /Decline/i })).not.toBeInTheDocument();
				});
			});
			test('if the event is created with a different timezone there is an icon with a tooltip showing the local timezone', async () => {
				setupFoldersStore();
				const mailMsg = buildMailMessageType(MESSAGE_METHOD.COUNTER, MESSAGE_TYPE.SINGLE, false, {
					invite: [
						{
							tz: [{ id: 'Asia/Kolkata' }]
						}
					]
				});
				createSoapAPIInterceptor('GetAppointment', {});
				const store = configureStore({ reducer: combineReducers(reducers) });
				const { user } = setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
					store
				});

				const timezoneIcon = await screen.findByTestId('icon: GlobeOutline');

				expect(timezoneIcon).toBeVisible();

				await user.hover(timezoneIcon);

				// the proposed date is rendered inline in the same timezone, so the tooltip has to be
				// matched by its title and date together to avoid matching that row instead
				const creationDate = 'Tuesday, January 30, 2024, 1:30 – 2:00 PM GMT\\+05:30 Asia/Kolkata';
				const tooltip = await screen.findByText(
					new RegExp(`Date and time on creation timezone:.*${creationDate}`)
				);

				expect(tooltip).toBeVisible();
			});
			describe('two different buttons to reply to the counter appointment: ', () => {
				describe('a button to accept the counter appointment', () => {
					test('has the label "accept"', async () => {
						setupFoldersStore();
						const mailMsg = buildMailMessageType(
							MESSAGE_METHOD.COUNTER,
							MESSAGE_TYPE.SINGLE,
							false
						);
						createSoapAPIInterceptor('GetAppointment', {});
						const store = configureStore({ reducer: combineReducers(reducers) });
						setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
							store
						});

						const accept = await screen.findByRole('button', {
							name: /accept/i
						});

						expect(accept).toBeVisible();
					});
					test.todo('has text color green');
					// icon: CheckmarkOutline
					test.todo('has a checkmark icon');
					test('it is enabled before any action is taken', async () => {
						setupFoldersStore();
						const mailMsg = buildMailMessageType(
							MESSAGE_METHOD.COUNTER,
							MESSAGE_TYPE.SINGLE,
							false
						);
						createSoapAPIInterceptor('GetAppointment', {});
						const store = configureStore({ reducer: combineReducers(reducers) });
						setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
							store
						});

						const accept = await screen.findByRole('button', {
							name: /accept/i
						});

						expect(accept).toBeEnabled();
					});
					describe('clicking on accept will confirm the new time of the appointment', () => {
						test('a getAppointment request is sent', async () => {
							setupFoldersStore();
							const spy = vi.spyOn(handler, 'getAppointment');
							const mailMsg = buildMailMessageType(
								MESSAGE_METHOD.COUNTER,
								MESSAGE_TYPE.SINGLE,
								false
							);

							const store = configureStore({ reducer: combineReducers(reducers) });
							const { user } = setupTest(
								<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />,
								{
									store
								}
							);

							const acceptProposedTimeButton = await screen.findByRole('button', {
								name: /Accept/i
							});
							await user.click(acceptProposedTimeButton);

							expect(spy).toHaveBeenCalled();

							spy.mockClear();
						});
						test('a getInvite request is sent', async () => {
							setupServerSingleEventResponse(singleAppointmentResponse, singleGetMsgResponse);
							setupFoldersStore();
							const getMsgSpy = vi.spyOn(getMsgHandler, 'getMessageRequest');
							const mailMsg = buildMailMessageType(
								MESSAGE_METHOD.COUNTER,
								MESSAGE_TYPE.SINGLE,
								false
							);
							const store = configureStore({ reducer: combineReducers(reducers) });
							const { user } = setupTest(
								<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />,
								{
									store
								}
							);

							const acceptProposedTimeButton = await screen.findByRole('button', {
								name: /Accept/i
							});
							await act(async () => {
								await user.click(acceptProposedTimeButton);
							});

							expect(getMsgSpy).toHaveBeenCalledTimes(1);

							getMsgSpy.mockClear();
						});
						test('a ModifyAppointment request is sent', async () => {
							setupServerSingleEventResponse(singleAppointmentResponse, singleGetMsgResponse);

							setupFoldersStore();
							const modifyAppointmentSpy = vi.spyOn(modifyAppointmentHandler, 'modifyAppointment');
							const mailMsg = buildMailMessageType(
								MESSAGE_METHOD.COUNTER,
								MESSAGE_TYPE.SINGLE,
								false
							);
							const store = configureStore({ reducer: combineReducers(reducers) });
							const { user } = setupTest(
								<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />,
								{
									store
								}
							);

							const acceptProposedTimeButton = await screen.findByRole('button', {
								name: /Accept/i
							});
							await act(async () => {
								await user.click(acceptProposedTimeButton);
							});

							expect(modifyAppointmentSpy).toHaveBeenCalledTimes(1);

							modifyAppointmentSpy.mockClear();
						});
						test('clicking twice in rapid succession sends a single ModifyAppointment request', async () => {
							setupServerSingleEventResponse(singleAppointmentResponse, singleGetMsgResponse);
							setupFoldersStore();
							const modifyAppointmentSpy = vi.spyOn(modifyAppointmentHandler, 'modifyAppointment');
							const mailMsg = buildMailMessageType(
								MESSAGE_METHOD.COUNTER,
								MESSAGE_TYPE.SINGLE,
								false
							);
							const store = configureStore({ reducer: combineReducers(reducers) });
							setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
								store
							});

							const acceptProposedTimeButton = await screen.findByRole('button', {
								name: /Accept/i
							});

							// fireEvent instead of user.click: both clicks must land in the same tick,
							// before React can commit the disabled state, otherwise the test would pass
							// even without the guard
							/* eslint-disable testing-library/no-unnecessary-act, testing-library/prefer-user-event */
							await act(async () => {
								fireEvent.click(acceptProposedTimeButton);
								fireEvent.click(acceptProposedTimeButton);
							});
							/* eslint-enable testing-library/no-unnecessary-act, testing-library/prefer-user-event */

							expect(modifyAppointmentSpy).toHaveBeenCalledTimes(1);

							modifyAppointmentSpy.mockClear();
						});
						test('the mail list is shown again once accepted, so the trashed mail is not left open', async () => {
							setupServerSingleEventResponse(singleAppointmentResponse, singleGetMsgResponse);
							setupFoldersStore();
							const { replaceHistory } = mockUseHistoryNavigation();
							const mailMsg = buildMailMessageType(
								MESSAGE_METHOD.COUNTER,
								MESSAGE_TYPE.SINGLE,
								false
							);
							const store = configureStore({ reducer: combineReducers(reducers) });
							const { user } = setupTest(
								<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />,
								{
									store
								}
							);

							await act(async () => {
								await user.click(await screen.findByRole('button', { name: /Accept/i }));
							});

							expect(replaceHistory).toHaveBeenCalledWith(`/mails/folder/${mailMsg.parent}`);
						});
						test('the buttons are replaced by a confirmation once accepted', async () => {
							setupServerSingleEventResponse(singleAppointmentResponse, singleGetMsgResponse);
							setupFoldersStore();
							const mailMsg = buildMailMessageType(
								MESSAGE_METHOD.COUNTER,
								MESSAGE_TYPE.SINGLE,
								false
							);
							const store = configureStore({ reducer: combineReducers(reducers) });
							const { user } = setupTest(
								<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />,
								{
									store
								}
							);

							const acceptProposedTimeButton = await screen.findByRole('button', {
								name: /Accept/i
							});
							await act(async () => {
								await user.click(acceptProposedTimeButton);
							});

							await waitFor(() => {
								expect(screen.queryByRole('button', { name: /Accept/i })).not.toBeInTheDocument();
							});
							expect(screen.queryByRole('button', { name: /Decline/i })).not.toBeInTheDocument();
							expect(screen.getByText('You accepted the proposed new time.')).toBeVisible();
						});
						test('a success snackbar confirms that the proposed new time was accepted', async () => {
							setupServerSingleEventResponse(singleAppointmentResponse, singleGetMsgResponse);
							setupFoldersStore();
							const mailMsg = buildMailMessageType(
								MESSAGE_METHOD.COUNTER,
								MESSAGE_TYPE.SINGLE,
								false
							);
							const store = configureStore({ reducer: combineReducers(reducers) });
							const { user } = setupTest(
								<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />,
								{
									store
								}
							);

							const acceptProposedTimeButton = await screen.findByRole('button', {
								name: /Accept/i
							});
							await act(async () => {
								await user.click(acceptProposedTimeButton);
							});

							const snackbar = await screen.findByTestId('snackbar');
							expect(
								within(snackbar).getByText('You accepted the proposed new time')
							).toBeVisible();
							expect(within(snackbar).getByTestId('icon: CheckmarkOutline')).toBeVisible();
						});
						test('stays accepted when the panel is re-created after the counter mail is trashed', async () => {
							setupServerSingleEventResponse(singleAppointmentResponse, singleGetMsgResponse);
							setupFoldersStore();
							const modifyAppointmentSpy = vi.spyOn(modifyAppointmentHandler, 'modifyAppointment');
							const mailMsg = buildMailMessageType(
								MESSAGE_METHOD.COUNTER,
								MESSAGE_TYPE.SINGLE,
								false
							);
							const store = configureStore({ reducer: combineReducers(reducers) });
							const { user, unmount } = setupTest(
								<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />,
								{
									store
								}
							);

							await act(async () => {
								await user.click(await screen.findByRole('button', { name: /Accept/i }));
							});
							expect(modifyAppointmentSpy).toHaveBeenCalledTimes(1);

							// the mails module re-creates the panel once the mail is moved to trash
							unmount();
							setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
								store
							});

							expect(await screen.findByText('You accepted the proposed new time.')).toBeVisible();
							expect(screen.queryByRole('button', { name: /Accept/i })).not.toBeInTheDocument();
							expect(screen.queryByRole('button', { name: /Decline/i })).not.toBeInTheDocument();
							expect(modifyAppointmentSpy).toHaveBeenCalledTimes(1);

							modifyAppointmentSpy.mockClear();
						});
						test('is already accepted when the appointment sits at the proposed time', async () => {
							setupServerSingleEventResponse(singleAppointmentResponse, singleGetMsgResponse);
							setupFoldersStore();
							const appointmentComp = singleAppointmentResponse.appt[0].inv[0].comp[0];
							// a proposal accepted before this session shows up only in the appointment
							const mailMsg = buildMailMessageType(
								MESSAGE_METHOD.COUNTER,
								MESSAGE_TYPE.SINGLE,
								false,
								{
									invite: [
										{
											tz: [],
											comp: [{ apptId: '1484', s: appointmentComp.s, e: appointmentComp.e }]
										}
									]
								} as never
							);
							const store = configureStore({ reducer: combineReducers(reducers) });
							setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
								store
							});

							expect(await screen.findByText('You accepted the proposed new time.')).toBeVisible();
							expect(screen.queryByRole('button', { name: /Accept/i })).not.toBeInTheDocument();
							expect(screen.queryByRole('button', { name: /Decline/i })).not.toBeInTheDocument();
						});
						test('shows an error and keeps the counter mail when the appointment cannot be retrieved', async () => {
							setupFoldersStore();
							const moveToTrash = vi.fn();
							const mailMsg = buildMailMessageType(
								MESSAGE_METHOD.COUNTER,
								MESSAGE_TYPE.SINGLE,
								false
							);
							createSoapAPIInterceptor('GetAppointment', {});
							const store = configureStore({ reducer: combineReducers(reducers) });
							const { user } = setupTest(
								<InviteResponse mailMsg={mailMsg} moveToTrash={moveToTrash} />,
								{
									store
								}
							);

							const acceptProposedTimeButton = await screen.findByRole('button', {
								name: /Accept/i
							});
							await act(async () => {
								await user.click(acceptProposedTimeButton);
							});

							expect(
								await screen.findByText('Something went wrong, please try again')
							).toBeVisible();
							expect(moveToTrash).not.toHaveBeenCalled();
							// the button must not stay stuck in the submitting state
							await waitFor(() => {
								expect(acceptProposedTimeButton).toBeEnabled();
							});
						});
						test('does not move the counter mail to trash when the modify request fails', async () => {
							setupServerSingleEventResponse(singleAppointmentResponse, singleGetMsgResponse);
							getSetupServer().use(
								http.post('/service/soap/ModifyAppointmentRequest', async () =>
									HttpResponse.json({ Body: { Fault: {} } })
								)
							);
							setupFoldersStore();
							const moveToTrash = vi.fn();
							const mailMsg = buildMailMessageType(
								MESSAGE_METHOD.COUNTER,
								MESSAGE_TYPE.SINGLE,
								false
							);
							const store = configureStore({ reducer: combineReducers(reducers) });
							const { user } = setupTest(
								<InviteResponse mailMsg={mailMsg} moveToTrash={moveToTrash} />,
								{
									store
								}
							);

							const acceptProposedTimeButton = await screen.findByRole('button', {
								name: /Accept/i
							});
							await act(async () => {
								await user.click(acceptProposedTimeButton);
							});

							expect(
								await screen.findByText('Something went wrong, please try again')
							).toBeVisible();
							expect(moveToTrash).not.toHaveBeenCalled();

							// runtime handlers are only reset in afterAll, so the failing one must be
							// replaced here or it would leak into every following test
							getSetupServer().use(
								http.post('/service/soap/ModifyAppointmentRequest', handleModifyAppointmentRequest)
							);
						});
						test('if the event is non recurrent a non recurrent editor is created', async () => {
							setupFoldersStore();
							setupServerSingleEventResponse(singleAppointmentResponse, singleGetMsgResponse);
							const mailMsg = buildMailMessageType(
								MESSAGE_METHOD.COUNTER,
								MESSAGE_TYPE.SINGLE,
								false
							);
							const store = configureStore({ reducer: combineReducers(reducers) });
							const { user } = setupTest(
								<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />,
								{
									store
								}
							);
							const proposeButton = await screen.findByRole('button', { name: /Accept/i });
							await act(async () => {
								await user.click(proposeButton);
							});
							const editor = Object.values(store.getState().editor.editors)[0];
							expect(editor.isException).toBe(false);
							expect(editor.isInstance).toBe(true);
							expect(editor.allDay).toBe(false);
							expect(editor.isSeries).toBe(false);
							expect(editor.recur).toBeUndefined();
							expect(editor.exceptId).toBeUndefined();
						});
						test('if the event is non recurrent and all day a non recurrent all day editor is created', async () => {
							setupFoldersStore();
							setupServerSingleEventResponse(
								singleAppointmentAllDayResponse,
								singleGetMsgAllDayResponse
							);
							const mailMsg = buildMailMessageType(
								MESSAGE_METHOD.COUNTER,
								MESSAGE_TYPE.SINGLE,
								true
							);
							const store = configureStore({ reducer: combineReducers(reducers) });
							const { user } = setupTest(
								<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />,
								{
									store
								}
							);
							const proposeButton = await screen.findByRole('button', { name: /Accept/i });
							await act(async () => {
								await user.click(proposeButton);
							});
							const editor = Object.values(store.getState().editor.editors)[0];
							expect(editor.isException).toBe(false);
							expect(editor.isInstance).toBe(true);
							expect(editor.allDay).toBe(true);
							expect(editor.isSeries).toBe(false);
							expect(editor.recur).toBeUndefined();
							expect(editor.exceptId).toBeUndefined();
						});
						test('if the event is recurrent a series editor is created', async () => {
							setupFoldersStore();
							setupServerSingleEventResponse(seriesAppointmentResponse, seriesGetMsgResponse);
							const mailMsg = buildMailMessageType(
								MESSAGE_METHOD.COUNTER,
								MESSAGE_TYPE.SERIES,
								false
							);
							const store = configureStore({ reducer: combineReducers(reducers) });
							const { user } = setupTest(
								<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />,
								{
									store
								}
							);

							const proposeButton = await screen.findByRole('button', { name: /Accept/i });
							await act(async () => {
								await user.click(proposeButton);
							});
							const editor = Object.values(store.getState().editor.editors)[0];

							expect(editor.isException).toBe(false);
							expect(editor.isInstance).toBe(false);
							expect(editor.allDay).toBe(false);
							expect(editor.isSeries).toBe(true);
							expect(editor.recur).toBeDefined();
							expect(editor.exceptId).toBeUndefined();
						});
						test('if the event is recurrent and all day a series all day editor is created', async () => {
							setupFoldersStore();
							setupServerSingleEventResponse(
								seriesAppointmentAllDayResponse,
								seriesGetMsgAllDayResponse
							);
							const mailMsg = buildMailMessageType(
								MESSAGE_METHOD.COUNTER,
								MESSAGE_TYPE.SERIES,
								true
							);
							const store = configureStore({ reducer: combineReducers(reducers) });
							const { user } = setupTest(
								<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />,
								{
									store
								}
							);

							const proposeButton = await screen.findByRole('button', { name: /Accept/i });
							await act(async () => {
								await user.click(proposeButton);
							});
							const editor = Object.values(store.getState().editor.editors)[0];

							expect(editor.isException).toBe(false);
							expect(editor.isInstance).toBe(false);
							expect(editor.allDay).toBe(true);
							expect(editor.isSeries).toBe(true);
							expect(editor.recur).toBeDefined();
							expect(editor.exceptId).toBeUndefined();
						});
						test('if the event is an exception an exception editor is created', async () => {
							setupFoldersStore();
							setupServerSingleEventResponse(exceptionAppointmentResponse, seriesGetMsgResponse);

							const mailMsg = buildMailMessageType(
								MESSAGE_METHOD.COUNTER,
								MESSAGE_TYPE.EXCEPT,
								false
							);
							const store = configureStore({ reducer: combineReducers(reducers) });
							const { user } = setupTest(
								<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />,
								{
									store
								}
							);

							const proposeButton = await screen.findByRole('button', { name: /Accept/i });
							await act(async () => {
								await user.click(proposeButton);
							});
							const editor = Object.values(store.getState().editor.editors)[0];

							expect(editor.isException).toBe(false);
							expect(editor.isInstance).toBe(true);
							expect(editor.allDay).toBe(false);
							expect(editor.isSeries).toBe(false);
							expect(editor.recur).toBeUndefined();
							expect(editor.exceptId).toBeDefined();
						});
						test('if the event is an all day exception an all day exception editor is created', async () => {
							setupFoldersStore();
							setupServerSingleEventResponse(
								exceptionAppointmentAllDayResponse,
								seriesGetMsgAllDayResponse
							);

							const mailMsg = buildMailMessageType(
								MESSAGE_METHOD.COUNTER,
								MESSAGE_TYPE.EXCEPT,
								true
							);
							const store = configureStore({ reducer: combineReducers(reducers) });
							const { user } = setupTest(
								<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />,
								{
									store
								}
							);

							const proposeButton = await screen.findByRole('button', { name: /Accept/i });
							await act(async () => {
								await user.click(proposeButton);
							});
							const editor = Object.values(store.getState().editor.editors)[0];

							expect(editor.isException).toBe(false);
							expect(editor.isInstance).toBe(true);
							expect(editor.allDay).toBe(true);
							expect(editor.isSeries).toBe(false);
							expect(editor.recur).toBeUndefined();
							expect(editor.exceptId).toBeDefined();
						});
					});
				});
				describe('a button to decline the counter appointment', () => {
					test('has the label decline', async () => {
						setupFoldersStore();
						const mailMsg = buildMailMessageType(
							MESSAGE_METHOD.COUNTER,
							MESSAGE_TYPE.SINGLE,
							false
						);
						createSoapAPIInterceptor('GetAppointment', {});
						const store = configureStore({ reducer: combineReducers(reducers) });
						setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
							store
						});

						const decline = await screen.findByRole('button', {
							name: /decline/i
						});

						expect(decline).toBeVisible();
					});
					test.todo('has text color red');
					// icon: CloseOutline
					test.todo('has a close icon');
					test('it is enabled before any action is taken', async () => {
						setupFoldersStore();
						const mailMsg = buildMailMessageType(
							MESSAGE_METHOD.COUNTER,
							MESSAGE_TYPE.SINGLE,
							false
						);
						createSoapAPIInterceptor('GetAppointment', {});
						const store = configureStore({ reducer: combineReducers(reducers) });
						setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
							store
						});

						const decline = await screen.findByRole('button', {
							name: /decline/i
						});

						expect(decline).toBeEnabled();
					});
					describe('clicking on decline will refuse the proposed new time', () => {
						const declineCounterUrl = '/service/soap/DeclineCounterAppointmentRequest';
						const declineCounterSuccess = (): HttpResponse<DefaultBodyType> =>
							HttpResponse.json({ Body: { DeclineCounterAppointmentResponse: {} } });

						test('a DeclineCounterAppointment request is sent', async () => {
							setupFoldersStore();
							const interceptor = createAPIInterceptor(
								'post',
								declineCounterUrl,
								declineCounterSuccess()
							);
							const mailMsg = buildMailMessageType(
								MESSAGE_METHOD.COUNTER,
								MESSAGE_TYPE.SINGLE,
								false
							);
							const store = configureStore({ reducer: combineReducers(reducers) });
							const { user } = setupTest(
								<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />,
								{
									store
								}
							);

							const decline = await screen.findByRole('button', {
								name: /decline/i
							});
							await act(async () => {
								await user.click(decline);
							});

							expect(interceptor.getCalledTimes()).toBe(1);
						});
						test('the request is addressed to the proposer, with type changed from "f" to "t"', async () => {
							setupFoldersStore();
							const requestParams = createSoapAPIInterceptor<{
								m: { e: Array<{ a: string; t: string }> };
							}>('DeclineCounterAppointment');
							const mailMsg = buildMailMessageType(
								MESSAGE_METHOD.COUNTER,
								MESSAGE_TYPE.SINGLE,
								false
							);
							const store = configureStore({ reducer: combineReducers(reducers) });
							const { user } = setupTest(
								<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />,
								{
									store
								}
							);

							const decline = await screen.findByRole('button', {
								name: /decline/i
							});
							await act(async () => {
								await user.click(decline);
							});

							expect((await requestParams).m.e).toEqual(
								expect.arrayContaining([expect.objectContaining({ a: 'sender@mail.com', t: 't' })])
							);
						});
						test('the request carries the proposed time and the appointment identity', async () => {
							setupFoldersStore();
							const requestParams = createSoapAPIInterceptor<{
								m: {
									su: string;
									inv: {
										comp: Array<{
											method: string;
											name: string;
											uid: string;
											s: { d: string; tz: string };
											e: { d: string; tz: string };
											or: { a: string };
										}>;
									};
								};
							}>('DeclineCounterAppointment');
							const mailMsg = buildMailMessageType(
								MESSAGE_METHOD.COUNTER,
								MESSAGE_TYPE.SINGLE,
								false
							);
							const counterComponent = mailMsg.invite[0].comp[0];
							const store = configureStore({ reducer: combineReducers(reducers) });
							const { user } = setupTest(
								<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />,
								{
									store
								}
							);

							const decline = await screen.findByRole('button', {
								name: /decline/i
							});
							await act(async () => {
								await user.click(decline);
							});

							const { m } = await requestParams;
							expect(m.su).toBe(
								`${t('label.proposal_declined', 'Proposal declined')}: ${counterComponent.name}`
							);
							expect(m.inv.comp[0]).toEqual(
								expect.objectContaining({
									method: 'DECLINECOUNTER',
									name: counterComponent.name,
									uid: counterComponent.uid,
									s: counterComponent.s[0],
									e: counterComponent.e[0],
									or: { a: counterComponent.or.a }
								})
							);
						});
						test('the appointment is left at its original time', async () => {
							setupFoldersStore();
							createAPIInterceptor('post', declineCounterUrl, declineCounterSuccess());
							const modifyAppointmentSpy = vi.spyOn(modifyAppointmentHandler, 'modifyAppointment');
							const mailMsg = buildMailMessageType(
								MESSAGE_METHOD.COUNTER,
								MESSAGE_TYPE.SINGLE,
								false
							);
							const store = configureStore({ reducer: combineReducers(reducers) });
							const { user } = setupTest(
								<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />,
								{
									store
								}
							);

							const decline = await screen.findByRole('button', {
								name: /decline/i
							});
							await act(async () => {
								await user.click(decline);
							});

							expect(modifyAppointmentSpy).not.toHaveBeenCalled();

							modifyAppointmentSpy.mockClear();
						});
						test('clicking twice in rapid succession sends a single request', async () => {
							setupFoldersStore();
							const interceptor = createAPIInterceptor(
								'post',
								declineCounterUrl,
								declineCounterSuccess()
							);
							const mailMsg = buildMailMessageType(
								MESSAGE_METHOD.COUNTER,
								MESSAGE_TYPE.SINGLE,
								false
							);
							const store = configureStore({ reducer: combineReducers(reducers) });
							setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
								store
							});

							const decline = await screen.findByRole('button', {
								name: /decline/i
							});

							/* eslint-disable testing-library/no-unnecessary-act, testing-library/prefer-user-event */
							await act(async () => {
								fireEvent.click(decline);
								fireEvent.click(decline);
							});
							/* eslint-enable testing-library/no-unnecessary-act, testing-library/prefer-user-event */

							expect(interceptor.getCalledTimes()).toBe(1);
						});
						test('the mail list is shown again once declined, so the trashed mail is not left open', async () => {
							setupFoldersStore();
							createAPIInterceptor('post', declineCounterUrl, declineCounterSuccess());
							const { replaceHistory } = mockUseHistoryNavigation();
							const mailMsg = buildMailMessageType(
								MESSAGE_METHOD.COUNTER,
								MESSAGE_TYPE.SINGLE,
								false
							);
							const store = configureStore({ reducer: combineReducers(reducers) });
							const { user } = setupTest(
								<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />,
								{
									store
								}
							);

							const decline = await screen.findByRole('button', {
								name: /decline/i
							});
							await act(async () => {
								await user.click(decline);
							});

							expect(replaceHistory).toHaveBeenCalledWith(`/mails/folder/${mailMsg.parent}`);
						});
						test('the counter mail is moved to trash once declined', async () => {
							setupFoldersStore();
							createAPIInterceptor('post', declineCounterUrl, declineCounterSuccess());
							const moveToTrash = vi.fn();
							const mailMsg = buildMailMessageType(
								MESSAGE_METHOD.COUNTER,
								MESSAGE_TYPE.SINGLE,
								false
							);
							const store = configureStore({ reducer: combineReducers(reducers) });
							const { user } = setupTest(
								<InviteResponse mailMsg={mailMsg} moveToTrash={moveToTrash} />,
								{
									store
								}
							);

							const decline = await screen.findByRole('button', {
								name: /decline/i
							});
							await act(async () => {
								await user.click(decline);
							});

							expect(moveToTrash).toHaveBeenCalledTimes(1);
						});
						test('the buttons are replaced by a confirmation once declined', async () => {
							setupFoldersStore();
							createAPIInterceptor('post', declineCounterUrl, declineCounterSuccess());
							const mailMsg = buildMailMessageType(
								MESSAGE_METHOD.COUNTER,
								MESSAGE_TYPE.SINGLE,
								false
							);
							const store = configureStore({ reducer: combineReducers(reducers) });
							const { user } = setupTest(
								<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />,
								{
									store
								}
							);

							const decline = await screen.findByRole('button', {
								name: /decline/i
							});
							await act(async () => {
								await user.click(decline);
							});

							await waitFor(() => {
								expect(screen.queryByRole('button', { name: /Decline/i })).not.toBeInTheDocument();
							});
							expect(screen.queryByRole('button', { name: /Accept/i })).not.toBeInTheDocument();
							expect(screen.getByText('You declined the proposed new time.')).toBeVisible();
						});
						test('a success snackbar confirms that the proposed new time was declined', async () => {
							setupFoldersStore();
							createAPIInterceptor('post', declineCounterUrl, declineCounterSuccess());
							const mailMsg = buildMailMessageType(
								MESSAGE_METHOD.COUNTER,
								MESSAGE_TYPE.SINGLE,
								false
							);
							const store = configureStore({ reducer: combineReducers(reducers) });
							const { user } = setupTest(
								<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />,
								{
									store
								}
							);

							const decline = await screen.findByRole('button', {
								name: /decline/i
							});
							await act(async () => {
								await user.click(decline);
							});

							const snackbar = await screen.findByTestId('snackbar');
							expect(
								within(snackbar).getByText('You declined the proposed new time')
							).toBeVisible();
							expect(within(snackbar).getByTestId('icon: CheckmarkOutline')).toBeVisible();
						});
						test('stays declined when the panel is re-created after the counter mail is trashed', async () => {
							setupFoldersStore();
							const interceptor = createAPIInterceptor(
								'post',
								declineCounterUrl,
								declineCounterSuccess()
							);
							const mailMsg = buildMailMessageType(
								MESSAGE_METHOD.COUNTER,
								MESSAGE_TYPE.SINGLE,
								false
							);
							const store = configureStore({ reducer: combineReducers(reducers) });
							const { user, unmount } = setupTest(
								<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />,
								{
									store
								}
							);

							await act(async () => {
								await user.click(await screen.findByRole('button', { name: /Decline/i }));
							});
							expect(interceptor.getCalledTimes()).toBe(1);

							unmount();
							setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
								store
							});

							expect(await screen.findByText('You declined the proposed new time.')).toBeVisible();
							expect(screen.queryByRole('button', { name: /Accept/i })).not.toBeInTheDocument();
							expect(screen.queryByRole('button', { name: /Decline/i })).not.toBeInTheDocument();
							expect(interceptor.getCalledTimes()).toBe(1);
						});
						test('is already declined when the counter mail sits in the trash', async () => {
							setupFoldersStore();
							setupServerSingleEventResponse(singleAppointmentResponse, singleGetMsgResponse);
							const mailMsg = buildMailMessageType(
								MESSAGE_METHOD.COUNTER,
								MESSAGE_TYPE.SINGLE,
								false,
								{ parent: FOLDERS.TRASH } as never
							);
							const store = configureStore({ reducer: combineReducers(reducers) });
							setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
								store
							});

							expect(await screen.findByText('You declined the proposed new time.')).toBeVisible();
							expect(screen.queryByRole('button', { name: /Accept/i })).not.toBeInTheDocument();
							expect(screen.queryByRole('button', { name: /Decline/i })).not.toBeInTheDocument();
						});
						test('a trashed proposal whose time was applied still reads as accepted', async () => {
							setupServerSingleEventResponse(singleAppointmentResponse, singleGetMsgResponse);
							setupFoldersStore();
							const appointmentComp = singleAppointmentResponse.appt[0].inv[0].comp[0];
							const mailMsg = buildMailMessageType(
								MESSAGE_METHOD.COUNTER,
								MESSAGE_TYPE.SINGLE,
								false,
								{
									parent: FOLDERS.TRASH,
									invite: [
										{
											tz: [],
											comp: [{ apptId: '1484', s: appointmentComp.s, e: appointmentComp.e }]
										}
									]
								} as never
							);
							const store = configureStore({ reducer: combineReducers(reducers) });
							setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
								store
							});

							expect(await screen.findByText('You accepted the proposed new time.')).toBeVisible();
						});
						test('the reader own proposal in the trash still offers no reply', async () => {
							setupFoldersStore();
							setupServerSingleEventResponse(singleAppointmentResponse, singleGetMsgResponse);
							const mailMsg = buildMailMessageType(
								MESSAGE_METHOD.COUNTER,
								MESSAGE_TYPE.SINGLE,
								false,
								{ parent: FOLDERS.TRASH, isSentByMe: true } as never
							);
							const store = configureStore({ reducer: combineReducers(reducers) });
							setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
								store
							});

							await screen.findByText(/^Proposed:/);

							expect(
								screen.queryByText('You declined the proposed new time.')
							).not.toBeInTheDocument();
							expect(await screen.findByRole('button', { name: /Decline/i })).toBeVisible();
						});
						test('shows an error and keeps the counter mail when the request fails', async () => {
							setupFoldersStore();
							getSetupServer().use(
								http.post(declineCounterUrl, async () => HttpResponse.json({ Body: { Fault: {} } }))
							);
							const moveToTrash = vi.fn();
							const mailMsg = buildMailMessageType(
								MESSAGE_METHOD.COUNTER,
								MESSAGE_TYPE.SINGLE,
								false
							);
							const store = configureStore({ reducer: combineReducers(reducers) });
							const { user } = setupTest(
								<InviteResponse mailMsg={mailMsg} moveToTrash={moveToTrash} />,
								{
									store
								}
							);

							const decline = await screen.findByRole('button', {
								name: /decline/i
							});
							await act(async () => {
								await user.click(decline);
							});

							expect(
								await screen.findByText('Something went wrong, please try again')
							).toBeVisible();
							expect(moveToTrash).not.toHaveBeenCalled();
							await waitFor(() => {
								expect(decline).toBeEnabled();
							});
							expect(screen.getByRole('button', { name: /Accept/i })).toBeEnabled();

							getSetupServer().use(
								http.post(declineCounterUrl, async () => declineCounterSuccess())
							);
						});
					});
				});
			});
			test.todo('CHARACTERIZATION TEST: if there is an equipment it will be visible');
			test.todo('CHARACTERIZATION TEST: if there is a meeting room it will be visible');
			test.todo('CHARACTERIZATION TEST: if there is a virtual meeting room it will be visible');
			test.todo('a divider');
			describe('a required participant section composed by:', () => {
				test('an icon', async () => {
					setupFoldersStore();
					const mailMsg = buildMailMessageType(MESSAGE_METHOD.COUNTER, MESSAGE_TYPE.SINGLE, false);
					createSoapAPIInterceptor('GetAppointment', {});
					const store = configureStore({ reducer: combineReducers(reducers) });
					setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
						store
					});

					const icon = await screen.findByTestId('icon: PeopleOutline');

					expect(icon).toBeVisible();
				});
				// mocked data is not aligned with the data received by mails. Use proper mock to test this behaviour
				test.skip('CHARACTERIZATION TEST: a string with "0 participants"', async () => {
					setupFoldersStore();
					const mailMsg = buildMailMessageType(MESSAGE_METHOD.COUNTER, MESSAGE_TYPE.SINGLE, false);
					const store = configureStore({ reducer: combineReducers(reducers) });
					setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
						store
					});

					const participantString = await screen.findByText(/0 participant/i);

					expect(participantString).toBeVisible();
				});
				test.todo('the chip of the organizer');
				test.todo('the chip of the participant');
				test.todo('maximum of 5 participants are visible');
				test.todo('if participants are more than 5 a more text is visible');
				test.todo('clicking on more will show all the participants');
			});
			describe('an optional participant section composed by:', () => {
				test('an icon', async () => {
					setupFoldersStore();
					const mailMsg = buildMailMessageType(MESSAGE_METHOD.COUNTER, MESSAGE_TYPE.SINGLE, false);
					createSoapAPIInterceptor('GetAppointment', {});
					const store = configureStore({ reducer: combineReducers(reducers) });
					setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
						store
					});

					const icon = await screen.findByTestId('icon: OptionalInviteeOutline');

					expect(icon).toBeVisible();
				});
				test('a string with the number of optional participants', async () => {
					setupFoldersStore();
					const mailMsg = buildMailMessageType(MESSAGE_METHOD.COUNTER, MESSAGE_TYPE.SINGLE, false);
					createSoapAPIInterceptor('GetAppointment', {});
					const store = configureStore({ reducer: combineReducers(reducers) });
					setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
						store
					});

					const participantString = await screen.findByText(/1 optional/i);

					expect(participantString).toBeVisible();
				});
				test.todo('the chip of the optional participant');
				test.todo('maximum of 5 optional participants are visible');
				test.todo('if participants are more than 5 a more text is visible');
				test.todo('clicking on more will show all the participants');
			});
			describe('a section for the description of the appointment composed by:', () => {
				test.todo('if there is no description this section is not visible');
				test.todo('a divider');
				test('an icon', async () => {
					setupFoldersStore();
					const mailMsg = buildMailMessageType(MESSAGE_METHOD.COUNTER, MESSAGE_TYPE.SINGLE, false);
					createSoapAPIInterceptor('GetAppointment', {});
					const store = configureStore({ reducer: combineReducers(reducers) });
					setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
						store
					});

					const messageIcon = await screen.findByTestId('icon: MessageSquareOutline');

					expect(messageIcon).toBeVisible();
				});
				test('a string with the entire message', async () => {
					setupFoldersStore();
					const mailMsg = buildMailMessageType(MESSAGE_METHOD.COUNTER, MESSAGE_TYPE.SINGLE, false);
					createSoapAPIInterceptor('GetAppointment', {});
					const store = configureStore({ reducer: combineReducers(reducers) });
					setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
						store
					});

					const messageString = await screen.findByText(mailMsg.invite[0].comp[0].desc[0]._content);

					expect(messageString).toBeVisible();
				});
			});
		});
	});

	describe('invite changes banner', () => {
		test('is shown when the mail-embedded invite description carries a changes block', async () => {
			setupFoldersStore();
			const changes = { message: { before: 'old', after: 'new' } };
			const mailMsg = buildMailMessageType(MESSAGE_METHOD.REQUEST, MESSAGE_TYPE.SINGLE, false, {
				invite: [
					{
						comp: [
							{
								desc: [{ _content: `Subject: test\n\n${formatInviteChangesText(changes)}` }]
							}
						]
					}
				]
			} as any);
			createSoapAPIInterceptor('GetAppointment', {});
			const store = configureStore({ reducer: combineReducers(reducers) });
			setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
				store
			});

			const banner = await screen.findByTestId('invite-changes-banner');

			expect(banner).toBeVisible();
			expect(await screen.findByText('"old" → "new"')).toBeVisible();
		});

		test('is shown when the changes block is only in the MIME parts (a GetMsg-fetched invitation email)', async () => {
			setupFoldersStore();
			const changes = { message: { before: 'old', after: 'new' } };
			const mailMsg = buildMailMessageType(MESSAGE_METHOD.REQUEST, MESSAGE_TYPE.SINGLE, false, {
				invite: [{ comp: [{ desc: [] }] }],
				parts: [
					{
						contentType: 'text/plain',
						content: `Subject: test\n\n${formatInviteChangesText(changes)}`
					}
				]
			} as any);
			createSoapAPIInterceptor('GetAppointment', {});
			const store = configureStore({ reducer: combineReducers(reducers) });
			setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
				store
			});

			const banner = await screen.findByTestId('invite-changes-banner');

			expect(banner).toBeVisible();
			expect(await screen.findByText('"old" → "new"')).toBeVisible();
		});

		test('is not shown when the mail-embedded invite description has no changes block', async () => {
			setupFoldersStore();
			const mailMsg = buildMailMessageType(MESSAGE_METHOD.REQUEST, MESSAGE_TYPE.SINGLE, false);
			createSoapAPIInterceptor('GetAppointment', {});
			const store = configureStore({ reducer: combineReducers(reducers) });
			setupTest(<InviteResponse mailMsg={mailMsg} moveToTrash={vi.fn()} />, {
				store
			});

			await screen.findByTestId('invite-response');

			expect(screen.queryByTestId('invite-changes-banner')).not.toBeInTheDocument();
		});
	});
});
