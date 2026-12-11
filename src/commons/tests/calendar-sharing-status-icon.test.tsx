/*
 * SPDX-FileCopyrightText: 2026 Zextras <https://www.zextras.com>
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import React from 'react';

import { Grant } from '@zextras/carbonio-ui-commons';

import { CalendarSharingStatusIcon } from '../calendar-sharing-status-icon';
import { TEST_SELECTORS } from 'constants/test-utils';
import { setupTest, screen } from '@test-setup';
import { generateFolder } from '@test-utils/folders/folders-generator';
import { populateFoldersStore } from '@test-utils/store/folders';

const grant: Grant = {
	zid: '8296bac8-8749-42c0-be86-f3dfa02c6719',
	gt: 'usr',
	perm: 'r',
	d: 'foo@test.com'
};

describe('CalendarSharingStatusIcon', () => {
	it('renders nothing without a calendar', () => {
		populateFoldersStore();

		setupTest(<CalendarSharingStatusIcon calendar={undefined} />);

		expect(screen.queryByTestId(TEST_SELECTORS.ICONS.shared)).not.toBeInTheDocument();
		expect(screen.queryByTestId(TEST_SELECTORS.ICONS.linked)).not.toBeInTheDocument();
	});

	it('renders nothing for an own calendar that is not shared', () => {
		const calendar = generateFolder({ view: 'appointment', id: '2345', acl: { grant: [] } });
		populateFoldersStore({ customFolders: [calendar] });

		setupTest(<CalendarSharingStatusIcon calendar={calendar} />);

		expect(screen.queryByTestId(TEST_SELECTORS.ICONS.shared)).not.toBeInTheDocument();
		expect(screen.queryByTestId(TEST_SELECTORS.ICONS.linked)).not.toBeInTheDocument();
	});

	it('renders the Shared icon for a calendar the user has shared with other people', () => {
		const calendar = generateFolder({ view: 'appointment', id: '2345', acl: { grant: [grant] } });
		populateFoldersStore({ customFolders: [calendar] });

		setupTest(<CalendarSharingStatusIcon calendar={calendar} />);

		expect(screen.getByTestId(TEST_SELECTORS.ICONS.shared)).toBeVisible();
		expect(screen.queryByTestId(TEST_SELECTORS.ICONS.linked)).not.toBeInTheDocument();
	});

	it('renders the Linked icon for a calendar shared with the user', () => {
		const calendar = generateFolder({
			view: 'appointment',
			id: '2345',
			isLink: true,
			acl: { grant: [grant] }
		});
		populateFoldersStore({ customFolders: [calendar] });

		setupTest(<CalendarSharingStatusIcon calendar={calendar} />);

		expect(screen.getByTestId(TEST_SELECTORS.ICONS.linked)).toBeVisible();
		expect(screen.queryByTestId(TEST_SELECTORS.ICONS.shared)).not.toBeInTheDocument();
	});

	it('renders the Linked icon for a calendar nested in a calendar shared with the user', () => {
		const linkedParent = generateFolder({
			view: 'appointment',
			id: '2345',
			name: 'LinkedParent',
			isLink: true,
			absFolderPath: '/LinkedParent'
		});
		const child = generateFolder({
			view: 'appointment',
			id: '2346',
			name: 'LinkedChild',
			absFolderPath: '/LinkedParent/LinkedChild'
		});
		populateFoldersStore({ customFolders: [linkedParent, child] });

		setupTest(<CalendarSharingStatusIcon calendar={child} />);

		expect(screen.getByTestId(TEST_SELECTORS.ICONS.linked)).toBeVisible();
	});
});
