/*
 * SPDX-FileCopyrightText: 2026 Zextras <https://www.zextras.com>
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import React from 'react';

import { configureStore, EnhancedStore } from '@reduxjs/toolkit';
import { screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { combineReducers } from 'redux';

import { generateEditor } from '../../../../commons/editor-generator';
import { onSave } from '../../../../commons/editor-save-send-fns';
import { reducers, RootState } from '../../../../store/redux';
import { editEditorAttendees } from '../../../../store/slices/editor-slice';
import { EditorSaveButton } from '../editor-save-button';
import { EditorSendButton } from '../editor-send-button';
import { getSetupServer } from '@jest-setup';
import { setupTest } from '@test-setup';
import { generateSendToDistributionListDeniedResponseBody } from 'test/generators/utils';

const DEFAULT_ATTENDEE = { email: 'user@test.com' };

type PendingRequest = { calls: () => number; answer: () => void };

// Keeps every request of that kind pending until answer() is called, like a slow server
const interceptPending = (
	request: 'CreateAppointment' | 'ModifyAppointment',
	response: Record<string, unknown>
): PendingRequest => {
	let calls = 0;
	let release: () => void = () => undefined;
	const gate = new Promise<void>((resolve) => {
		release = resolve;
	});
	getSetupServer().use(
		http.post(`/service/soap/${request}Request`, async () => {
			calls += 1;
			await gate;
			return HttpResponse.json({ Body: { [`${request}Response`]: response } });
		})
	);
	return { calls: () => calls, answer: (): void => release() };
};

const interceptPendingCreate = (response: Record<string, unknown>): PendingRequest =>
	interceptPending('CreateAppointment', response);

type Store = EnhancedStore<RootState>;

const makeStore = (): Store => configureStore({ reducer: combineReducers(reducers) });

const setupNewEditor = (): { store: Store; editorId: string } => {
	const store = makeStore();
	const editor = generateEditor({
		context: {
			dispatch: store.dispatch,
			folders: {},
			title: 'Team Meeting',
			attendees: [DEFAULT_ATTENDEE]
		}
	});
	return { store, editorId: editor.id };
};

const selectIsNew = (store: Store, editorId: string): boolean | undefined =>
	store.getState().editor.editors[editorId]?.isNew;

const renderButtons = (store: Store, editorId: string): ReturnType<typeof setupTest> =>
	setupTest(
		<>
			<EditorSaveButton editorId={editorId} />
			<EditorSendButton editorId={editorId} />
		</>,
		{ store }
	);

describe('Save and Send of a new appointment while its creation is pending', () => {
	it('creates the appointment once when Save is clicked again before the answer', async () => {
		const create = interceptPendingCreate({ calItemId: '1', invId: '1-1' });
		const { store, editorId } = setupNewEditor();
		const { user } = renderButtons(store, editorId);
		const save = screen.getByRole('button', { name: /save/i });

		await user.click(save);
		await waitFor(() => expect(create.calls()).toBe(1));
		await user.click(save);
		await user.click(save);

		create.answer();
		await waitFor(() => expect(selectIsNew(store, editorId)).toBe(false));
		expect(create.calls()).toBe(1);
	});

	it('creates the appointment once when Send is clicked again before the answer', async () => {
		const create = interceptPendingCreate({ calItemId: '1', invId: '1-1' });
		const { store, editorId } = setupNewEditor();
		const { user } = renderButtons(store, editorId);
		const send = screen.getByRole('button', { name: /send/i });

		await user.click(send);
		await waitFor(() => expect(create.calls()).toBe(1));
		await user.click(send);
		await user.click(send);

		create.answer();
		await waitFor(() => expect(selectIsNew(store, editorId)).toBe(false));
		expect(create.calls()).toBe(1);
	});

	it('does not send a second creation when Send is clicked while Save is pending', async () => {
		const create = interceptPendingCreate({ calItemId: '1', invId: '1-1' });
		const { store, editorId } = setupNewEditor();
		const { user } = renderButtons(store, editorId);

		await user.click(screen.getByRole('button', { name: /save/i }));
		await waitFor(() => expect(create.calls()).toBe(1));
		await user.click(screen.getByRole('button', { name: /send/i }));

		create.answer();
		await waitFor(() => expect(selectIsNew(store, editorId)).toBe(false));
		expect(create.calls()).toBe(1);
	});

	it('disables Save and Send until the creation answers', async () => {
		const create = interceptPendingCreate({ calItemId: '1', invId: '1-1' });
		const { store, editorId } = setupNewEditor();
		const { user } = renderButtons(store, editorId);

		await user.click(screen.getByRole('button', { name: /save/i }));

		await waitFor(() => expect(screen.getByRole('button', { name: /save/i })).toBeDisabled());
		expect(screen.getByRole('button', { name: /send/i })).toBeDisabled();
		create.answer();
		await waitFor(() => expect(screen.getByRole('button', { name: /save/i })).toBeEnabled());
	});

	it('enables Save and Send again when the creation fails', async () => {
		const { Fault } = generateSendToDistributionListDeniedResponseBody({
			invalid: ['devs@test.com']
		});
		const create = interceptPendingCreate({ Fault });
		const { store, editorId } = setupNewEditor();
		const { user } = renderButtons(store, editorId);
		const save = screen.getByRole('button', { name: /save/i });

		await user.click(save);
		await waitFor(() => expect(save).toBeDisabled());
		create.answer();

		await waitFor(() => expect(save).toBeEnabled());
		expect(screen.getByRole('button', { name: /send/i })).toBeEnabled();
	});

	it('gives the keyboard focus back to Save when the creation answers', async () => {
		const create = interceptPendingCreate({ calItemId: '1', invId: '1-1' });
		const { store, editorId } = setupNewEditor();
		const { user } = renderButtons(store, editorId);
		const save = screen.getByRole('button', { name: /save/i });

		save.focus();
		await user.keyboard('{Enter}');
		await waitFor(() => expect(create.calls()).toBe(1));
		// the browser moves the focus to the page when the focused button is disabled; jsdom does not
		save.blur();
		create.answer();

		await waitFor(() => expect(save).toHaveFocus());
	});

	it('leaves the focus alone when Save was clicked with the mouse', async () => {
		const create = interceptPendingCreate({ calItemId: '1', invId: '1-1' });
		const { store, editorId } = setupNewEditor();
		const { user } = renderButtons(store, editorId);
		const save = screen.getByRole('button', { name: /save/i });

		await user.click(save);
		await waitFor(() => expect(create.calls()).toBe(1));
		save.blur();
		create.answer();

		await waitFor(() => expect(save).toBeEnabled());
		expect(document.body).toHaveFocus();
	});

	it('leaves the focus where the user moved it while the creation was pending', async () => {
		const create = interceptPendingCreate({ calItemId: '1', invId: '1-1' });
		const { store, editorId } = setupNewEditor();
		const { user } = setupTest(
			<>
				<EditorSaveButton editorId={editorId} />
				<input aria-label="title" />
			</>,
			{ store }
		);
		const save = screen.getByRole('button', { name: /save/i });

		save.focus();
		await user.keyboard('{Enter}');
		await waitFor(() => expect(create.calls()).toBe(1));
		const title = screen.getByRole('textbox', { name: 'title' });
		title.focus();
		create.answer();

		await waitFor(() => expect(save).toBeEnabled());
		expect(title).toHaveFocus();
	});

	it('does not focus Save after a later save when its own press only opened a dialog', async () => {
		const modify = interceptPending('ModifyAppointment', {});
		const store = makeStore();
		const editor = generateEditor({
			context: {
				dispatch: store.dispatch,
				folders: {},
				title: 'Team Meeting',
				isNew: false,
				attendees: [DEFAULT_ATTENDEE]
			}
		});
		store.dispatch(
			editEditorAttendees({
				id: editor.id,
				attendees: [DEFAULT_ATTENDEE, { email: 'new-attendee@test.com' }]
			})
		);
		const { user } = setupTest(<EditorSaveButton editorId={editor.id} />, { store });
		const save = screen.getByRole('button', { name: /save/i });

		save.focus();
		await user.keyboard('{Enter}');
		await user.click(await screen.findByRole('button', { name: /cancel/i }));
		// a save that does not come from this button, as when the appointment is dragged in the calendar
		const saving = onSave({ isNew: false, editor, dispatch: store.dispatch });
		await waitFor(() => expect(modify.calls()).toBe(1));
		save.blur();
		modify.answer();
		await saving;

		await waitFor(() => expect(save).toBeEnabled());
		expect(save).not.toHaveFocus();
	});
});
