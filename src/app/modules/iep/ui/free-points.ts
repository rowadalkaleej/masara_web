import { Iep, IepGoal, IepObjective, IepPoint } from '../data-access/models';

/** What a dialog that adds an objective opens with: the points it is for, or none. */
export interface ForPoints {
  points: readonly IepPoint[];
}

export const goalsOf = (iep: Iep): IepGoal[] => [...iep.academicServices, ...iep.skillServices];

export const objectiveOf = (iep: Iep, id: string): IepObjective | undefined =>
  goalsOf(iep)
    .flatMap((g) => g.objectives)
    .find((o) => o.id === id);

/**
 * The points that can get an objective, by the id of their goal: those that wait for one, and those whose objective was
 * stopped. The API lists the latter only on the stopped one.
 */
export function freePointsByGoal(iep: Iep): ReadonlyMap<string, IepPoint[]> {
  const goals = goalsOf(iep);
  const known = new Set([
    ...goals.flatMap((g) => g.pointsWithoutObjective.map((p) => p.id)),
    ...goals
      .flatMap((g) => g.objectives)
      .filter((o) => o.status !== 'Stopped')
      .flatMap((o) => o.points.map((p) => p.id)),
  ]);
  const isLeft = (point: IepPoint) => !known.has(point.id) && !!known.add(point.id);
  return new Map(
    goals.map((g) => [
      g.id,
      [...g.pointsWithoutObjective, ...g.objectives.flatMap((o) => o.points).filter(isLeft)],
    ]),
  );
}

export const freePoints = (iep: Iep): IepPoint[] => [...freePointsByGoal(iep).values()].flat();
