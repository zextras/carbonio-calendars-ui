/*
 * SPDX-FileCopyrightText: 2021 Zextras <https://www.zextras.com>
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import React, { ReactElement, useMemo } from 'react';

import styled from '@emotion/styled';
import {
	Container,
	getColor,
	Icon,
	Padding,
	Row,
	Text,
	Tooltip,
	useTheme
} from '@zextras/carbonio-design-system';
import { useFolder } from '@zextras/carbonio-ui-commons';
import { isNil, omitBy } from 'lodash';
import { useTranslation } from 'react-i18next';

import { useNeverSentWarningLabel } from '../../hooks/use-never-sent-warning-label';
import { setCalendarColor } from '../../normalizations/normalizations-utils';
import { EventType } from '../../types/event';
import { Invite } from '../../types/store/invite';
import { isOccurrenceOfSeries } from '../../utils/event';
import { EquipmentsRow } from '../event-summary-view/equipments-row';
import { FreeBusyStatusRowComponent } from '../event-summary-view/free-busy-status-row';
import { LocationRow } from '../event-summary-view/location-row';
import { MeetingRoomsRow } from '../event-summary-view/meeting-rooms-row';
import { NeverSentWarningRow } from '../event-summary-view/never-sent-warning-row';
import TagsRow from '../event-summary-view/tags-row';
import { TimeInfoRow } from '../event-summary-view/time-info-row';
import { VirtualRoomRow } from '../event-summary-view/virtual-room-row';
import { CalendarSharingStatusIcon } from 'commons/calendar-sharing-status-icon';
import { getCalendarOwnerEmail, getFolderIcon, isExternalSyncFolder } from 'commons/utilities';

const PaddedRow = styled(Row)`
	padding: 0.25rem 0.25rem;
`;

const CustomIcon = styled(Icon)`
	width: 1.125rem;
	height: 1.125rem;
`;

type SubjectProps = {
	subject: string;
	calendarColor: string;
	isPrivate: boolean;
};

const SubjectRow = ({ subject, calendarColor, isPrivate }: SubjectProps): ReactElement => (
	<Container mainAlignment="flex-start" orientation="horizontal">
		{isPrivate && <Icon icon="Lock" color={calendarColor} style={{ padding: '0.25rem' }} />}
		<Text size="small" overflow="break-word" style={{ fontWeight: '600' }}>
			{subject}
		</Text>
		{/* TODO: tags */}
	</Container>
);

const InviteNeverSentRow = (): ReactElement => {
	const [t] = useTranslation();
	return (
		<PaddedRow takeAvailableSpace>
			<Icon icon="AlertCircleOutline" color="error" />
			<Padding horizontal="small">
				<Text color="error">
					{t('label.invitation_not_sent', "You haven't sent the invitation to the attendees yet")}
				</Text>
			</Padding>
		</PaddedRow>
	);
};

const CustomIconInfo = ({
	tooltipLabel,
	color,
	icon
}: {
	tooltipLabel: ReactElement | string;
	color: string;
	icon: string;
}): ReactElement => (
	<Tooltip label={tooltipLabel} placement="left">
		<div>
			<CustomIcon icon={icon} size="medium" color={color} />
		</div>
	</Tooltip>
);

type DetailsPartProps = {
	event: EventType;
	subject: string;
	inviteNeverSent: boolean;
	isPrivate: boolean;
	invite: Invite;
};

export const DetailsPart = ({
	event,
	subject,
	inviteNeverSent,
	isPrivate,
	invite
}: DetailsPartProps): ReactElement | null => {
	const calendar = useFolder(event.resource.calendar.id);
	const eventIsfromExternalCalendar = isExternalSyncFolder(calendar ?? {});
	const [t] = useTranslation();
	const theme = useTheme();
	const ownerLabelColor = useMemo(() => getColor('gray1.active', theme), [theme]);

	const color = useMemo(
		() => setCalendarColor({ rgb: calendar?.rgb, color: calendar?.color }),
		[calendar?.color, calendar?.rgb]
	);

	const calendarIcon = useMemo(
		(): string => (calendar ? getFolderIcon({ item: calendar, checked: true }) : 'Calendar2'),
		[calendar]
	);

	const calendarTooltipLabel = useMemo((): ReactElement | string => {
		if (!calendar?.name) {
			return '';
		}
		const ownerEmail = getCalendarOwnerEmail(calendar);
		if (!ownerEmail) {
			return calendar.name;
		}
		return (
			<Container orientation="vertical" mainAlignment="flex-start" crossAlignment="flex-start">
				<Text size="small">{calendar.name}</Text>
				<Text size="extrasmall" style={{ color: ownerLabelColor }}>
					{`(${ownerEmail})`}
				</Text>
			</Container>
		);
	}, [calendar, ownerLabelColor]);

	const timeData = useMemo<{
		allDay?: boolean;
		start?: number;
		end?: number;
		timezone: string;
	}>(
		() => ({
			...omitBy(
				{
					allDay: event.allDay,
					start: event.start.getTime(),
					end: event.end.getTime()
				},
				isNil
			),
			timezone: invite?.tz ?? Intl.DateTimeFormat().resolvedOptions().timeZone
		}),
		[event.allDay, event.end, event.start, invite?.tz]
	);

	const locationData = useMemo(
		() =>
			omitBy(
				{
					class: invite.class,
					location: invite.location,
					locationUrl: invite.locationUrl
				},
				isNil
			),
		[invite.class, invite.location, invite.locationUrl]
	);

	const title = useMemo(() => {
		if (event.resource.class === 'PRI') {
			return subject || t('label.private', 'Private');
		}
		return subject;
	}, [event.resource.class, subject, t]);

	const neverSentWarningLabel = useNeverSentWarningLabel(invite.attendees);

	return calendar ? (
		<Container
			mainAlignment="flex-start"
			crossAlignment="flex-start"
			width="fill"
			height="fit"
			padding={{ top: 'large', horizontal: 'large', bottom: 'small' }}
			background={'gray6'}
		>
			<Row orientation="row" width="fill" takeAvailableSpace>
				<Row orientation="row" width="fill" takeAvailableSpace mainAlignment="flex-start">
					<Container orientation="row" width="fill" mainAlignment="space-between">
						<SubjectRow subject={title} calendarColor={color.color} isPrivate={isPrivate} />
						{eventIsfromExternalCalendar && (
							<CustomIconInfo
								tooltipLabel={t(
									'label.external_calendar_event',
									'Event from an ICS calendar added from URL'
								)}
								color={'gray0'}
								icon={'Link2'}
							/>
						)}
						<Padding right={'small'} />
						{isOccurrenceOfSeries(event.resource) && (
							<CustomIconInfo
								tooltipLabel={t('label.recurrent', 'Recurrent appointment')}
								color={'0'}
								icon={'Repeat'}
							/>
						)}
						<Padding right={'small'} />
						<CustomIconInfo
							tooltipLabel={calendarTooltipLabel}
							color={color.color}
							icon={calendarIcon}
						/>
						<CalendarSharingStatusIcon calendar={calendar} tooltipPlacement="left" />
					</Container>
					{timeData && <TimeInfoRow timeInfoData={timeData} />}
					{locationData && locationData?.class !== 'PRI' && (
						<LocationRow locationData={locationData} />
					)}
					<MeetingRoomsRow invite={invite} />
					<EquipmentsRow invite={invite} />
					{invite?.xprop && <VirtualRoomRow xprop={invite?.xprop} />}
					{invite && (
						<FreeBusyStatusRowComponent
							freeBusy={event.resource.freeBusy}
							organizer={invite?.organizer}
						/>
					)}
					{event?.resource?.tags?.length > 0 && <TagsRow event={event} hideIcon />}
				</Row>
			</Row>
			<Padding top={'medium'} />
			<NeverSentWarningRow neverSent={inviteNeverSent} label={neverSentWarningLabel} />
		</Container>
	) : null;
};
