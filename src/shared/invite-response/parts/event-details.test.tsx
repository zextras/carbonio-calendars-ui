/*
 * SPDX-FileCopyrightText: 2026 Zextras <https://www.zextras.com>
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import React from 'react';

import { screen } from '@testing-library/react';

import { EventDetails } from './event-details';
import { CRB_XPARAMS, CRB_XPROPS } from '../../../constants/xprops';
import mockedData from '../../../test/generators';
import { setupTest } from '@test-setup';

const ROOM_NAME = 'Weekly sync';

const getInviteWithRoomLink = (roomLink: string): ReturnType<typeof mockedData.getInvite> =>
	mockedData.getInvite({
		context: {
			location: '',
			xprop: [
				{
					name: CRB_XPROPS.MEETING_ROOM,
					value: '',
					xparam: [
						{ name: CRB_XPARAMS.ROOM_NAME, value: ROOM_NAME },
						{ name: CRB_XPARAMS.ROOM_LINK, value: roomLink }
					]
				}
			]
		}
	});

describe('EventDetails', () => {
	describe('virtual room', () => {
		test.each(['https://example.com/room', 'http://example.com/room'])(
			'renders the room name as a link to %s',
			(roomLink) => {
				setupTest(<EventDetails invite={getInviteWithRoomLink(roomLink)} />);

				expect(screen.getByRole('link', { name: ROOM_NAME })).toHaveAttribute('href', roomLink);
			}
		);

		test.each(['ftp://example.com/room', 'mailto:room@example.com', 'example.com/room'])(
			'renders the room name as plain text when the link is %s',
			(roomLink) => {
				setupTest(<EventDetails invite={getInviteWithRoomLink(roomLink)} />);

				expect(screen.getByText(ROOM_NAME)).toBeVisible();
				expect(screen.queryByRole('link')).not.toBeInTheDocument();
			}
		);
	});
});
