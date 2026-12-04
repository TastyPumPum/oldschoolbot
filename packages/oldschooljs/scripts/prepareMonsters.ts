import { writeFileSync } from 'node:fs';
import { omitBy } from 'remeda';
// @ts-expect-error
import wtf from 'wtf_wikipedia';

import type { MonsterAttackType, MonsterAttribute, MonsterData, MonsterSlayerMaster } from '@/meta/monsterData.js';
import { Monsters } from '@/simulation/monsters/index.js';

import existingMonsterData from '../src/assets/monsters_data.json' with { type: 'json' };

const monsterMap: { [key: string]: MonsterData } = {};

interface Monster {
	id: number;
	name: string;
	incomplete: boolean;
	members: boolean;
	release_date: string | null;
	combat_level: number;
	size: number;
	hitpoints: number;
	max_hit: number;
	attack_type: MonsterAttackType[];
	attack_speed: number | null;
	aggressive: boolean;
	poisonous: boolean;
	immune_poison: boolean;
	immune_venom: boolean;
	attributes: MonsterAttribute[] | null;
	category: string[];
	slayer_monster: boolean;
	slayer_level: number;
	slayer_xp: number;
	slayer_masters: MonsterSlayerMaster[];
	duplicate: boolean;
	examine: string;
	wiki_name: string;
	wiki_url: string;
	attack_level: number;
	strength_level: number;
	defence_level: number;
	magic_level: number;
	ranged_level: number;
	attack_stab: number;
	attack_slash: number;
	attack_crush: number;
	attack_magic: number;
	attack_ranged: number;
	defence_stab: number;
	defence_slash: number;
	defence_crush: number;
	defence_magic: number;
	defence_ranged: number;
	attack_accuracy: number;
	melee_strength: number;
	ranged_strength: number;
	magic_damage: number;
}

const transformData = (data: any): MonsterData => {
	let {
		members,
		combat,
		hitpoints,
		'attack style': attackStyle,
		aggressive,
		poisonous,
		immunepoison,
		immunevenom,
		cat,
		slaylvl,
		slayxp,
		assignedby,
		att,
		str,
		def,
		mage,
		range,
		amagic,
		arange,
		dstab,
		dslash,
		dcrush,
		dmagic,
		drange,
		attributes
	} = data;
	attributes = (Array.isArray(attributes) ? attributes : [attributes ?? ''])
		.flatMap((attribute: string) => attribute.split(','))
		.map((attribute: string) => attribute.trim().toLowerCase())
		.filter(Boolean);

	const attackSpeed = data['attack speed'] ?? data['attack speed1'] ?? data['attack speed2'] ?? null;

	let combatLevel = combat ? Number(combat) : 0;
	if (!combatLevel) combatLevel = 0;

	return {
		members: members?.toLowerCase() === 'yes',
		combatLevel,
		hitpoints: Number(hitpoints),
		maxHit: Number.parseInt(data['max hit'], 10) || undefined,
		attackType: attackStyle?.toLowerCase().split(', '),
		attackSpeed: attackSpeed === 'No' ? null : Number(attackSpeed),
		aggressive: aggressive?.toLowerCase() === 'yes',
		poisonous: poisonous?.toLowerCase().includes('yes'),
		immuneToPoison: immunepoison?.toLowerCase() === 'yes' || Number(data.poisonresistance) >= 100,
		immuneToVenom: immunevenom?.toLowerCase() === 'yes' || Number(data.venomresistance) >= 100,
		attributes: attributes,
		category: cat?.toLowerCase().split(', '),
		attackLevel: Number(att ?? 0),
		strengthLevel: Number(str ?? 0),
		defenceLevel: Number(def ?? 0),
		magicLevel: Number(mage ?? 0),
		rangedLevel: Number(range ?? 0),
		attackStab: 0,
		attackSlash: 0,
		attackCrush: 0,
		attackMagic: Number(amagic ?? 0),
		attackRanged: Number(arange ?? 0),
		defenceStab: Number(dstab ?? 0),
		defenceSlash: Number(dslash ?? 0),
		defenceCrush: Number(dcrush ?? 0),
		defenceMagic: Number(dmagic ?? 0),
		defenceRanged: Number(drange ?? data.dstandard ?? 0),
		attackAccuracy: 0,
		meleeStrength: 0,
		rangedStrength: 0,
		magicDamage: 0,
		isSlayerMonster: Boolean(slaylvl || assignedby),
		slayerLevelRequired: Number(slaylvl) || (assignedby ? 1 : 0),
		slayerXP: Number(slayxp) || 0,
		assignableSlayerMasters: assignedby?.split(',').map((master: string) => master.trim().toLowerCase())
	};
};

export default async function prepareMonsters(): Promise<void> {
	const allMonsters: { [key: string]: Monster } = await (async () => {
		try {
			const response = await fetch(
				'https://raw.githubusercontent.com/0xNeffarion/osrsreboxed-db/d760e5eada60cec1a4e62d4e6f8c62462fb86b0c/docs/monsters-complete.json'
			);
			if (!response.ok) {
				throw new Error(`Failed to fetch data: ${response.statusText}`);
			}
			return (await response.json()) as { [key: string]: Monster };
		} catch (error) {
			console.error('Error fetching monsters data:', error);
			throw error;
		}
	})();
	const monIDs = new Set(Monsters.map(mon => mon.id));

	for (const mon of Object.values(allMonsters).filter(mon => monIDs.has(mon.id))) {
		// @ts-expect-error ignore
		mon.drops = undefined;

		const newMonster: MonsterData = {
			members: mon.members,
			combatLevel: mon.combat_level,
			hitpoints: mon.hitpoints,
			maxHit: mon.max_hit,
			attackType: mon.attack_type,
			attackSpeed: mon.attack_speed,
			aggressive: mon.aggressive,
			poisonous: mon.poisonous,
			immuneToPoison: mon.immune_poison,
			immuneToVenom: mon.immune_venom,
			attributes: mon.attributes ?? [],
			category: mon.category,

			attackLevel: mon.attack_level,
			strengthLevel: mon.strength_level,
			defenceLevel: mon.defence_level,
			magicLevel: mon.magic_level,
			rangedLevel: mon.ranged_level,

			attackStab: mon.attack_stab ?? 0,
			attackSlash: mon.attack_slash ?? 0,
			attackCrush: mon.attack_crush ?? 0,
			attackMagic: mon.attack_magic ?? 0,
			attackRanged: mon.attack_ranged ?? 0,
			defenceStab: mon.defence_stab ?? 0,
			defenceSlash: mon.defence_slash ?? 0,
			defenceCrush: mon.defence_crush ?? 0,
			defenceMagic: mon.defence_magic ?? 0,
			defenceRanged: mon.defence_ranged ?? 0,
			attackAccuracy: mon.attack_accuracy ?? 0,
			meleeStrength: mon.melee_strength ?? 0,
			rangedStrength: mon.ranged_strength ?? 0,
			magicDamage: mon.magic_damage ?? 0,

			isSlayerMonster: mon.slayer_monster,
			slayerLevelRequired: mon.slayer_level ?? 0,
			slayerXP: mon.slayer_xp ?? 0,
			assignableSlayerMasters: mon.slayer_masters ?? []
		};
		monsterMap[mon.id] = newMonster;
		if (mon.name.toLowerCase() !== Monsters.get(mon.id)?.name.toLowerCase()) {
			console.warn(`Warning: Name of ${mon.name} does not match ${Monsters.get(mon.id)?.name}`);
		}
	}

	monsterMap[12_192] = { ...monsterMap[12_191] };
	monsterMap[12_215] = { ...monsterMap[12_214] };
	monsterMap[12_205] = { ...monsterMap[12_204] };
	monsterMap[12_224] = { ...monsterMap[12_223] };

	for (const mon of Monsters.values) {
		if (monsterMap[mon.id]) continue;
		if (!('table' in mon) || !mon.table) {
			if (mon.data) monsterMap[mon.id] = mon.data;
			continue;
		}
		console.log(`Preparing ${mon.name} manually`);
		const query = `bucket('infobox_monster').select('page_name').where('id','${mon.id}').run()`;
		const response = await fetch(
			`https://oldschool.runescape.wiki/api.php?action=bucket&query=${encodeURIComponent(query)}&format=json`
		);
		if (!response.ok) throw new Error(`Failed to look up ${mon.name}: ${response.statusText}`);
		const lookup = (await response.json()) as { bucket?: { page_name: string }[]; error?: string };
		if (lookup.error) throw new Error(`Failed to look up ${mon.name}: ${lookup.error}`);
		const pageName = lookup.bucket?.[0]?.page_name;
		if (!pageName && mon.data) {
			console.warn(`No Wiki page for ${mon.name} (${mon.id}), preserving existing metadata.`);
			monsterMap[mon.id] = mon.data;
			continue;
		}
		const doc = await wtf.fetch(pageName ?? mon.name, { domain: 'oldschool.runescape.wiki' });
		const json = (Array.isArray(doc) ? doc[0] : doc)?.json() as { sections: any[] };
		if (!json) {
			throw new Error(`Failed to fetch ${mon.name}. Monster data has not been written.`);
		}
		const sections = json.sections
			.map(s => s.infoboxes)
			.flat(100)
			.filter(s => s && (s.name || s.name1) && (s.examine || s.examine1))
			.map(s =>
				omitBy(s, (_value, key) =>
					['version', 'image', 'release', 'examine', 'update'].some(str => key.startsWith(str))
				)
			);
		for (let i = 0; i < sections.length; i++) {
			const section = sections[i];
			const allIDs: string[] = [];
			let variant: string | undefined;
			for (const [key, val] of Object.entries(section) as any[]) {
				const value = val.number ?? val.text ?? val;
				section[key] = value;
				if (/^id\d*$/.test(key)) {
					const ids = String(value)
						.split(',')
						.map(id => id.trim());
					allIDs.push(...ids);
					if (ids.includes(mon.id.toString())) variant = key.slice(2);
				}
			}
			if (variant) {
				for (const [key, value] of Object.entries(section)) {
					const match = key.match(/^(.*\D)(\d+)$/);
					if (match?.[2] === variant) section[match[1]] = value;
				}
			}
			section.name ??= section.name1;
			section.allIDs = allIDs.map(Number);
		}
		const infobox =
			sections.find(s => s.allIDs.includes(mon.id)) ??
			sections.find(s => s.name?.toLowerCase() === mon.name.toLowerCase()) ??
			sections[0];
		if (!infobox) {
			throw new Error(`Missing monster infobox for ${mon.name}. Monster data has not been written.`);
		}
		const parsed = transformData(infobox);
		if (!Number.isFinite(parsed.hitpoints) || !parsed.hitpoints || !Number.isFinite(parsed.combatLevel)) {
			throw new Error(`Invalid monster stats for ${mon.name}. Monster data has not been written.`);
		}
		monsterMap[mon.id] = parsed;
	}

	const lintedJSON = JSON.stringify(
		{ ...existingMonsterData, ...monsterMap },
		(_key, value) => {
			if (Array.isArray(value)) {
				return JSON.stringify(value).replace(/,/g, ', ');
			}
			return value;
		},
		'\t'
	)
		.replace(/"\[/g, '[')
		.replace(/\]"/g, ']')
		.replace(/\\"/g, '"');

	writeFileSync('./src/assets/monsters_data.json', `${lintedJSON}\n`);

	console.log('Prepared Monsters. Check any new monsters quickly to see that the data looks okay.');
}
