/*
 * SPDX-FileCopyrightText: 2026 Zextras <https://www.zextras.com>
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */

// A real GetShareInfoResponse from the test server: user1 has no display name, so the server omits ownerName
export const getShareInfoOwnerWithoutDisplayName = {
	share: [
		{
			ownerId: '36a875a5-a6d3-4bdd-b54f-d208cfe8634b',
			ownerEmail: 'user1@example.com',
			folderId: 10,
			folderUuid: '42fa62fb-679e-43ca-945e-a6268bca0975',
			folderPath: '/Calendar',
			view: 'appointment',
			rights: 'r',
			granteeType: 'usr',
			granteeId: '0ce71456-1a6b-4795-8f72-7c9c62ee82d1',
			granteeName: 'user2@example.com',
			mid: '257'
		},
		{
			ownerId: '16dd5b50-11b3-4bf8-98c6-196d092e1bf2',
			ownerEmail: 'user3@example.com',
			ownerName: 'User 3',
			folderId: 10,
			folderUuid: '27cb499d-12fe-42a6-b6c8-db7ee28b48e7',
			folderPath: '/Calendar',
			view: 'appointment',
			rights: 'r',
			granteeType: 'usr',
			granteeId: '0ce71456-1a6b-4795-8f72-7c9c62ee82d1',
			granteeName: 'user2@example.com',
			mid: '258'
		}
	]
};
