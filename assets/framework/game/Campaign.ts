import { DB_level, DB_zombie } from "./DB";

export type EnemySpawn = {
  delay: number;
  skin: number;
  type: 0 | 1 | 2; // 普通、小头目、首领
  hp: number;
  speed: number;
  money: number;
  finalBoss: boolean; // 只在关底统一结算，其余首领当场掉钱
};

const formations = {
  // 前四波；第五波单独配置首领数量
  patrol: ["line", "line", "guard", "line"],
  tide:   ["line", "rush", "line", "rush"],
  convoy: ["guard", "line", "elite", "guard"],
  raid:   ["rush", "guard", "rush", "elite"],
  elite:  ["elite", "elite", "elite", "elite"],
  kings:  ["boss", "boss", "boss", "boss"],
  final:  ["rush", "guard", "elite", "boss"],
} as const;

// 关底总血量、全关期望金币（均以百万计）、编队、关底首领数。
// 金币按每两关合成一级估算：速购低三级，补齐同级需 8 株，单价每次上涨 17.5%。
// 27 关起留出重复购买、铺场及调整站位的空间，不随玩家当前战力动态抬高血量。
const stages: Record<number, [number, number, keyof typeof formations, number]> = {
  11: [0.90,  16, "patrol", 1],
  12: [1.25,  24, "tide",   1],
  13: [1.75,  45, "convoy", 1],
  14: [2.45,  65, "raid",   1],
  15: [3.85,    125, "elite",  2],
  16: [5.50,    180, "tide",   2],
  17: [8.00,    320, "convoy", 2],
  18: [11.5,    480, "raid",   2],
  19: [17,      900, "elite",  2],
  20: [24,     1300, "kings",  2],
  21: [34,     2300, "tide",   2],
  22: [49,     3400, "convoy", 2],
  23: [71,     6200, "raid",   2],
  24: [103,    9000, "elite",  2],
  25: [155,   16500, "kings",  3],
  26: [215,   24500, "tide",   3],
  27: [285,   40000, "convoy", 3],
  28: [365,   60000, "raid",   3],
  29: [465,   90000, "elite",  3],
  30: [595,  130000, "final",  3],
};

export function waveCount(level: number): number {
  return DB_level[`${level}_1`]?.[2] ?? 5;
}

export function buildWave(level: number, wave: number): EnemySpawn[] {
  const original = DB_level[`${level}_${wave}`];
  if (original) {
    const [, , , first, count, second, extra] = original;
    return Array.from({ length: count + extra }, (_, i) => {
      const id = i < count ? first : second;
      const [, hp, speed, money] = DB_zombie[id];
      return {
        delay: i * 2.2, skin: id % 100, type: id > 100 ? 2 : i < count ? 0 : 1,
        hp, speed, money, finalBoss: id > 100,
      };
    });
  }

  const [bossHP, coins, pattern, bosses] = stages[level];
  const finalBoss = wave === 5;
  const formation = finalBoss ? "boss" : formations[pattern][wave - 1];
  const tier = Math.floor((level - 11) / 5);
  const speed = 1.32 + tier * 0.08;
  const units: EnemySpawn[] = [];
  // 先按相对耐久排队，再按本波总量分血和金币。加密怪潮不重复放大总血量。
  function add(type: EnemySpawn["type"], delay: number, weight: number, rate: number) {
    const skin = (level + wave + units.length * (type === 2 ? 3 : 1)) % 11 + 1;
    units.push({ delay, skin, type, hp: weight, speed: rate, money: 0, finalBoss });
  }
  if (formation === "boss") {
    const count = finalBoss ? bosses : Math.min(bosses, 1 + Math.floor(wave / 2));
    for (let i = 0; i < count; i++) {
      add(2, i * 5, i === count - 1 ? 1.3 : 1, 0.91 + tier * 0.06);
    }
  } else if (formation === "elite") {
    for (let i = 0; i < 4 + wave + tier; i++) {
      add(1, i * 2.2, i % 3 === 0 ? 1.5 : 1, speed * 0.9);
    }
  } else if (formation === "rush") {
    // 每组四只冲刺怪，组间留出换目标的时间。
    for (let i = 0; i < 4 + wave + tier; i++) {
      for (let j = 0; j < 4; j++) add(0, i * 2.6 + j * 0.46, 1, speed * 1.1);
    }
  } else {
    const guard = formation === "guard";
    const count = 6 + wave * 2 + tier * 2;
    for (let i = 0; i < count; i++) {
      const elite = guard ? i % 4 === 0 : i >= count - 2;
      add(elite ? 1 : 0, i * (1.55 - 0.15 * tier), elite ? 2.2 : 1, speed);
    }
  }

  const totalWeight = units.reduce((sum, e) => sum + e.hp, 0);
  const pressure = [0.30, 0.45, 0.62, 0.78, 1][wave - 1];
  const payout = [0.12, 0.15, 0.18, 0.21, 0.34][wave - 1];
  for (const unit of units) {
    const share = unit.hp / totalWeight;
    unit.hp = Math.round(bossHP * 1e6 * pressure * share);
    unit.money = Math.round(coins * 1e6 * payout * share);
  }
  return units;
}
