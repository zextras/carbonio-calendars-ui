/*
 * SPDX-FileCopyrightText: 2026 Zextras <https://www.zextras.com>
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import React, { useMemo } from 'react';

import { Icon, Padding, Row, Tooltip, TooltipProps } from '@zextras/carbonio-design-system';
import { useTranslation } from 'react-i18next';

import { getCalendarSharingGrantsCount, isLinkChild } from './utilities';

type CalendarSharingStatusIconProps = {
	calendar:
		| {
				isLink?: boolean;
				absFolderPath?: string;
				acl?: { grant?: Array<unknown> };
		  }
		| undefined;
	tooltipPlacement?: TooltipProps['placement'];
	disabled?: boolean;
};

/**
 * Arrow icon telling the sharing direction of a calendar, the same pair used by the other modules:
 * - "Linked" (left arrow) for a calendar shared with the user, or nested in one
 * - "Shared" (right arrow) for a calendar the user has shared with other people
 */
export const CalendarSharingStatusIcon = ({
	calendar,
	tooltipPlacement,
	disabled
}: CalendarSharingStatusIconProps): React.JSX.Element | null => {
	const [t] = useTranslation();

	const status = useMemo((): { icon: string; color: string; tooltip: string } | null => {
		if (!calendar) {
			return null;
		}
		if (calendar.isLink || isLinkChild(calendar)) {
			return {
				icon: 'Linked',
				color: 'linked',
				tooltip: t('tooltip.folder_linked_status', 'Linked to me')
			};
		}
		const sharingGrantsCount = getCalendarSharingGrantsCount(calendar);
		if (sharingGrantsCount > 0) {
			return {
				icon: 'Shared',
				color: 'shared',
				tooltip: t('tooltip.folder_sharing_status', {
					count: sharingGrantsCount,
					defaultValue_one: 'Shared with {{count}} person',
					defaultValue: 'Shared with {{count}} people'
				})
			};
		}
		return null;
	}, [calendar, t]);

	if (!status) {
		return null;
	}

	return (
		<Padding left="small">
			<Tooltip placement={tooltipPlacement} label={status.tooltip}>
				<Row>
					<Icon icon={status.icon} color={status.color} size="medium" disabled={disabled} />
				</Row>
			</Tooltip>
		</Padding>
	);
};
