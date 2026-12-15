import { Prisma, type UserShip } from '@/prisma/main.js';
import type { BarracudaTrialsProgress } from '@/lib/skilling/skills/sailing/barracudaTrials.js';
import type { SailingFacilityId } from '@/lib/skilling/skills/sailing/facilities.js';
import {
	addStoredSalvage,
	removeStoredSalvage,
	type SalvagingShipwreckId,
	SalvagingShipwrecks,
	type StoredSalvage
} from '@/lib/skilling/skills/sailing/salvaging.js';
import {
	getDefaultShipParts,
	normaliseShipParts,
	type SailingShipParts,
	type SailingShipType
} from '@/lib/skilling/skills/sailing/shipParts.js';

export type SailingShipSnapshot = {
	shipType: SailingShipType;
	facilities: SailingFacilityId[];
	parts: SailingShipParts;
};

export type SailingConfiguredShip = {
	facilities?: SailingFacilityId[];
	parts?: SailingShipParts;
	salvage?: StoredSalvage;
};

export type SailingUpgradesBank = {
	activeShipType?: SailingShipType;
	ownedShipTypes?: SailingShipType[];
	ships?: Partial<Record<SailingShipType, SailingConfiguredShip>>;
	clamItemId?: number | null;
	clamFedAt?: number | null;
	completedChartingTaskIds?: number[];
	claimedChartingCompletionBonuses?: string[];
	barracudaTrials?: BarracudaTrialsProgress;
};

export function getUpgradesBank(ship: UserShip): SailingUpgradesBank {
	const raw = ship.upgrades_bank as SailingUpgradesBank | null;
	return raw ?? {};
}

export function getActiveShipType(ship: UserShip): SailingShipType {
	return getUpgradesBank(ship).activeShipType ?? 'raft';
}

export function getOwnedShipTypes(ship: UserShip): SailingShipType[] {
	const upgrades = getUpgradesBank(ship);
	const ships = getShips(upgrades);
	const owned = new Set<SailingShipType>(['raft', ...(upgrades.ownedShipTypes ?? [])]);
	const activeShipType = upgrades.activeShipType;
	if (activeShipType) owned.add(activeShipType);
	for (const shipType of Object.keys(ships) as SailingShipType[]) {
		owned.add(shipType);
	}
	return [...owned];
}

export function getConfiguredShip(
	ship: UserShip,
	shipType: SailingShipType = getActiveShipType(ship)
): SailingConfiguredShip {
	return getUpgradesBank(ship).ships?.[shipType] ?? {};
}

export function getInstalledFacilities(
	ship: UserShip,
	shipType: SailingShipType = getActiveShipType(ship)
): SailingFacilityId[] {
	return getConfiguredShip(ship, shipType).facilities ?? [];
}

export function getShipParts(ship: UserShip, shipType: SailingShipType = getActiveShipType(ship)): SailingShipParts {
	return normaliseShipParts(getConfiguredShip(ship, shipType).parts, shipType);
}

export function getClamItem(ship: UserShip) {
	const upgrades = getUpgradesBank(ship);
	return {
		itemId: upgrades.clamItemId ?? null,
		fedAt: upgrades.clamFedAt ?? null
	};
}

export function hasFacility(ship: UserShip, facility: SailingFacilityId): boolean {
	return getInstalledFacilities(ship).includes(facility);
}

export function getCompletedChartingTaskIds(ship: UserShip): number[] {
	return getUpgradesBank(ship).completedChartingTaskIds ?? [];
}

export function getClaimedChartingCompletionBonuses(ship: UserShip): string[] {
	return getUpgradesBank(ship).claimedChartingCompletionBonuses ?? [];
}

export function getStoredSalvage(ship: UserShip, shipType: SailingShipType = getActiveShipType(ship)): StoredSalvage {
	return getConfiguredShip(ship, shipType).salvage ?? {};
}

export function getBarracudaTrialsProgress(ship: UserShip): BarracudaTrialsProgress {
	return getUpgradesBank(ship).barracudaTrials ?? {};
}

export function getShips(upgrades: SailingUpgradesBank): Partial<Record<SailingShipType, SailingConfiguredShip>> {
	return upgrades.ships ?? {};
}

async function runSerializableShipUpdate<T>(operation: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
	for (let attempt = 1; attempt <= 3; attempt++) {
		try {
			return await prisma.$transaction(operation, {
				isolationLevel: Prisma.TransactionIsolationLevel.Serializable
			});
		} catch (error) {
			if (attempt === 3 || (error as { code?: string }).code !== 'P2034') {
				throw error;
			}
		}
	}
	throw new Error('Failed to update Sailing ship state.');
}

async function getOrCreateUserShipWithClient(
	client: Pick<typeof prisma, 'userShip'>,
	userID: string
): Promise<UserShip> {
	return client.userShip.upsert({
		where: { user_id: userID },
		create: { user_id: userID },
		update: {}
	});
}

export async function updateUpgradesBank(userID: string, updates: Partial<SailingUpgradesBank>) {
	return runSerializableShipUpdate(async tx => {
		const ship = await getOrCreateUserShipWithClient(tx, userID);
		const current = getUpgradesBank(ship);
		const next = {
			...current,
			...updates
		};
		return tx.userShip.update({
			where: { user_id: userID },
			data: { upgrades_bank: next }
		});
	});
}

async function mutateConfiguredShip<T>(
	userID: string,
	shipType: SailingShipType,
	mutate: (ship: SailingConfiguredShip) => { updates: Partial<SailingConfiguredShip>; result: T }
) {
	return runSerializableShipUpdate(async tx => {
		const ship = await getOrCreateUserShipWithClient(tx, userID);
		const current = getUpgradesBank(ship);
		const currentShips = getShips(current);
		const currentShip = currentShips[shipType] ?? {
			parts: getDefaultShipParts(shipType)
		};
		const { updates, result } = mutate(currentShip);
		const updatedShip = await tx.userShip.update({
			where: { user_id: userID },
			data: {
				upgrades_bank: {
					...current,
					ships: {
						...currentShips,
						[shipType]: {
							...currentShip,
							...updates
						}
					}
				}
			}
		});
		return { ship: updatedShip, result };
	});
}

export async function updateConfiguredShip(
	userID: string,
	shipType: SailingShipType,
	updates: Partial<SailingConfiguredShip>
) {
	const { ship } = await mutateConfiguredShip(userID, shipType, () => ({ updates, result: undefined }));
	return ship;
}

export async function addShipSalvage(
	userID: string,
	shipType: SailingShipType,
	shipwreck: SalvagingShipwreckId,
	quantity: number
) {
	const { ship } = await mutateConfiguredShip(userID, shipType, currentShip => ({
		updates: { salvage: addStoredSalvage(currentShip.salvage ?? {}, shipwreck, quantity) },
		result: undefined
	}));
	return ship;
}

export async function consumeStoredSalvage(
	userID: string,
	shipType: SailingShipType,
	salvageType?: SalvagingShipwreckId,
	quantityInput?: number
) {
	const { result } = await mutateConfiguredShip(userID, shipType, currentShip => {
		const stored = currentShip.salvage ?? {};
		const salvageToSort = SalvagingShipwrecks.filter(shipwreck => !salvageType || shipwreck.id === salvageType)
			.map(
				shipwreck =>
					[
						shipwreck.id,
						Math.min(quantityInput ?? stored[shipwreck.id] ?? 0, stored[shipwreck.id] ?? 0)
					] as const
			)
			.filter(([, quantity]) => quantity > 0);
		let nextStored = stored;
		for (const [shipwreck, quantity] of salvageToSort) {
			nextStored = removeStoredSalvage(nextStored, shipwreck, quantity);
		}
		return { updates: { salvage: nextStored }, result: salvageToSort };
	});
	return result;
}

export function snapshotShip(ship: UserShip): SailingShipSnapshot {
	const shipType = getActiveShipType(ship);
	return {
		shipType,
		facilities: getInstalledFacilities(ship, shipType),
		parts: getShipParts(ship, shipType)
	};
}

export async function getOrCreateUserShip(userID: string): Promise<UserShip> {
	return getOrCreateUserShipWithClient(prisma, userID);
}
