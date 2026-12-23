/**
 * 匹克球對戰輪替排程演算法模組（與團主端一致）
 *
 * 1. DUPR 模式 (generateDuprRounds)：全員循環搭檔制（Whist / Switch-Partner Round Robin）
 *    - 4–9 人採用數學驗證過的精準模板，確保 0 漏配、0 重複搭檔（4/5/8/9 人全程滿場；6/7 人末輪保留最後 1 組搭檔，對手側留空位待現場補位）、
 *      全員場次完全均等、任意中斷點場次差 ≤ 1、連休輪數最小化。
 *    - 10 人以上採用未搭檔優先 + 不鎖死小圈圈的通用排程；末輪若僅餘 2 人未滿目標場次，同樣將對手側留空位待補。
 *
 * 2. 球敘模式 (generateCasualRounds)：公平輪替暢打制
 *    - 嚴格維持場次均等，並以期望連休門檻避免 4 的倍數（8/12/16 人）鎖死成固定 4 人小圈圈。
 *    - 持續懲罰重複搭檔與連續同搭檔，並兼顧對手交手均勻度。
 */

const gcd = (a, b) => (b === 0 ? a : gcd(b, a % b));

export function getDuprRoundsCount(N) {
  if (N < 4) return 0;
  const exactMap = { 4: 3, 5: 5, 6: 8, 7: 11, 8: 14, 9: 18 };
  if (exactMap[N]) return exactMap[N];
  return Math.max(15, Math.ceil((N * 6) / 4));
}

export function getCasualRoundsCountByMinutes(N, totalMinutes, matchMinutes, bufferMinutes) {
  if (N < 4) return 0;
  const T = Math.max(10, Number(totalMinutes) || 120);
  const M = Math.max(5, Number(matchMinutes) || 15);
  const B = Math.max(0, Number(bufferMinutes) || 0);
  const availableMin = Math.max(M, T - B);
  const maxPossibleRounds = Math.max(1, Math.floor(availableMin / M));
  const cycle = N / gcd(N, 4);
  if (cycle <= maxPossibleRounds) {
    return Math.max(cycle, Math.floor(maxPossibleRounds / cycle) * cycle);
  }
  return cycle;
}

const EXACT_DUPR_TEMPLATES = {
  4: [
    [[0, 1], [2, 3]],
    [[0, 2], [1, 3]],
    [[0, 3], [1, 2]],
  ],
  5: [
    [[0, 1], [2, 4]],
    [[1, 2], [3, 0]],
    [[2, 3], [4, 1]],
    [[3, 4], [0, 2]],
    [[4, 0], [1, 3]],
  ],
  6: [
    [[3, 4], [1, 2]],
    [[0, 2], [3, 5]],
    [[0, 4], [1, 5]],
    [[4, 5], [2, 3]],
    [[0, 1], [2, 4]],
    [[0, 5], [1, 3]],
    [[1, 4], [2, 5]],
    [[0, 3], []],
  ],
  7: [
    [[2, 6], [3, 4]],
    [[0, 1], [4, 5]],
    [[0, 6], [2, 3]],
    [[1, 4], [2, 5]],
    [[0, 3], [1, 6]],
    [[0, 5], [2, 4]],
    [[1, 5], [3, 6]],
    [[0, 4], [1, 2]],
    [[3, 5], [4, 6]],
    [[0, 2], [1, 3]],
    [[5, 6], []],
  ],
  8: [
    [[7, 0], [1, 5]],
    [[2, 3], [4, 6]],
    [[0, 1], [2, 4]],
    [[7, 5], [6, 3]],
    [[7, 4], [5, 2]],
    [[6, 0], [1, 3]],
    [[4, 5], [6, 1]],
    [[7, 2], [3, 0]],
    [[7, 3], [4, 1]],
    [[5, 6], [0, 2]],
    [[7, 1], [2, 6]],
    [[3, 4], [5, 0]],
    [[1, 2], [3, 5]],
    [[7, 6], [0, 4]],
  ],
  9: [
    [[1, 2], [3, 6]],
    [[4, 8], [5, 7]],
    [[8, 0], [6, 2]],
    [[5, 3], [7, 1]],
    [[2, 0], [4, 7]],
    [[5, 6], [3, 8]],
    [[0, 4], [1, 3]],
    [[7, 2], [8, 1]],
    [[4, 5], [6, 0]],
    [[3, 4], [8, 2]],
    [[6, 1], [7, 0]],
    [[1, 5], [2, 4]],
    [[7, 8], [0, 3]],
    [[6, 7], [2, 5]],
    [[8, 6], [1, 4]],
    [[2, 3], [0, 5]],
    [[3, 7], [4, 6]],
    [[0, 1], [5, 8]],
  ],
};

function playerKey(p) {
  return String(p.id);
}

function pairKey(p1, p2) {
  const k1 = playerKey(p1);
  const k2 = playerKey(p2);
  return k1 < k2 ? `${k1}:${k2}` : `${k2}:${k1}`;
}

function getCombinations(arr, k) {
  const results = [];
  const helper = (start, combo) => {
    if (combo.length === k) {
      results.push(combo);
      return;
    }
    for (let i = start; i < arr.length; i++) {
      helper(i + 1, [...combo, arr[i]]);
    }
  };
  helper(0, []);
  return results;
}

function shuffledCopy(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function generateDuprRounds(players, numRounds) {
  const N = players.length;
  const targetRounds = numRounds || getDuprRoundsCount(N);
  if (N < 4) return [];

  const template = EXACT_DUPR_TEMPLATES[N];
  if (template && targetRounds === template.length) {
    const perm = shuffledCopy(players);
    return template.map(([teamAIdx, teamBIdx]) => {
      const playingIdx = new Set([...teamAIdx, ...teamBIdx]);
      return {
        teamA: teamAIdx.map((i) => perm[i]),
        teamB: teamBIdx.map((i) => perm[i]),
        rest: perm.filter((_, idx) => !playingIdx.has(idx)),
      };
    });
  }

  return generateDynamicRounds(players, targetRounds, 'dupr');
}

export function generateCasualRounds(players, numRounds) {
  if (players.length < 4) return [];
  return generateDynamicRounds(players, numRounds, 'casual');
}

function generateDynamicRounds(players, numRounds, mode) {
  const N = players.length;
  const isDupr = mode === 'dupr';
  const rounds = [];

  const totalPlayed = {};
  const consecutiveRest = {};
  const partnerCounts = {};
  const opponentCounts = {};
  const foursomeCounts = {};
  let prevRoundPartnerKeys = new Set();

  const basePlayers = shuffledCopy(players);
  basePlayers.forEach((p) => {
    const k = playerKey(p);
    totalPlayed[k] = 0;
    consecutiveRest[k] = 0;
  });

  const expectedRest = Math.max(1, Math.ceil((N - 4) / 4));

  for (let r = 0; r < numRounds; r++) {
    if (isDupr && r === numRounds - 1) {
      const minPlayed = Math.min(...basePlayers.map((p) => totalPlayed[playerKey(p)] || 0));
      const underPlayed = basePlayers.filter((p) => (totalPlayed[playerKey(p)] || 0) === minPlayed);
      if (underPlayed.length === 2) {
        const teamA = [underPlayed[0], underPlayed[1]];
        const teamB = [];
        const selectedKeys = new Set(teamA.map(playerKey));
        const rest = players.filter((p) => !selectedKeys.has(playerKey(p)));

        teamA.forEach((p) => {
          const k = playerKey(p);
          totalPlayed[k] = (totalPlayed[k] || 0) + 1;
          consecutiveRest[k] = 0;
        });
        rest.forEach((p) => {
          const k = playerKey(p);
          consecutiveRest[k] = (consecutiveRest[k] || 0) + 1;
        });

        const pkA = pairKey(teamA[0], teamA[1]);
        partnerCounts[pkA] = (partnerCounts[pkA] || 0) + 1;
        prevRoundPartnerKeys = new Set([pkA]);

        rounds.push({ teamA, teamB, rest });
        continue;
      }
    }

    const sortedCandidates = [...basePlayers].sort((a, b) => {
      const kA = playerKey(a);
      const kB = playerKey(b);
      const playedDiff = (totalPlayed[kA] || 0) - (totalPlayed[kB] || 0);
      if (playedDiff !== 0) return playedDiff;
      return (consecutiveRest[kB] || 0) - (consecutiveRest[kA] || 0);
    });

    const candidatePool = sortedCandidates.length > 10 ? sortedCandidates.slice(0, 10) : sortedCandidates;
    const combos = getCombinations(candidatePool, 4);

    let bestCombo = null;
    let bestScore = -Infinity;
    let bestTeams = null;

    combos.forEach((combo) => {
      const pairings = [
        { teamA: [combo[0], combo[1]], teamB: [combo[2], combo[3]] },
        { teamA: [combo[0], combo[2]], teamB: [combo[1], combo[3]] },
        { teamA: [combo[0], combo[3]], teamB: [combo[1], combo[2]] },
      ];

      pairings.forEach(({ teamA, teamB }) => {
        let score = 0;

        combo.forEach((p) => {
          const k = playerKey(p);
          const played = totalPlayed[k] || 0;
          const rest = consecutiveRest[k] || 0;
          score -= played * 1000000;
          if (rest > expectedRest) {
            score += expectedRest * 10000 + (rest - expectedRest) * 280000;
          } else {
            score += rest * 10000;
          }
        });

        const sortedComboIds = combo.map(playerKey).sort().join(',');
        score -= (foursomeCounts[sortedComboIds] || 0) * 70000;

        const pkA = pairKey(teamA[0], teamA[1]);
        const pkB = pairKey(teamB[0], teamB[1]);
        const pCountA = partnerCounts[pkA] || 0;
        const pCountB = partnerCounts[pkB] || 0;

        if (isDupr) {
          if (pCountA === 0) score += 60000;
          if (pCountB === 0) score += 60000;
          score -= (pCountA * pCountA + pCountB * pCountB) * 90000;
        } else {
          score -= (pCountA * pCountA + pCountB * pCountB) * 40000;
        }

        if (prevRoundPartnerKeys.has(pkA)) score -= 90000;
        if (prevRoundPartnerKeys.has(pkB)) score -= 90000;

        const oppPairs = [
          [teamA[0], teamB[0]],
          [teamA[0], teamB[1]],
          [teamA[1], teamB[0]],
          [teamA[1], teamB[1]],
        ];
        let oppRepeatSum = 0;
        oppPairs.forEach(([pX, pY]) => {
          const c = opponentCounts[pairKey(pX, pY)] || 0;
          oppRepeatSum += c * c;
        });
        score -= oppRepeatSum * 4000;

        score += Math.random() * 10;

        if (score > bestScore) {
          bestScore = score;
          bestCombo = combo;
          bestTeams = { teamA, teamB };
        }
      });
    });

    const selectedCombo = bestCombo || basePlayers.slice(0, 4);
    const { teamA, teamB } = bestTeams || {
      teamA: [selectedCombo[0], selectedCombo[3]],
      teamB: [selectedCombo[1], selectedCombo[2]],
    };

    const selectedKeys = new Set(selectedCombo.map(playerKey));
    const rest = players.filter((p) => !selectedKeys.has(playerKey(p)));

    selectedCombo.forEach((p) => {
      const k = playerKey(p);
      totalPlayed[k] = (totalPlayed[k] || 0) + 1;
      consecutiveRest[k] = 0;
    });
    rest.forEach((p) => {
      const k = playerKey(p);
      consecutiveRest[k] = (consecutiveRest[k] || 0) + 1;
    });

    const pkA = pairKey(teamA[0], teamA[1]);
    const pkB = pairKey(teamB[0], teamB[1]);
    partnerCounts[pkA] = (partnerCounts[pkA] || 0) + 1;
    partnerCounts[pkB] = (partnerCounts[pkB] || 0) + 1;
    prevRoundPartnerKeys = new Set([pkA, pkB]);

    [teamA[0], teamA[1]].forEach((pX) => {
      [teamB[0], teamB[1]].forEach((pY) => {
        const ok = pairKey(pX, pY);
        opponentCounts[ok] = (opponentCounts[ok] || 0) + 1;
      });
    });

    const sortedComboIds = selectedCombo.map(playerKey).sort().join(',');
    foursomeCounts[sortedComboIds] = (foursomeCounts[sortedComboIds] || 0) + 1;

    rounds.push({ teamA, teamB, rest });
  }

  return rounds;
}

export function getValidGamesStep(N) {
  const n = Math.max(4, Math.floor(Number(N) || 4));
  return 4 / gcd(n, 4);
}

export function getNearestValidGames(N, desiredG) {
  const n = Math.max(4, Math.floor(Number(N) || 4));
  const g = Math.max(1, Math.floor(Number(desiredG) || 1));
  const step = getValidGamesStep(n);
  if ((n * g) % 4 === 0) {
    return { isValid: true, step, lower: g, upper: g, nearest: g };
  }
  const lower = Math.max(step, Math.floor(g / step) * step);
  const upper = Math.ceil(g / step) * step;
  const nearest = (g - lower) <= (upper - g) && lower >= step ? lower : upper;
  return { isValid: false, step, lower, upper, nearest };
}

export function getMultiRoundsCountByMinutes(N, courtsCount, totalMinutes, matchMinutes, bufferMinutes) {
  if (N < 4) return 0;
  const effectiveCourts = Math.max(1, Math.min(Math.floor(Number(courtsCount) || 1), Math.floor(N / 4)));
  const slotsPerRound = effectiveCourts * 4;
  const T = Math.max(10, Number(totalMinutes) || 120);
  const M = Math.max(5, Number(matchMinutes) || 15);
  const B = Math.max(0, Number(bufferMinutes) || 0);
  const availableMin = Math.max(M, T - B);
  const maxPossibleRounds = Math.max(1, Math.floor(availableMin / M));
  const cycle = N / gcd(N, slotsPerRound);
  if (cycle <= maxPossibleRounds) {
    return Math.max(cycle, Math.floor(maxPossibleRounds / cycle) * cycle);
  }
  return cycle;
}

export function generateMultiCourtRounds(players, numRounds, courtsCount = 2, totalMatchesOverride = null) {
  const N = players.length;
  if (N < 4) return [];
  const effectiveCourts = Math.max(1, Math.min(Math.floor(Number(courtsCount) || 1), Math.floor(N / 4)));
  const totalTargetMatches =
    totalMatchesOverride !== null && totalMatchesOverride > 0
      ? Math.floor(totalMatchesOverride)
      : numRounds * effectiveCourts;
  const resolvedNumRounds = Math.max(1, Math.ceil(totalTargetMatches / effectiveCourts));

  const totalPlayed = {};
  const consecutiveRest = {};
  const consecutivePlay = {};
  const lastCourt = {}; // null = 上一輪休息；0..effectiveCourts-1 = 上一輪所在場地索引
  const partnerCounts = {};
  const opponentCounts = {};
  const foursomeCounts = {};
  let prevRoundPartnerKeys = new Set();

  const basePlayers = shuffledCopy(players);
  basePlayers.forEach((p) => {
    const k = playerKey(p);
    totalPlayed[k] = 0;
    consecutiveRest[k] = 0;
    consecutivePlay[k] = 0;
    lastCourt[k] = null;
  });

  const scorePartition = (chosen, roundIdx, matchesThisRound) => {
    let cost = 0;
    const matches = [];
    for (let c = 0; c < matchesThisRound; c++) {
      const a1 = chosen[c * 4];
      const a2 = chosen[c * 4 + 1];
      const b1 = chosen[c * 4 + 2];
      const b2 = chosen[c * 4 + 3];
      const pkA = pairKey(a1, a2);
      const pkB = pairKey(b1, b2);
      const pCountA = partnerCounts[pkA] || 0;
      const pCountB = partnerCounts[pkB] || 0;

      // 隊友盡可能不重複（二次方重罰 + 連續同隊友重罰）
      cost += (pCountA * pCountA + pCountB * pCountB) * 100000;
      if (prevRoundPartnerKeys.has(pkA)) cost += 200000;
      if (prevRoundPartnerKeys.has(pkB)) cost += 200000;

      // 避免相同 4 人重複同場
      const fKey = [a1, a2, b1, b2].map(playerKey).sort().join(',');
      cost += (foursomeCounts[fKey] || 0) * 40000;

      // 分散對手交手次數（強化對手去重）
      const oppPairs = [
        [a1, b1],
        [a1, b2],
        [a2, b1],
        [a2, b2],
      ];
      oppPairs.forEach(([x, y]) => {
        const oc = opponentCounts[pairKey(x, y)] || 0;
        cost += oc * oc * 15000;
      });

      // 不得不連打的球員優先留在原場地續打，避免跨場卡場等待
      if (roundIdx > 0 && effectiveCourts > 1) {
        [a1, a2, b1, b2].forEach((p) => {
          const prevC = lastCourt[playerKey(p)];
          if (prevC !== null && prevC !== c) {
            cost += 500000;
          }
        });
      }

      matches.push({ teamA: [a1, a2], teamB: [b1, b2] });
    }
    return { cost, matches };
  };

  const rounds = [];
  let matchesScheduled = 0;
  for (let r = 0; r < resolvedNumRounds; r++) {
    const remainingMatches = totalTargetMatches - matchesScheduled;
    if (remainingMatches <= 0) break;
    const matchesThisRound = Math.min(effectiveCourts, remainingMatches);
    const slotsThisRound = matchesThisRound * 4;

    // 依嚴格優先序分組：1. 已上場最少（保證均等） 2. 上一輪未打優先 3. 連休最久優先
    // 若同分組中僅需取部分連打球員，優先各場地均分名額且優先選連打輪數較少者（壓低單人最多連打輪數）
    const tieNoise = {};
    basePlayers.forEach((p) => {
      tieNoise[playerKey(p)] = Math.random();
    });

    const groups = new Map();
    basePlayers.forEach((p) => {
      const k = playerKey(p);
      const playedLast = lastCourt[k] !== null ? 1 : 0;
      const gKey = `${totalPlayed[k]}_${playedLast}_${-consecutiveRest[k]}`;
      if (!groups.has(gKey)) groups.set(gKey, []);
      groups.get(gKey).push(p);
    });

    const sortedGroupKeys = Array.from(groups.keys()).sort((ka, kb) => {
      const [pa, la, ra] = ka.split('_').map(Number);
      const [pb, lb, rb] = kb.split('_').map(Number);
      if (pa !== pb) return pa - pb;
      if (la !== lb) return la - lb;
      return ra - rb;
    });

    const selected = [];
    const courtPickedCount = Array(matchesThisRound).fill(0);
    for (const gKey of sortedGroupKeys) {
      const need = slotsThisRound - selected.length;
      if (need <= 0) break;
      const grp = shuffledCopy(groups.get(gKey));
      if (grp.length <= need) {
        grp.forEach((p) => {
          selected.push(p);
          const prevC = lastCourt[playerKey(p)];
          if (prevC !== null && prevC < matchesThisRound) courtPickedCount[prevC]++;
        });
      } else {
        const pool = [...grp];
        while (selected.length < slotsThisRound && pool.length > 0) {
          pool.sort((a, b) => {
            const kA = playerKey(a);
            const kB = playerKey(b);
            const prevA = lastCourt[kA];
            const prevB = lastCourt[kB];
            const cA = prevA !== null && prevA < matchesThisRound ? courtPickedCount[prevA] : -1;
            const cB = prevB !== null && prevB < matchesThisRound ? courtPickedCount[prevB] : -1;
            if (cA !== cB) return cA - cB;
            const cpDiff = (consecutivePlay[kA] || 0) - (consecutivePlay[kB] || 0);
            if (cpDiff !== 0) return cpDiff;
            return tieNoise[kA] - tieNoise[kB];
          });
          const pick = pool.shift();
          selected.push(pick);
          const prevC = lastCourt[playerKey(pick)];
          if (prevC !== null && prevC < matchesThisRound) courtPickedCount[prevC]++;
        }
      }
    }

    // 將連打球員預先固定回上一輪所屬場地（不超過 4 人/場），再將休息歸隊者隨機分配與配隊尋優
    const byCourt = Array.from({ length: matchesThisRound }, () => []);
    const freePlayers = [];
    selected.forEach((p) => {
      const prevC = lastCourt[playerKey(p)];
      if (r > 0 && prevC !== null && prevC < matchesThisRound && byCourt[prevC].length < 4) {
        byCourt[prevC].push(p);
      } else {
        freePlayers.push(p);
      }
    });

    const trials = Math.min(200, Math.max(80, matchesThisRound * 55));
    let bestResult = null;
    for (let t = 0; t < trials; t++) {
      const freeShuf = shuffledCopy(freePlayers);
      let fIdx = 0;
      const chosen = [];
      for (let c = 0; c < matchesThisRound; c++) {
        const courtFour = [...byCourt[c]];
        while (courtFour.length < 4) {
          courtFour.push(freeShuf[fIdx++]);
        }
        chosen.push(...shuffledCopy(courtFour));
      }
      const res = scorePartition(chosen, r, matchesThisRound);
      if (!bestResult || res.cost < bestResult.cost) {
        bestResult = res;
        if (res.cost === 0) break;
      }
    }

    const selectedKeys = new Set(selected.map(playerKey));
    const rest = players.filter((p) => !selectedKeys.has(playerKey(p)));

    basePlayers.forEach((p) => {
      const k = playerKey(p);
      if (!selectedKeys.has(k)) {
        consecutiveRest[k] = (consecutiveRest[k] || 0) + 1;
        consecutivePlay[k] = 0;
        lastCourt[k] = null;
      }
    });

    const nextPartnerKeys = new Set();
    bestResult.matches.forEach(({ teamA, teamB }, cIdx) => {
      [teamA[0], teamA[1], teamB[0], teamB[1]].forEach((p) => {
        const k = playerKey(p);
        totalPlayed[k] = (totalPlayed[k] || 0) + 1;
        consecutiveRest[k] = 0;
        consecutivePlay[k] = (consecutivePlay[k] || 0) + 1;
        lastCourt[k] = cIdx;
      });

      const pkA = pairKey(teamA[0], teamA[1]);
      const pkB = pairKey(teamB[0], teamB[1]);
      partnerCounts[pkA] = (partnerCounts[pkA] || 0) + 1;
      partnerCounts[pkB] = (partnerCounts[pkB] || 0) + 1;
      nextPartnerKeys.add(pkA);
      nextPartnerKeys.add(pkB);

      [teamA[0], teamA[1]].forEach((pX) => {
        [teamB[0], teamB[1]].forEach((pY) => {
          const ok = pairKey(pX, pY);
          opponentCounts[ok] = (opponentCounts[ok] || 0) + 1;
        });
      });

      const fKey = [teamA[0], teamA[1], teamB[0], teamB[1]].map(playerKey).sort().join(',');
      foursomeCounts[fKey] = (foursomeCounts[fKey] || 0) + 1;
    });
    prevRoundPartnerKeys = nextPartnerKeys;
    matchesScheduled += matchesThisRound;

    rounds.push({
      matches: bestResult.matches,
      teamA: bestResult.matches[0]?.teamA || [],
      teamB: bestResult.matches[0]?.teamB || [],
      rest,
    });
  }

  return rounds;
}

export function generateRotationSchedule({
  playersCount,
  courtsCount = 1,
  gamesPerPlayer = null,
  totalMinutes,
  matchMinutes,
  bufferMinutes,
  playerNamesText,
  mode = 'casual',
}) {
  const rawN = Math.max(4, Math.floor(Number(playersCount) || 6));
  const resolvedMode = mode === 'dupr' ? 'dupr' : mode === 'multi' ? 'multi' : 'casual';
  const N = resolvedMode === 'multi' ? rawN : Math.min(12, rawN);
  const requestedCourts = Math.max(1, Math.floor(Number(courtsCount) || 1));
  const effectiveCourts =
    resolvedMode === 'multi' ? Math.max(1, Math.min(requestedCourts, Math.floor(N / 4))) : 1;
  const T = Math.max(10, Number(totalMinutes) || 120);
  const M = Math.max(5, Number(matchMinutes) || 15);
  const B = Math.max(0, Number(bufferMinutes) || 0);

  let requestedGames = null;
  let totalTargetMatches = null;
  let invalidGamesInfo = null;
  if (resolvedMode === 'multi' && gamesPerPlayer !== null && gamesPerPlayer !== undefined && gamesPerPlayer !== '') {
    requestedGames = Math.max(1, Math.floor(Number(gamesPerPlayer) || 1));
    const validity = getNearestValidGames(N, requestedGames);
    if (!validity.isValid) {
      invalidGamesInfo = validity;
    } else {
      totalTargetMatches = (N * requestedGames) / 4;
    }
  }

  const targetRounds =
    resolvedMode === 'dupr'
      ? getDuprRoundsCount(N)
      : resolvedMode === 'multi'
      ? (totalTargetMatches !== null
          ? Math.ceil(totalTargetMatches / effectiveCourts)
          : invalidGamesInfo
          ? 0
          : getMultiRoundsCountByMinutes(N, effectiveCourts, T, M, B))
      : getCasualRoundsCountByMinutes(N, T, M, B);

  const customNames = String(playerNamesText || '')
    .split(/[\n,，、\s]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const players = Array.from({ length: N }, (_, i) => {
    const defaultName = `${i + 1}號`;
    const name = customNames[i] ? customNames[i] : defaultName;
    return { id: i + 1, name };
  });

  const finalRounds =
    invalidGamesInfo
      ? []
      : resolvedMode === 'dupr'
      ? generateDuprRounds(players, targetRounds)
      : resolvedMode === 'multi'
      ? generateMultiCourtRounds(players, targetRounds, effectiveCourts, totalTargetMatches)
      : generateCasualRounds(players, targetRounds);

  const stats = {};
  players.forEach((p) => {
    stats[p.id] = { ...p, playedCount: 0, restCount: 0 };
  });

  let currentMin = B;
  let totalMatchesActual = 0;
  const formattedRounds = finalRounds.map((rnd, idx) => {
    const startM = currentMin;
    const endM = currentMin + M;
    currentMin = endM;

    if (resolvedMode === 'multi') {
      const formattedMatches = (rnd.matches || []).map((match, mIdx) => {
        match.teamA.forEach((p) => {
          stats[p.id].playedCount++;
        });
        match.teamB.forEach((p) => {
          stats[p.id].playedCount++;
        });
        totalMatchesActual++;
        return {
          courtNum: mIdx + 1,
          teamA: match.teamA.map((p) => p.name).join(' + '),
          teamB: match.teamB.map((p) => p.name).join(' + '),
        };
      });
      rnd.rest.forEach((p) => {
        stats[p.id].restCount++;
      });
      return {
        roundNum: idx + 1,
        timeRange: `${startM}分 ~ ${endM}分`,
        matches: formattedMatches,
        teamA: formattedMatches[0]?.teamA || '',
        teamB: formattedMatches[0]?.teamB || '',
        isOpenSlot: false,
        resting: rnd.rest.map((p) => p.name).join('、 ') || '無',
      };
    }

    rnd.teamA.forEach((p) => {
      stats[p.id].playedCount++;
    });
    rnd.teamB.forEach((p) => {
      stats[p.id].playedCount++;
    });
    rnd.rest.forEach((p) => {
      stats[p.id].restCount++;
    });

    const isOpenSlot = rnd.teamB.length === 0;
    return {
      roundNum: idx + 1,
      timeRange: `${startM}分 ~ ${endM}分`,
      teamA: rnd.teamA.map((p) => p.name).join(' + '),
      teamB: isOpenSlot ? '空位（現場補位）' : rnd.teamB.map((p) => p.name).join(' + '),
      isOpenSlot,
      resting: rnd.rest.map((p) => p.name).join('、 ') || '無',
    };
  });

  const playerList = players.map((p) => stats[p.id]);
  const minPlayed = playerList.length > 0 ? Math.min(...playerList.map((p) => p.playedCount)) : 0;
  const maxPlayed = playerList.length > 0 ? Math.max(...playerList.map((p) => p.playedCount)) : 0;
  const isTotallyEqual = minPlayed === maxPlayed;

  return {
    mode: resolvedMode,
    playersCount: N,
    courtsCount: effectiveCourts,
    requestedCourts,
    gamesPerPlayer: requestedGames,
    invalidGamesInfo,
    totalMatches: resolvedMode === 'multi' ? totalMatchesActual : formattedRounds.length,
    totalMinutes: T,
    matchMinutes: M,
    bufferMinutes: B,
    totalRounds: formattedRounds.length,
    actualUsedMinutes: B + formattedRounds.length * M,
    isTotallyEqual,
    minPlayed,
    maxPlayed,
    playerList,
    rounds: formattedRounds,
  };
}

export function hasValidRoundScore(round) {
  if (!round) return false;
  const rawA = round.scoreA;
  const rawB = round.scoreB;
  if (rawA === null || rawA === undefined || rawA === '') return false;
  if (rawB === null || rawB === undefined || rawB === '') return false;
  const sA = Number(rawA);
  const sB = Number(rawB);
  return Number.isFinite(sA) && Number.isFinite(sB) && sA >= 0 && sB >= 0;
}

export function computeScheduleStats(courtsInput) {
  const courts = Array.isArray(courtsInput) ? courtsInput : (courtsInput ? [courtsInput] : []);
  const map = new Map();
  let totalRounds = 0;
  let scoredRounds = 0;

  const ensurePlayer = (p) => {
    if (!p) return null;
    const name = String(p.nickname || p.name || '').trim();
    const hasId = p.id !== undefined && p.id !== null && String(p.id) !== '';
    if (!hasId && !name) return null;
    const key = hasId ? `${p.type || 'signup'}-${p.id}` : `name-${name}`;
    if (!map.has(key)) {
      map.set(key, {
        key,
        nickname: name || '未知球員',
        wins: 0,
        losses: 0,
        totalPoints: 0,
      });
    } else if (name) {
      map.get(key).nickname = name;
    }
    return map.get(key);
  };

  courts.forEach((court) => {
    (court?.rounds || []).forEach((round) => {
      const teamA = Array.isArray(round?.teamA) ? round.teamA : [];
      const teamB = Array.isArray(round?.teamB) ? round.teamB : [];
      const resting = Array.isArray(round?.resting) ? round.resting : [];
      if (teamA.length === 0 && teamB.length === 0) return;

      teamA.forEach(ensurePlayer);
      teamB.forEach(ensurePlayer);
      resting.forEach(ensurePlayer);

      const scored = hasValidRoundScore(round);
      if ((teamA.length === 0 || teamB.length === 0) && !scored) return;

      totalRounds += 1;
      if (!scored) return;
      scoredRounds += 1;

      const sA = Number(round.scoreA);
      const sB = Number(round.scoreB);

      teamA.forEach((p) => {
        const entry = ensurePlayer(p);
        if (!entry) return;
        entry.totalPoints += sA;
        if (sA > sB) entry.wins += 1;
        else if (sA < sB) entry.losses += 1;
      });

      teamB.forEach((p) => {
        const entry = ensurePlayer(p);
        if (!entry) return;
        entry.totalPoints += sB;
        if (sB > sA) entry.wins += 1;
        else if (sB < sA) entry.losses += 1;
      });
    });
  });

  const standings = Array.from(map.values()).sort((a, b) => {
    if (b.wins !== a.wins) return b.wins - a.wins;
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    if (a.losses !== b.losses) return a.losses - b.losses;
    return String(a.nickname).localeCompare(String(b.nickname), 'zh-Hant');
  });

  return { standings, scoredRounds, totalRounds };
}
