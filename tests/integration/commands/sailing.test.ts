import { Bank, convertLVLtoXP } from 'oldschooljs';
import { describe, expect, test } from 'vitest';

import {
	addShipSalvage,
	consumeStoredSalvage,
	getOrCreateUserShip,
	getStoredSalvage,
	updateConfiguredShip
} from '@/lib/skilling/skills/sailing/ship.js';
import { craftCommand } from '@/mahoji/commands/craft.js';
import { createTestUser } from '../util.js';

describe('Sailing materials and salvage', () => {
	test('Crafts linen sails material from flax through yarn', async () => {
		const user = await createTestUser(new Bank().add('Flax', 4), {
			skills_crafting: convertLVLtoXP(12)
		});
		const beforeXP = user.skillsAsXP.crafting;

		await user.runCmdAndTrip(craftCommand, { name: 'Linen yarn', quantity: 4 });
		await user.bankAmountMatch('Flax', 0);
		await user.bankAmountMatch('Linen yarn', 4);

		await user.runCmdAndTrip(craftCommand, { name: 'Bolt of linen', quantity: 2 });
		await user.bankAmountMatch('Linen yarn', 0);
		await user.bankAmountMatch('Bolt of linen', 2);
		expect(user.skillsAsXP.crafting - beforeXP).toBe(104);
	});

	test('Overlapping salvage claims cannot consume the same salvage twice', async () => {
		const user = await createTestUser();
		await updateConfiguredShip(user.id, 'raft', { salvage: { small: 10, fishermans: 4 } });
		await updateConfiguredShip(user.id, 'skiff', { salvage: { small: 6 } });

		const claims = await Promise.all([
			consumeStoredSalvage(user.id, 'raft', 'small', 7),
			consumeStoredSalvage(user.id, 'raft', 'small', 7)
		]);
		expect(claims.flat().reduce((total, [, quantity]) => total + quantity, 0)).toBe(10);
		const ship = await getOrCreateUserShip(user.id);
		expect(getStoredSalvage(ship, 'raft')).toEqual({ fishermans: 4 });
		expect(getStoredSalvage(ship, 'skiff')).toEqual({ small: 6 });
	});

	test('Trip deposits do not restore salvage that has already been consumed', async () => {
		const user = await createTestUser();
		await updateConfiguredShip(user.id, 'raft', { salvage: { small: 10 } });

		const [claim] = await Promise.all([
			consumeStoredSalvage(user.id, 'raft'),
			addShipSalvage(user.id, 'raft', 'small', 5)
		]);
		const remainingClaim = await consumeStoredSalvage(user.id, 'raft');
		expect([...claim, ...remainingClaim].reduce((total, [, quantity]) => total + quantity, 0)).toBe(15);
		expect(getStoredSalvage(await getOrCreateUserShip(user.id), 'raft')).toEqual({});
	});
});
