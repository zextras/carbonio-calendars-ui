/*
 * SPDX-FileCopyrightText: 2026 Zextras <https://www.zextras.com>
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import React from 'react';

import { FOLDER_VIEW } from '@zextras/carbonio-ui-commons';

import { SharesInfoModal } from './shares-info-modal';
import { generateFolder } from '../../__test__/mocks/folders/folders-generator';
import { setupTest, screen } from '../../__test__/test-setup';

describe('Shares info modal', () => {
	test('the header has a close icon that closes the modal', async () => {
		const onClose = vi.fn();
		const folder = { ...generateFolder({ view: FOLDER_VIEW.appointment }), owner: 'a@b.it' };

		const { user } = setupTest(<SharesInfoModal onClose={onClose} folder={folder} />);

		await user.click(screen.getByTestId('icon: Close'));

		expect(onClose).toHaveBeenCalledTimes(1);
	});
});
