/*
 * SPDX-FileCopyrightText: 2026 Zextras <https://www.zextras.com>
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import React from 'react';

import { combineReducers, configureStore } from '@reduxjs/toolkit';
import { act } from '@testing-library/react';
import { ResFolder } from '@zextras/carbonio-ui-commons';

import { SharesModal } from './shares-modal';
import { reducers } from '../../store/redux';
import { getShareInfoOwnerWithoutDisplayName } from '../../test/mocks/network/get-share-info-owner-without-display-name';
import { screen, setupTest } from '@test-setup';
import { createSoapAPIInterceptor } from '@test-utils/network/msw/create-api-interceptor';

type CapturedLink = { name: string; zid: string };

const UNCHECKED_ICON = 'icon: Square';

const shares = getShareInfoOwnerWithoutDisplayName.share.map(
	(share) => ({ ...share, folderId: `${share.folderId}` }) as unknown as ResFolder
);
const [ownerWithoutDisplayName, ownerWithDisplayName] = shares;
const ownerEmail = ownerWithoutDisplayName.ownerEmail ?? '';
const otherOwnerWithoutDisplayName = {
	...ownerWithoutDisplayName,
	ownerId: 'another-owner-id',
	ownerEmail: 'user4@example.com'
};

// the accordion items accept clicks once their open transition has run
const runAccordionTransitions = (): void => {
	act(() => {
		vi.runOnlyPendingTimers();
	});
};

const setupModal = (calendars: Array<ResFolder>): ReturnType<typeof setupTest> => {
	const result = setupTest(<SharesModal calendars={calendars} onClose={vi.fn()} />, {
		store: configureStore({ reducer: combineReducers(reducers) })
	});
	runAccordionTransitions();
	return result;
};

const captureMountpointLinks = async (): Promise<Array<CapturedLink>> => {
	const batch = await createSoapAPIInterceptor<{
		CreateMountpointRequest: Array<{ link: CapturedLink }>;
	}>('Batch');
	return batch.CreateMountpointRequest.map(({ link }) => link);
};

describe('SharesModal', () => {
	it('names the owner by display name in the group header', () => {
		setupModal([ownerWithDisplayName]);

		expect(screen.getByText('User 3')).toBeVisible();
	});

	it('keeps owners with the same display name in separate groups', () => {
		setupModal([ownerWithDisplayName, { ...ownerWithDisplayName, ownerId: 'another-owner-id' }]);

		expect(screen.getAllByText('User 3')).toHaveLength(2);
	});

	it('finds the owner by display name with the owner filter', async () => {
		const { user } = setupModal(shares);

		await user.type(screen.getByRole('textbox'), 'User 3');

		expect(screen.getByText('User 3')).toBeVisible();
		expect(screen.queryByText(ownerEmail)).not.toBeInTheDocument();
	});

	describe('when the owner has no display name', () => {
		it('names the owner by email in the group header', () => {
			setupModal([ownerWithoutDisplayName]);

			expect(screen.getByText(ownerEmail)).toBeVisible();
		});

		it('keeps the calendars of different owners in separate groups', () => {
			setupModal([ownerWithoutDisplayName, otherOwnerWithoutDisplayName]);

			expect(screen.getByText(ownerEmail)).toBeVisible();
			expect(screen.getByText('user4@example.com')).toBeVisible();
		});

		it('finds the owner by email with the owner filter', async () => {
			const { user } = setupModal(shares);

			await user.type(screen.getByRole('textbox'), 'user1');

			expect(screen.getByText(ownerEmail)).toBeVisible();
			expect(screen.queryByText('User 3')).not.toBeInTheDocument();
		});

		it('names the mountpoint after the owner email, never "of undefined"', async () => {
			const capturedLinks = captureMountpointLinks();
			const { user } = setupModal(shares);

			const [firstCheckbox, secondCheckbox] = screen.getAllByTestId(UNCHECKED_ICON);
			await user.click(firstCheckbox);
			await user.click(secondCheckbox);
			await user.click(screen.getByRole('button', { name: /add/i }));

			expect(await capturedLinks).toEqual([
				expect.objectContaining({
					zid: ownerWithoutDisplayName.ownerId,
					name: 'label.calendar label.of user1@example.com'
				}),
				expect.objectContaining({
					zid: ownerWithDisplayName.ownerId,
					name: 'label.calendar label.of User 3'
				})
			]);
		});

		it('adds every calendar checked after using the owner filter', async () => {
			const capturedLinks = captureMountpointLinks();
			const { user } = setupModal(shares);

			await user.type(screen.getByRole('textbox'), 'user1');
			await user.clear(screen.getByRole('textbox'));
			runAccordionTransitions();
			const [firstCheckbox, secondCheckbox] = screen.getAllByTestId(UNCHECKED_ICON);
			await user.click(firstCheckbox);
			await user.click(secondCheckbox);
			await user.click(screen.getByRole('button', { name: /add/i }));

			expect(await capturedLinks).toEqual([
				expect.objectContaining({ zid: ownerWithoutDisplayName.ownerId }),
				expect.objectContaining({ zid: ownerWithDisplayName.ownerId })
			]);
		});

		it('unchecking one of two owners keeps the calendar of the other', async () => {
			const capturedLinks = captureMountpointLinks();
			const { user } = setupModal([ownerWithoutDisplayName, otherOwnerWithoutDisplayName]);

			const [firstCheckbox, secondCheckbox] = screen.getAllByTestId(UNCHECKED_ICON);
			await user.click(firstCheckbox);
			await user.click(secondCheckbox);
			await user.click(screen.getAllByTestId('icon: CheckmarkSquare')[0]);
			const addButton = screen.getByRole('button', { name: /add/i });
			expect(addButton).toBeEnabled();
			await user.click(addButton);

			expect(await capturedLinks).toEqual([
				expect.objectContaining({ zid: otherOwnerWithoutDisplayName.ownerId })
			]);
		});
	});
});
