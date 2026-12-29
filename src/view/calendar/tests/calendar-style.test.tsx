/*
 * SPDX-FileCopyrightText: 2026 Zextras <https://www.zextras.com>
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import React from 'react';

import CalendarStyle from '../calendar-style';
import { setupTest, screen } from '@test-setup';

// Same order as react-big-calendar's DayColumn: events, slot selection, current-time line
const DaySlot = (): React.JSX.Element => (
	<div className="rbc-day-slot rbc-time-column rbc-now rbc-today">
		<div className="rbc-events-container">
			<div className="rbc-event" data-testid="event" />
		</div>
		<div className="rbc-slot-selection" data-testid="slot-selection" />
		<div className="rbc-current-time-indicator" data-testid="current-time-indicator" />
	</div>
);

const zIndexOf = (element: HTMLElement): number => Number(getComputedStyle(element).zIndex);

describe('calendar style', () => {
	test('the current-time line is drawn above the appointments of the day', () => {
		setupTest(
			<>
				<CalendarStyle />
				<DaySlot />
			</>
		);

		expect(zIndexOf(screen.getByTestId('current-time-indicator'))).toBeGreaterThan(
			zIndexOf(screen.getByTestId('event'))
		);
	});

	test('the slot selection stays below the appointments of the day', () => {
		setupTest(
			<>
				<CalendarStyle />
				<DaySlot />
			</>
		);

		expect(zIndexOf(screen.getByTestId('slot-selection'))).toBeLessThan(
			zIndexOf(screen.getByTestId('event'))
		);
	});

	test('the current-time line does not catch clicks meant for the appointments', () => {
		setupTest(
			<>
				<CalendarStyle />
				<DaySlot />
			</>
		);

		expect(getComputedStyle(screen.getByTestId('current-time-indicator')).pointerEvents).toBe(
			'none'
		);
	});
});
