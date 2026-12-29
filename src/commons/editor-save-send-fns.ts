/*
 * SPDX-FileCopyrightText: 2023 Zextras <https://www.zextras.com>
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import { createAppointment } from '../store/actions/new-create-appointment';
import { modifyAppointment } from '../store/actions/new-modify-appointment';
import { proposeNewTime } from '../store/actions/propose-new-time';
import { AppDispatch } from '../store/redux';
import { setEditorSaving, updateEditor } from '../store/slices/editor-slice';
import { Editor, NotifyAttendeesOverride } from '../types/editor';

const createAppointmentFn = ({
	draft,
	editor,
	dispatch
}: {
	draft: boolean;
	editor: Editor;
	dispatch: AppDispatch;
}): Promise<any> =>
	dispatch(createAppointment({ draft, editor })).then(({ payload }) => {
		if (payload?.response) {
			dispatch(updateEditor({ id: payload.editor.id, editor: payload.editor }));
			return { response: payload.response, editor: payload.editor };
		}
		// on failure the payload is the SOAP fault, so callers can tell which error occurred
		return payload ?? {};
	});

const modifyAppointmentFn = ({
	draft,
	editor,
	dispatch,
	notifyAttendees
}: {
	draft: boolean;
	editor: Editor;
	dispatch: AppDispatch;
	notifyAttendees?: NotifyAttendeesOverride;
}): Promise<any> =>
	dispatch(modifyAppointment({ draft, editor, notifyAttendees })).then(({ payload }) => {
		const { response, error } = payload;
		if (response && !error) {
			dispatch(updateEditor({ id: payload.editor.id, editor: payload.editor }));
			return Promise.resolve({ response, editor: payload.editor });
		}
		return Promise.resolve(payload);
	});

const onProposeNewTime = async ({
	editorId,
	dispatch
}: {
	editorId: string;
	dispatch: AppDispatch;
}): Promise<any> =>
	dispatch(proposeNewTime({ id: editorId })).then(({ payload }) => {
		if (payload) {
			const { response, editor, error } = payload;
			if (response && !error) {
				dispatch(updateEditor({ id: editorId, editor }));
				return Promise.resolve({ response, editor });
			}
		}
		return Promise.resolve(payload);
	});

// Save and Send stay disabled until the request answers, so a second click cannot create the appointment again
const whileSaving = <T>(
	editorId: string,
	dispatch: AppDispatch,
	request: () => Promise<T>
): Promise<T> => {
	dispatch(setEditorSaving({ id: editorId, saving: true }));
	return request().finally(() => dispatch(setEditorSaving({ id: editorId, saving: false })));
};

export const onSave = ({
	draft = true,
	isNew = true,
	editor,
	dispatch,
	notifyAttendees
}: {
	draft?: boolean;
	isNew?: boolean;
	editor: Editor;
	dispatch: AppDispatch;
	notifyAttendees?: NotifyAttendeesOverride;
}): Promise<any> =>
	whileSaving(editor.id, dispatch, () =>
		isNew
			? createAppointmentFn({ draft, editor, dispatch })
			: modifyAppointmentFn({ draft, editor, dispatch, notifyAttendees })
	);

export const onSend = ({
	isNew,
	editor,
	dispatch,
	notifyAttendees
}: {
	isNew: boolean;
	editor: Editor;
	dispatch: AppDispatch;
	notifyAttendees?: NotifyAttendeesOverride;
}): Promise<any> =>
	editor?.isProposeNewTime
		? onProposeNewTime({ editorId: editor.id, dispatch })
		: onSave({ draft: false, isNew, editor, dispatch, notifyAttendees });
