/*
 * SPDX-FileCopyrightText: 2021 Zextras <https://www.zextras.com>
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import React, { ReactElement, useMemo } from 'react';

import { getColor, Icon, Padding, Row, Text, useTheme } from '@zextras/carbonio-design-system';
import { useFolder } from '@zextras/carbonio-ui-commons';

import { CalendarSharingStatusIcon } from '../../commons/calendar-sharing-status-icon';
import { getCalendarOwnerEmail, getFolderIcon } from '../../commons/utilities';
import { setCalendarColor } from '../../normalizations/normalizations-utils';
import { EventType } from '../../types/event';

export type CalendarInfoRowProps = {
	event: EventType;
};

export const CalendarInfoRow = ({ event }: CalendarInfoRowProps): ReactElement => {
	const calendar = useFolder(event.resource.calendar.id);
	const color = setCalendarColor({ color: calendar?.color, rgb: calendar?.rgb });
	const icon = useMemo(
		(): string => (calendar ? getFolderIcon({ item: calendar, checked: true }) : 'Calendar2'),
		[calendar]
	);
	const theme = useTheme();
	const ownerLabelColor = useMemo(() => getColor('gray1.active', theme), [theme]);
	const ownerEmail = useMemo(
		(): string | undefined => calendar && getCalendarOwnerEmail(calendar),
		[calendar]
	);

	return (
		<>
			{calendar && (
				<Row width="fill" mainAlignment="flex-start" padding={{ top: 'small' }}>
					<Row takeAvailableSpace mainAlignment="flex-start">
						<Padding right="small">
							<Icon icon={icon} size="medium" color={color.color} />
						</Padding>
						<Row orientation="vertical" mainAlignment="flex-start" crossAlignment="flex-start">
							<Text overflow="break-word" size="small" weight="bold">
								{calendar?.name}
							</Text>
							{ownerEmail && (
								<Text overflow="break-word" size="extrasmall" style={{ color: ownerLabelColor }}>
									{`(${ownerEmail})`}
								</Text>
							)}
						</Row>
						<CalendarSharingStatusIcon calendar={calendar} />
					</Row>
				</Row>
			)}
		</>
	);
};
